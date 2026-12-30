import { and, eq } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@/db';
import { integrationConnections, userPreferences } from '@/db/schema';
import {
  maskApiKey,
  resolveManagedServerConfig,
  serializeAiConfigResponse,
  validateAiConfigPost,
  verifyAiProviderKey,
  type AiConfigMode,
  type AiProvider,
  type StoredAiPref,
} from '@/lib/server/aiConfig';
import { getModelCacheEntry, resolveActiveModel } from '@/lib/server/aiModelRegistry';
import { isAiProvider } from '@/lib/server/aiProviders';
import { requireSession } from '@/lib/server/auth';
import { decryptSecretEnvelope, encryptSecretEnvelope } from '@/lib/server/crypto';

function readAiPrefFromRecord(rawPrefs: unknown): StoredAiPref {
  if (!rawPrefs || typeof rawPrefs !== 'object' || Array.isArray(rawPrefs)) return {};
  const map = rawPrefs as Record<string, unknown>;
  const ai = map.ai;
  if (!ai || typeof ai !== 'object' || Array.isArray(ai)) return {};
  const obj = ai as Record<string, unknown>;
  return {
    mode: obj.mode === 'byok' ? 'byok' : obj.mode === 'managed' ? 'managed' : undefined,
    provider: isAiProvider(obj.provider) ? obj.provider : undefined,
    model: typeof obj.model === 'string' && obj.model.trim() ? obj.model.trim() : undefined,
    keyMask: typeof obj.keyMask === 'string' ? obj.keyMask : null,
  };
}

function getManualOverride(model: string | undefined): string | null {
  if (!model) return null;
  const trimmed = model.trim();
  if (!trimmed || trimmed.toLowerCase() === 'auto') return null;
  return trimmed;
}

async function persistAiPref(userId: string, nextAiPref: StoredAiPref): Promise<void> {
  const [existingPref] = await db
    .select({ integrationPrefs: userPreferences.integrationPrefs })
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId))
    .limit(1);

  const currentMap =
    existingPref?.integrationPrefs &&
    typeof existingPref.integrationPrefs === 'object' &&
    !Array.isArray(existingPref.integrationPrefs)
      ? (existingPref.integrationPrefs as Record<string, unknown>)
      : {};

  const merged = {
    ...currentMap,
    ai: {
      ...(currentMap.ai && typeof currentMap.ai === 'object' ? currentMap.ai : {}),
      ...nextAiPref,
    },
  };

  await db
    .insert(userPreferences)
    .values({
      userId,
      integrationPrefs: merged,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: userPreferences.userId,
      set: {
        integrationPrefs: merged,
        updatedAt: new Date(),
      },
    });
}

