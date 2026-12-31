import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import {
  dailyHabits,
  goalMovements,
  goals,
  habitLogs,
  integrationConnections,
  monthlyTemplates,
  performanceGoals,
  scheduleBlocks,
  studyItems,
  subscriptions,
  trainingItems,
  transactions,
  userPreferences,
  weeklyTasks,
} from '@/db/schema';
import {
  buildCompactChatContext,
  buildLocalChatFallback,
  CHAT_SYSTEM_PROMPT,
  parseAssistantChatResponse,
  validateChatImageAttachment,
  type ChatContextSnapshot,
  type ChatHistoryTurn,
  type ValidatedChatImage,
} from '@/lib/assistantChat';
import { DEFAULT_TIMEZONE, getCurrentMonthKey, getTodayInTimezone } from '@/lib/dateUtils';
import { isLocalDemoAllowed } from '@/lib/demoMode';
import {
  executeVisionChatWithFallback,
  resolveManagedServerConfig,
  type AiProvider,
} from '@/lib/server/aiConfig';
import { loadDatedMilestones } from '@/lib/server/datedMilestones';
import {
  invalidateModelCache,
  promoteFallbackModelInCache,
  resolveActiveModel,
} from '@/lib/server/aiModelRegistry';
import {
  AiProviderError,
  getAiProviderAdapter,
  isAiProvider,
  resolveVisionFallbackProviders,
} from '@/lib/server/aiProviders';
import { getSession, requireSession } from '@/lib/server/auth';
import { mapDatabaseBootstrapToLifeOs } from '@/lib/server/bootstrapMapper';
import { decryptSecretEnvelope } from '@/lib/server/crypto';
import type { MonthTemplate } from '@/lib/templates';
import type { MonthKey } from '@/types/finance';

const MAX_BODY_BYTES = 6 * 1024 * 1024; // Suporta anexo de imagem até 4 MB em base64 + JSON
const MONTH_KEY_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

function normalizeOverride(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.toLowerCase() === 'auto') return null;
  return trimmed;
}

