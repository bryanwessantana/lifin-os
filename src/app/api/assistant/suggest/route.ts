import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { integrationConnections, userPreferences } from '@/db/schema';
import { isLocalDemoAllowed } from '@/lib/demoMode';
import {
  requestAiSuggestions,
  resolveManagedServerConfig,
  type AiProvider,
} from '@/lib/server/aiConfig';
import { isAiProvider } from '@/lib/server/aiProviders';
import { getSession, requireSession } from '@/lib/server/auth';
import { decryptSecretEnvelope } from '@/lib/server/crypto';

/**
 * Roteamento server-side agnóstico do Assistente IA:
 * - Suporta Groq, Google Gemini, Claude (Anthropic) e OpenRouter via `aiProviders.ts`.
 * - Resolve dinamicamente o melhor modelo ativo com cache de 24h (`aiModelRegistry.ts`)
 *   e realiza fallback automático se um modelo retornar `model_not_found` / `decommissioned` / `404`.
 * - Se o usuário autenticado estiver em modo BYOK com chave salva em `integration_connections`,
 *   descriptografa a chave apenas em memória no servidor.
 * - Caso contrário (`managed`), usa automaticamente a chave configurada no ambiente do servidor.
 * - O cliente sempre revalida via `parseAssistantActions` e exige prévia + confirmação + Undo.
 */
const MAX_BODY_BYTES = 64 * 1024;

function normalizeOverride(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.toLowerCase() === 'auto') return null;
  return trimmed;
}

export async function POST(request: Request) {
  const length = Number(request.headers.get('content-length') ?? 0);
  if (length > MAX_BODY_BYTES) {
    return Response.json({ error: 'payload_too_large' }, { status: 413 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'invalid_json' }, { status: 400 });
  }

  const valid =
    !!body &&
    typeof body === 'object' &&
    'context' in body &&
    typeof (body as { context: unknown }).context === 'object' &&
    (body as { context: unknown }).context !== null &&
    ((body as { prompt?: unknown }).prompt === null ||
      typeof (body as { prompt?: unknown }).prompt === 'string');
  if (!valid) {
    return Response.json({ error: 'invalid_request' }, { status: 400 });
  }

  const { prompt, context } = body as {
    prompt: string | null;
    context: Record<string, unknown>;
  };

  let provider: AiProvider = 'groq';
  let modelOverride: string | null = null;
  let apiKey: string | null = null;
  let mode: 'managed' | 'byok' = 'managed';

  const session = await getSession(request);
  if (!session && !isLocalDemoAllowed()) {
    const auth = await requireSession(request);
    if (!auth.ok) return auth.response;
  }
  if (session) {
    const [[conn], [prefRow]] = await Promise.all([
      db
        .select()
        .from(integrationConnections)
        .where(
          and(
            eq(integrationConnections.userId, session.userId),
            eq(integrationConnections.integrationId, 'ai'),
            eq(integrationConnections.status, 'connected'),
          ),
        )
        .limit(1),
      db
        .select({ integrationPrefs: userPreferences.integrationPrefs })
        .from(userPreferences)
        .where(eq(userPreferences.userId, session.userId))
        .limit(1),
    ]);

    const rawAiPref =
      prefRow?.integrationPrefs &&
      typeof prefRow.integrationPrefs === 'object' &&
      !Array.isArray(prefRow.integrationPrefs)
        ? ((prefRow.integrationPrefs as Record<string, unknown>).ai as
            | Record<string, unknown>
            | undefined)
        : undefined;

    const prefMode = rawAiPref?.mode === 'byok' ? 'byok' : 'managed';

    if (
      prefMode === 'byok' &&
      conn?.accessTokenEnc &&
      conn.encryptionIv &&
      conn.encryptionAuthTag
    ) {
      try {
        apiKey = decryptSecretEnvelope(
          {
            version: conn.encryptionKeyVersion,
            iv: conn.encryptionIv,
            authTag: conn.encryptionAuthTag,
            ciphertext: conn.accessTokenEnc,
          },
          { aad: `${session.userId}:ai` },
        );
        mode = 'byok';
        provider = isAiProvider(rawAiPref?.provider)
          ? rawAiPref.provider
          : isAiProvider(conn.providerId)
            ? conn.providerId
            : 'groq';
        modelOverride = normalizeOverride(rawAiPref?.model);
      } catch {
        return Response.json(
          {
            error: 'byok_decrypt_failed',
            message:
              'Não foi possível descriptografar sua chave BYOK no servidor. Remova e salve novamente em Configurações → Integrações.',
          },
          { status: 500 },
        );
      }
    } else {
      modelOverride = normalizeOverride(rawAiPref?.model);
    }
  }

  if (mode === 'managed') {
    const managedServer = resolveManagedServerConfig();
    if (!managedServer) {
      return Response.json(
        {
          error: 'provider_not_configured',
          message:
            'Nenhuma chave de IA configurada no servidor (GROQ_API_KEY, GEMINI_API_KEY, ANTHROPIC_API_KEY ou OPENROUTER_API_KEY). Configure no ambiente ou salve uma chave própria (BYOK) em Configurações → Integrações.',
        },
        { status: 501 },
      );
    }
    apiKey = managedServer.apiKey;
    provider = managedServer.provider;
    modelOverride = modelOverride ?? managedServer.defaultModelOverride;
  }

  try {
    const { proposals, modelUsed, fallbackUsed } = await requestAiSuggestions({
      provider,
      apiKey: apiKey!,
      model: modelOverride,
      prompt,
      context,
    });

    return Response.json(
      {
        proposals: proposals.map((p) => ({
          title: p.title,
          rationale: p.rationale,
          impact: p.impact,
          action: p.action,
        })),
        mode,
        provider,
        model: modelUsed,
        fallbackUsed,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    return Response.json(
      {
        error: 'ai_provider_error',
        message:
          err instanceof Error
            ? err.message
            : 'Falha ao consultar o provedor de IA. Tente novamente ou use o motor local.',
      },
      { status: 502 },
    );
  }
}