export async function GET(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const userId = auth.session.userId;

  const [[conn], [prefRow]] = await Promise.all([
    db
      .select({
        providerId: integrationConnections.providerId,
        status: integrationConnections.status,
        accountEmail: integrationConnections.accountEmail,
        accessTokenEnc: integrationConnections.accessTokenEnc,
        encryptionIv: integrationConnections.encryptionIv,
        encryptionAuthTag: integrationConnections.encryptionAuthTag,
        encryptionKeyVersion: integrationConnections.encryptionKeyVersion,
        updatedAt: integrationConnections.updatedAt,
      })
      .from(integrationConnections)
      .where(
        and(
          eq(integrationConnections.userId, userId),
          eq(integrationConnections.integrationId, 'ai'),
        ),
      )
      .limit(1),
    db
      .select({
        integrationPrefs: userPreferences.integrationPrefs,
        updatedAt: userPreferences.updatedAt,
      })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1),
  ]);

  const storedPref = readAiPrefFromRecord(prefRow?.integrationPrefs);
  const managedServer = resolveManagedServerConfig();
  const hasByokConnection = conn?.status === 'connected';
  const mode: AiConfigMode =
    storedPref.mode ?? (hasByokConnection ? 'byok' : 'managed');

  const connProvider: AiProvider | undefined =
    conn && isAiProvider(conn.providerId) ? conn.providerId : undefined;

  const provider: AiProvider =
    mode === 'byok'
      ? storedPref.provider ?? connProvider ?? 'groq'
      : managedServer?.provider ?? 'groq';

  const manualOverride =
    mode === 'byok'
      ? getManualOverride(storedPref.model)
      : getManualOverride(storedPref.model) ?? managedServer?.defaultModelOverride ?? null;

  // Resolve o modelo ativo via cache de 24h (buscando na API oficial apenas se o cache estiver frio)
  let discoveryKey: string | null = null;
  if (mode === 'managed') {
    discoveryKey = managedServer?.apiKey ?? null;
  } else if (
    hasByokConnection &&
    !getModelCacheEntry(provider) &&
    conn?.accessTokenEnc &&
    conn.encryptionIv &&
    conn.encryptionAuthTag
  ) {
    try {
      discoveryKey = decryptSecretEnvelope(
        {
          version: conn.encryptionKeyVersion,
          iv: conn.encryptionIv,
          authTag: conn.encryptionAuthTag,
          ciphertext: conn.accessTokenEnc,
        },
        { aad: `${userId}:ai` },
      );
    } catch {
      discoveryKey = null;
    }
  }

  const resolved = await resolveActiveModel({
    provider,
    apiKey: discoveryKey,
    preferredModel: manualOverride,
  });

  const savedModelDisplay = manualOverride ?? 'auto';
  const keyMask = hasByokConnection ? (storedPref.keyMask ?? conn?.accountEmail ?? '••••') : null;

  const dto = serializeAiConfigResponse({
    mode,
    provider,
    model: savedModelDisplay,
    activeModel: resolved.model,
    modelSelectionMode: manualOverride ? 'manual' : 'auto',
    modelCacheUpdatedAt: resolved.cacheUpdatedAt,
    hasByokConnection,
    keyMask,
    managedConfigured: managedServer !== null,
    managedProvider: managedServer?.provider ?? null,
    managedDefaultModel:
      mode === 'managed' ? resolved.model : managedServer?.defaultModelOverride ?? resolved.model,
    updatedAt: conn?.updatedAt ?? prefRow?.updatedAt ?? null,
  });

  return NextResponse.json(
    {
      ok: true,
      config: dto,
      supportsVision: dto.supportsVision,
      visionProviderLabel: dto.visionProviderLabel,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function POST(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const userId = auth.session.userId;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json', message: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = validateAiConfigPost(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: 'validation_error', message: parsed.error }, { status: 400 });
  }

  const now = new Date();
  const managedServer = resolveManagedServerConfig();

  if (parsed.data.mode === 'managed') {
    await db
      .update(integrationConnections)
      .set({
        status: 'revoked',
        accountEmail: null,
        requestedScopes: [],
        grantedScopes: [],
        accessTokenEnc: null,
        refreshTokenEnc: null,
        encryptionIv: null,
        encryptionAuthTag: null,
        revokedAt: now,
        lastError: null,
        updatedAt: now,
      })
      .where(
        and(
          eq(integrationConnections.userId, userId),
          eq(integrationConnections.integrationId, 'ai'),
        ),
      );

    const managedProvider: AiProvider = managedServer?.provider ?? parsed.data.provider;
    const manualOverride = parsed.data.modelOverride;
    const savedModel = manualOverride ?? 'auto';

    await persistAiPref(userId, {
      mode: 'managed',
      provider: managedProvider,
      model: savedModel,
      keyMask: null,
    });

    const resolved = await resolveActiveModel({
      provider: managedProvider,
      apiKey: managedServer?.apiKey ?? null,
      preferredModel: manualOverride ?? managedServer?.defaultModelOverride ?? null,
    });

    const dto = serializeAiConfigResponse({
      mode: 'managed',
      provider: managedProvider,
      model: savedModel,
      activeModel: resolved.model,
      modelSelectionMode: manualOverride ? 'manual' : 'auto',
      modelCacheUpdatedAt: resolved.cacheUpdatedAt,
      hasByokConnection: false,
      keyMask: null,
      managedConfigured: managedServer !== null,
      managedProvider: managedServer?.provider ?? null,
      managedDefaultModel: resolved.model,
      updatedAt: now,
    });

    return NextResponse.json(
      { ok: true, config: dto },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  // Modo BYOK
  if (!process.env.TOKEN_ENCRYPTION_KEY?.trim()) {
    return NextResponse.json(
      {
        error: 'encryption_not_configured',
        message: 'TOKEN_ENCRYPTION_KEY não configurada no servidor para cifrar a chave de API.',
      },
      { status: 503 },
    );
  }

  const { provider, modelOverride, apiKey, testConnection } = parsed.data;
  if (testConnection) {
    const check = await verifyAiProviderKey(provider, apiKey);
    if (!check.ok) {
      return NextResponse.json(
        { error: 'provider_key_invalid', message: check.error },
        { status: 400 },
      );
    }
  }

  const aad = `${userId}:ai`;
  const envelope = encryptSecretEnvelope(apiKey, { aad });
  const keyMask = maskApiKey(apiKey);
  const savedModel = modelOverride ?? 'auto';

  await db
    .insert(integrationConnections)
    .values({
      userId,
      integrationId: 'ai',
      providerId: provider,
      status: 'connected',
      accountEmail: keyMask,
      requestedScopes: ['ai.inference'],
      grantedScopes: ['ai.inference'],
      accessTokenEnc: envelope.ciphertext,
      refreshTokenEnc: null,
      encryptionIv: envelope.iv,
      encryptionAuthTag: envelope.authTag,
      encryptionKeyVersion: envelope.version,
      connectedAt: now,
      expiresAt: null,
      revokedAt: null,
      lastError: null,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [integrationConnections.userId, integrationConnections.integrationId],
      set: {
        providerId: provider,
        status: 'connected',
        accountEmail: keyMask,
        requestedScopes: ['ai.inference'],
        grantedScopes: ['ai.inference'],
        accessTokenEnc: envelope.ciphertext,
        refreshTokenEnc: null,
        encryptionIv: envelope.iv,
        encryptionAuthTag: envelope.authTag,
        encryptionKeyVersion: envelope.version,
        connectedAt: now,
        expiresAt: null,
        revokedAt: null,
        lastError: null,
        updatedAt: now,
      },
    });

  await persistAiPref(userId, {
    mode: 'byok',
    provider,
    model: savedModel,
    keyMask,
  });

  // Atualiza cache de modelos imediatamente para o provedor recém-salvo
  const resolved = await resolveActiveModel({
    provider,
    apiKey,
    preferredModel: modelOverride,
    forceRefresh: true,
  });

  const dto = serializeAiConfigResponse({
    mode: 'byok',
    provider,
    model: savedModel,
    activeModel: resolved.model,
    modelSelectionMode: modelOverride ? 'manual' : 'auto',
    modelCacheUpdatedAt: resolved.cacheUpdatedAt,
    hasByokConnection: true,
    keyMask,
    managedConfigured: managedServer !== null,
    managedProvider: managedServer?.provider ?? null,
    updatedAt: now,
  });

  return NextResponse.json(
    {
      ok: true,
      config: dto,
      supportsVision: dto.supportsVision,
      visionProviderLabel: dto.visionProviderLabel,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function DELETE(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const userId = auth.session.userId;
  const now = new Date();

  await db
    .update(integrationConnections)
    .set({
      status: 'revoked',
      accountEmail: null,
      requestedScopes: [],
      grantedScopes: [],
      accessTokenEnc: null,
      refreshTokenEnc: null,
      encryptionIv: null,
      encryptionAuthTag: null,
      revokedAt: now,
      lastError: null,
      updatedAt: now,
    })
    .where(
      and(
        eq(integrationConnections.userId, userId),
        eq(integrationConnections.integrationId, 'ai'),
      ),
    );

  const managedServer = resolveManagedServerConfig();
  const managedProvider: AiProvider = managedServer?.provider ?? 'groq';

  await persistAiPref(userId, {
    mode: 'managed',
    provider: managedProvider,
    model: 'auto',
    keyMask: null,
  });

  const resolved = await resolveActiveModel({
    provider: managedProvider,
    apiKey: managedServer?.apiKey ?? null,
    preferredModel: managedServer?.defaultModelOverride ?? null,
  });

  const dto = serializeAiConfigResponse({
    mode: 'managed',
    provider: managedProvider,
    model: 'auto',
    activeModel: resolved.model,
    modelSelectionMode: 'auto',
    modelCacheUpdatedAt: resolved.cacheUpdatedAt,
    hasByokConnection: false,
    keyMask: null,
    managedConfigured: managedServer !== null,
    managedProvider: managedServer?.provider ?? null,
    managedDefaultModel: resolved.model,
    updatedAt: now,
  });

  return NextResponse.json(
    {
      ok: true,
      config: dto,
      supportsVision: dto.supportsVision,
      visionProviderLabel: dto.visionProviderLabel,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}