function isValidClientSnapshot(raw: unknown): raw is ChatContextSnapshot {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const r = raw as Record<string, unknown>;
  return (
    typeof r.today === 'string' &&
    typeof r.selectedMonthKey === 'string' &&
    typeof r.finance === 'object' &&
    r.finance !== null &&
    typeof r.routine === 'object' &&
    r.routine !== null &&
    Array.isArray(r.goals)
  );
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
    return Response.json({ error: 'invalid_json', message: 'JSON inválido.' }, { status: 400 });
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return Response.json({ error: 'invalid_request' }, { status: 400 });
  }

  const record = body as Record<string, unknown>;
  const rawMessage = typeof record.message === 'string' ? record.message.trim() : '';

  let attachedImage: ValidatedChatImage | null = null;
  if (record.imageBase64 !== undefined && record.imageBase64 !== null && record.imageBase64 !== '') {
    const imgCheck = validateChatImageAttachment(record.imageBase64, record.mimeType);
    if (!imgCheck.ok) {
      return Response.json(
        { error: 'invalid_image', message: imgCheck.error },
        { status: 400 },
      );
    }
    attachedImage = imgCheck.image;
  }

  const message =
    rawMessage ||
    (attachedImage
      ? 'Analise esta imagem de compra ou comprovante e proponha o lançamento financeiro correspondente.'
      : '');

  if (!message || message.length > 2000) {
    return Response.json(
      { error: 'validation_error', message: 'Envie uma mensagem (até 2000 caracteres) ou uma imagem.' },
      { status: 400 },
    );
  }

  const history: ChatHistoryTurn[] = Array.isArray(record.history)
    ? record.history
        .filter(
          (item): item is ChatHistoryTurn =>
            Boolean(item) &&
            typeof item === 'object' &&
            ((item as ChatHistoryTurn).role === 'user' ||
              (item as ChatHistoryTurn).role === 'assistant') &&
            typeof (item as ChatHistoryTurn).content === 'string',
        )
        .slice(-10)
        .map((t) => ({ role: t.role, content: t.content.slice(0, 1000) }))
    : [];

  const requestedMonthKey =
    typeof record.selectedMonthKey === 'string' && MONTH_KEY_RE.test(record.selectedMonthKey)
      ? (record.selectedMonthKey as MonthKey)
      : undefined;

  const session = await getSession(request);

  let contextSnapshot: ChatContextSnapshot;
  let provider: AiProvider = 'groq';
  let modelOverride: string | null = null;
  let apiKey: string | null = null;
  let mode: 'managed' | 'byok' | 'local' = 'managed';
  const byokVisionCandidates: Array<{ provider: AiProvider; apiKey: string }> = [];

  if (session) {
    const userId = session.userId;

    const [
      txRows,
      goalRows,
      movRows,
      tplRows,
      taskRows,
      habitRows,
      logRows,
      blockRows,
      milestoneRows,
      trainingRows,
      studyRows,
      perfGoalRows,
      prefRows,
      subRows,
      aiConnRows,
    ] = await Promise.all([
      db.select().from(transactions).where(eq(transactions.userId, userId)),
      db.select().from(goals).where(eq(goals.userId, userId)),
      db.select().from(goalMovements).where(eq(goalMovements.userId, userId)),
      db.select().from(monthlyTemplates).where(eq(monthlyTemplates.userId, userId)),
      db.select().from(weeklyTasks).where(eq(weeklyTasks.userId, userId)),
      db.select().from(dailyHabits).where(eq(dailyHabits.userId, userId)),
      db.select().from(habitLogs).where(eq(habitLogs.userId, userId)),
      db.select().from(scheduleBlocks).where(eq(scheduleBlocks.userId, userId)),
      loadDatedMilestones(userId),
      db.select().from(trainingItems).where(eq(trainingItems.userId, userId)),
      db.select().from(studyItems).where(eq(studyItems.userId, userId)),
      db.select().from(performanceGoals).where(eq(performanceGoals.userId, userId)),
      db.select().from(userPreferences).where(eq(userPreferences.userId, userId)).limit(1),
      db
        .select({
          planTier: subscriptions.planTier,
          billingCycle: subscriptions.billingCycle,
          status: subscriptions.status,
          aiCopilotEnabled: subscriptions.aiCopilotEnabled,
          customFeatures: subscriptions.customFeatures,
          updatedAt: subscriptions.updatedAt,
        })
        .from(subscriptions)
        .where(eq(subscriptions.userId, userId))
        .limit(1),
      db
        .select()
        .from(integrationConnections)
        .where(
          and(
            eq(integrationConnections.userId, userId),
            eq(integrationConnections.integrationId, 'ai'),
            eq(integrationConnections.status, 'connected'),
          ),
        )
        .limit(1),
    ]);

    const userPref = prefRows[0] ?? null;
    const subRow = subRows[0] ?? null;
    const aiConn = aiConnRows[0] ?? null;
    const timezone = userPref?.timezone || DEFAULT_TIMEZONE;
    const todayIso = getTodayInTimezone(timezone);
    const activeMonthKey = requestedMonthKey ?? getCurrentMonthKey(timezone);

    const hydrated = mapDatabaseBootstrapToLifeOs(
      {
        user: session.user,
        transactions: txRows,
        goals: goalRows,
        goalMovements: movRows,
        monthlyTemplates: tplRows.map((t) => ({
          id: t.id,
          name: t.name,
          incomes: t.incomes as MonthTemplate['incomes'],
          expenses: t.expenses as MonthTemplate['expenses'],
        })),
        weeklyTasks: taskRows,
        dailyHabits: habitRows,
        habitLogs: logRows,
        scheduleBlocks: blockRows,
        datedMilestones: milestoneRows,
        trainingItems: trainingRows,
        studyItems: studyRows,
        performanceGoals: perfGoalRows,
        userPreferences: userPref,
        subscription: subRow
          ? {
              planTier: subRow.planTier,
              billingCycle: subRow.billingCycle,
              aiCopilotEnabled: subRow.aiCopilotEnabled,
              customFeatures: subRow.customFeatures,
              updatedAt: subRow.updatedAt,
            }
          : null,
      },
      { currentMonthKey: activeMonthKey },
    );

    contextSnapshot = buildCompactChatContext({
      finance: hydrated.financeData,
      routine: hydrated.routineData,
      performancePrefs: hydrated.performancePrefs,
      selectedMonthKey: activeMonthKey,
      todayIso,
      userMessage: message,
    });

    const rawAiPref =
      userPref?.integrationPrefs &&
      typeof userPref.integrationPrefs === 'object' &&
      !Array.isArray(userPref.integrationPrefs)
        ? ((userPref.integrationPrefs as Record<string, unknown>).ai as
            | Record<string, unknown>
            | undefined)
        : undefined;

    const prefMode = rawAiPref?.mode === 'byok' ? 'byok' : 'managed';

    if (
      prefMode === 'byok' &&
      aiConn?.accessTokenEnc &&
      aiConn.encryptionIv &&
      aiConn.encryptionAuthTag
    ) {
      try {
        apiKey = decryptSecretEnvelope(
          {
            version: aiConn.encryptionKeyVersion,
            iv: aiConn.encryptionIv,
            authTag: aiConn.encryptionAuthTag,
            ciphertext: aiConn.accessTokenEnc,
          },
          { aad: `${userId}:ai` },
        );
        mode = 'byok';
        provider = isAiProvider(rawAiPref?.provider)
          ? rawAiPref.provider
          : isAiProvider(aiConn.providerId)
            ? aiConn.providerId
            : 'groq';
        byokVisionCandidates.push({ provider, apiKey });
        modelOverride = normalizeOverride(rawAiPref?.model);
      } catch {
        return Response.json(
          {
            error: 'byok_decrypt_failed',
            message:
              'Não foi possível descriptografar sua chave BYOK. Salve novamente em Configurações → IA & Automações.',
          },
          { status: 500 },
        );
      }
    } else {
      modelOverride = normalizeOverride(rawAiPref?.model);
    }
  } else {
    // Em produção (demo desabilitado) ou sem snapshot local válido, exige sessão autenticada (401)
    if (!isLocalDemoAllowed() || !isValidClientSnapshot(record.clientSnapshot)) {
      const authCheck = await requireSession(request);
      if (!authCheck.ok) return authCheck.response;
    }
    contextSnapshot = record.clientSnapshot as ChatContextSnapshot;
  }

  if (mode === 'managed') {
    const managedServer = resolveManagedServerConfig();
    if (managedServer) {
      apiKey = managedServer.apiKey;
      provider = managedServer.provider;
      modelOverride = modelOverride ?? managedServer.defaultModelOverride;
    } else if (attachedImage) {
      // Mesmo sem chave primária, verifica se há provedor de visão (Gemini/OpenRouter/Anthropic) no ambiente
      const envVisionProviders = resolveVisionFallbackProviders({
        byokCandidates: byokVisionCandidates,
      });
      if (envVisionProviders.length > 0) {
        apiKey = envVisionProviders[0].apiKey;
        provider = envVisionProviders[0].provider;
      } else {
        return Response.json(
          {
            ok: true,
            mode: 'local',
            provider: 'local',
            providerLabel: 'Motor local',
            model: 'determinístico',
            fallbackUsed: false,
            reply:
              'A leitura automática de comprovantes e fotos exige um provedor de IA com visão ativo. Você pode descrever a compra por texto ou voz agora, ou configurar um provedor com visão (Google Gemini, OpenRouter ou Anthropic Claude) em Configurações → IA & Automações.',
            actions: [],
            insights: [],
          },
          { status: 200, headers: { 'Cache-Control': 'no-store' } },
        );
      }
    } else {
      // Fallback determinístico útil caso o ambiente ainda não tenha chave de IA configurada
      const localRes = buildLocalChatFallback(message, contextSnapshot);
      return Response.json(
        {
          ok: true,
          mode: 'local',
          provider: 'local',
          providerLabel: 'Motor local',
          model: 'determinístico',
          fallbackUsed: false,
          reply: localRes.reply,
          actions: localRes.actions,
          insights: localRes.insights,
          period: localRes.period,
        },
        { status: 200, headers: { 'Cache-Control': 'no-store' } },
      );
    }
  }

  const historyBlock =
    history.length > 0
      ? `Histórico recente da conversa:\n${history
          .map((h) => `${h.role === 'user' ? 'Usuário' : 'Assistente'}: ${h.content}`)
          .join('\n')}\n\n`
      : '';

  const visionInstructions = attachedImage
    ? `\n\n[IMAGEM ANEXADA DE COMPRA/COMPROVANTE]: Extraia cuidadosamente da imagem o nome do estabelecimento/descrição, valor total pago, data (formato YYYY-MM-DD; se não estiver legível use "${contextSnapshot.today}"), categoria mais adequada e forma de pagamento (Pix, Débito, Crédito, VR, VT ou Boleto). Gere uma ação "create_transaction" em "actions" para o usuário conferir e confirmar. Se algum dado estiver ilegível, informe claramente em "reply".`
    : '';

  const userPrompt = `${historyBlock}Mensagem atual do usuário:\n${message}${visionInstructions}\n\nContexto real atual do usuário (JSON):\n${JSON.stringify(contextSnapshot)}`;

  // Fluxo multimodal (imagem): tenta o provedor ativo e faz fallback automático entre provedores
  // com visão configurados (Google Gemini → OpenRouter → Anthropic Claude), preservando a Groq para texto/Whisper.
  if (attachedImage) {
    const visionOutcome = await executeVisionChatWithFallback({
      primaryProvider: provider,
      primaryApiKey: apiKey!,
      primaryModelOverride: modelOverride,
      byokCandidates: byokVisionCandidates,
      systemPrompt: CHAT_SYSTEM_PROMPT,
      userPrompt,
      image: { base64: attachedImage.base64, mimeType: attachedImage.mimeType },
      temperature: 0.25,
    });

    if (!visionOutcome.ok) {
      return Response.json(
        {
          ok: true,
          mode,
          provider: visionOutcome.provider,
          providerLabel: visionOutcome.providerLabel,
          model: visionOutcome.model,
          fallbackUsed: visionOutcome.triedProviders.length > 1,
          warning: visionOutcome.lastError,
          reply:
            'Nenhum provedor de IA com suporte a visão está disponível ou configurado no momento. Você pode descrever a compra por texto ou microfone, ou adicionar uma chave do Google Gemini, OpenRouter ou Anthropic Claude em Configurações → IA & Automações.',
          actions: [],
          insights: [],
        },
        { status: 200, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const parsedVision = parseAssistantChatResponse(visionOutcome.chatResult.content, {
      userMessage: message,
      context: contextSnapshot,
      selectedMonthKey: contextSnapshot.selectedMonthKey,
      todayIso: contextSnapshot.today,
    });

    return Response.json(
      {
        ok: true,
        mode,
        provider: visionOutcome.provider,
        providerLabel: visionOutcome.providerLabel,
        model: visionOutcome.model,
        fallbackUsed: visionOutcome.fallbackUsed,
        reply: parsedVision.reply,
        actions: parsedVision.actions,
        insights: parsedVision.insights,
        period: parsedVision.period,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  // Fluxo texto padrão (mantém o provedor ativo — ex.: Groq — intacto)
  const adapter = getAiProviderAdapter(provider);
  const resolved = await resolveActiveModel({
    provider,
    apiKey: apiKey!,
    preferredModel: modelOverride,
  });

  let chosenModel = resolved.model;
  let fallbackUsed = false;
  let chatResult;

  try {
    chatResult = await adapter.chatJson({
      apiKey: apiKey!,
      model: chosenModel,
      systemPrompt: CHAT_SYSTEM_PROMPT,
      userPrompt,
      temperature: 0.25,
    });
  } catch (err) {
    if (err instanceof AiProviderError && err.isModelNotFound) {
      invalidateModelCache(provider);
      const nextResolved = await resolveActiveModel({
        provider,
        apiKey: apiKey!,
        preferredModel: null,
        forceRefresh: true,
        excludeModels: [chosenModel],
      });

      if (nextResolved.model && nextResolved.model !== chosenModel) {
        const failedModel = chosenModel;
        chosenModel = nextResolved.model;
        fallbackUsed = true;
        chatResult = await adapter.chatJson({
          apiKey: apiKey!,
          model: chosenModel,
          systemPrompt: CHAT_SYSTEM_PROMPT,
          userPrompt,
          temperature: 0.25,
        });
        promoteFallbackModelInCache(provider, failedModel, chatResult.modelUsed || chosenModel);
      } else {
        throw err;
      }
    } else {
      // Fallback gracioso em erro transitório de rede/rate-limit para manter o chat utilizável
      const localRes = buildLocalChatFallback(message, contextSnapshot);
      return Response.json(
        {
          ok: true,
          mode: 'local',
          provider: 'local',
          providerLabel: 'Motor local (fallback)',
          model: 'determinístico',
          fallbackUsed: true,
          warning:
            err instanceof Error
              ? err.message
              : 'Provedor de IA indisponível no momento; usando resposta local.',
          reply: localRes.reply,
          actions: localRes.actions,
          insights: localRes.insights,
          period: localRes.period,
        },
        { status: 200, headers: { 'Cache-Control': 'no-store' } },
      );
    }
  }

  if (!chatResult) {
    throw new Error('Não foi possível obter resposta do provedor de IA.');
  }

  const parsed = parseAssistantChatResponse(chatResult.content, {
    userMessage: message,
    context: contextSnapshot,
    selectedMonthKey: contextSnapshot.selectedMonthKey,
    todayIso: contextSnapshot.today,
  });

  return Response.json(
    {
      ok: true,
      mode,
      provider,
      providerLabel: adapter.label,
      model: chatResult.modelUsed || chosenModel,
      fallbackUsed,
      reply: parsed.reply,
      actions: parsed.actions,
      insights: parsed.insights,
      period: parsed.period,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}
