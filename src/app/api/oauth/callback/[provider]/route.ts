import { and, eq } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { db, isDatabaseConfigured } from '@/db';
import {
  accounts,
  integrationConnections,
  subscriptions,
  userPreferences,
  users,
} from '@/db/schema';
import { getAuthCallbackPath, getIntegrationGrants } from '@/lib/authProviders';
import { deriveInitials, isSafeAvatarSrc } from '@/lib/avatar';
import {
  buildSettingsPlanCheckoutPath,
  hasActiveSubscriptionRecord,
  parsePlanCheckoutIntentFromPath,
} from '@/lib/planCheckoutIntent';
import {
  clearOAuthTransactionCookie,
  createSession,
  getSession,
  isRequestSecure,
  readOAuthTransactionCookie,
  resolveRequestOrigin,
  sanitizeNextPath,
  setSessionCookie,
  timingSafeEqualStrings,
} from '@/lib/server/auth';
import { encryptSecret, encryptSecretEnvelope } from '@/lib/server/crypto';
import {
  PRODUCTIVITY_INTEGRATION_IDS,
  mapProviderScopesToGrantedIds,
  type ProductivityIntegrationId,
} from '@/lib/server/integrationsHelper';
import { exchangeOAuthCode, getProviderOAuthConfig } from '@/lib/server/oauthExchange';
import { DEFAULT_DASHBOARD_CONFIG } from '@/types/dashboard';
import { DEFAULT_PERFORMANCE_PREFS } from '@/types/performance';
import type { AuthProviderId } from '@/types/settings';

const SUPPORTED_AUTH_PROVIDERS = new Set<AuthProviderId>(['google', 'microsoft', 'apple']);
const ALL_KNOWN_PROVIDERS = new Set(['google', 'microsoft', 'apple', 'openrouter']);

function redirectToLoginError(
  request: NextRequest,
  provider: string,
  errorCode: string,
): NextResponse {
  const loginUrl = new URL('/login', resolveRequestOrigin(request));
  loginUrl.searchParams.set('provider', provider);
  loginUrl.searchParams.set('error', errorCode);
  const res = NextResponse.redirect(loginUrl, { status: 303 });
  clearOAuthTransactionCookie(res, isRequestSecure(request));
  return res;
}

function redirectToIntegrationResult(
  request: NextRequest,
  params: { connected?: string; error?: string; integration?: string },
): NextResponse {
  const url = new URL('/settings/integrations', resolveRequestOrigin(request));
  if (params.connected) url.searchParams.set('connected', params.connected);
  if (params.integration) url.searchParams.set('integration', params.integration);
  if (params.error) url.searchParams.set('integration_error', params.error);
  const res = NextResponse.redirect(url, { status: 303 });
  clearOAuthTransactionCookie(res, isRequestSecure(request));
  return res;
}

async function handle(request: NextRequest, rawProvider: string, params: URLSearchParams) {
  if (!ALL_KNOWN_PROVIDERS.has(rawProvider)) {
    return NextResponse.json({ error: 'unknown_provider' }, { status: 404 });
  }

  const txPreview = await readOAuthTransactionCookie(request);
  const isIntegrationFlow = txPreview?.purpose === 'integration';

  const providerError = params.get('error');
  if (providerError) {
    if (isIntegrationFlow) {
      return redirectToIntegrationResult(request, {
        integration: txPreview?.integrationId,
        error: 'access_denied',
      });
    }
    return redirectToLoginError(request, rawProvider, 'access_denied');
  }

  if (!SUPPORTED_AUTH_PROVIDERS.has(rawProvider as AuthProviderId)) {
    return redirectToLoginError(request, rawProvider, 'server_exchange_not_configured');
  }

  const provider = rawProvider as AuthProviderId;
  const config = getProviderOAuthConfig(provider);
  if (!config || !isDatabaseConfigured()) {
    if (isIntegrationFlow) {
      return redirectToIntegrationResult(request, {
        integration: txPreview?.integrationId,
        error: 'provider_not_configured',
      });
    }
    return redirectToLoginError(request, provider, 'server_exchange_not_configured');
  }

  const code = params.get('code');
  const state = params.get('state');
  if (!code) {
    if (isIntegrationFlow) {
      return redirectToIntegrationResult(request, {
        integration: txPreview?.integrationId,
        error: 'missing_code',
      });
    }
    return redirectToLoginError(request, provider, 'missing_code');
  }

  const tx = txPreview;
  if (!tx || !state || tx.provider !== provider || !timingSafeEqualStrings(tx.state, state)) {
    if (isIntegrationFlow) {
      return redirectToIntegrationResult(request, {
        integration: tx?.integrationId,
        error: 'invalid_state',
      });
    }
    return redirectToLoginError(request, provider, 'invalid_state');
  }

  const origin = resolveRequestOrigin(request);
  const redirectUri = tx.redirectUri || `${origin}${getAuthCallbackPath(provider)}`;

  let profile;
  try {
    profile = await exchangeOAuthCode({
      provider,
      code,
      redirectUri,
      codeVerifier: tx.codeVerifier,
      nonce: tx.nonce,
      appleUserJson: params.get('user'),
      config,
    });
  } catch {
    if (isIntegrationFlow) {
      return redirectToIntegrationResult(request, {
        integration: tx.integrationId,
        error: 'token_exchange_failed',
      });
    }
    return redirectToLoginError(request, provider, 'token_exchange_failed');
  }

  const now = new Date();

  /* --------- Fluxo incremental de integração (sem criar nova sessão) -------- */
  if (isIntegrationFlow) {
    const activeSession = await getSession(request);
    if (!activeSession || (tx.userId && activeSession.userId !== tx.userId)) {
      return redirectToLoginError(request, provider, 'invalid_state');
    }

    const rawTargets =
      Array.isArray(tx.integrationIds) && tx.integrationIds.length > 0
        ? tx.integrationIds
        : tx.integrationId
          ? [tx.integrationId]
          : [];
    const targetIds = rawTargets.filter((id): id is ProductivityIntegrationId =>
      PRODUCTIVITY_INTEGRATION_IDS.has(id as ProductivityIntegrationId),
    );

    if (targetIds.length === 0 || (provider !== 'google' && provider !== 'microsoft')) {
      return redirectToIntegrationResult(request, {
        integration: tx.integrationId,
        error: 'unsupported_integration',
      });
    }

    if (!process.env.TOKEN_ENCRYPTION_KEY?.trim() || !profile.accessToken) {
      return redirectToIntegrationResult(request, {
        integration: targetIds.length > 1 ? 'all' : targetIds[0],
        error: 'encryption_not_configured',
      });
    }

    const expiresAt = profile.expiresInSeconds
      ? new Date(now.getTime() + profile.expiresInSeconds * 1000)
      : new Date(now.getTime() + 60 * 60 * 1000);

    for (const targetId of targetIds) {
      const requestedForTarget =
        tx.requestedScopesByIntegration?.[targetId] ?? tx.requestedScopes;

      const { grantedScopeIds, status } = mapProviderScopesToGrantedIds(
        targetId,
        provider,
        profile.grantedProviderScopes,
        requestedForTarget,
      );

      const aad = `${activeSession.userId}:${targetId}`;
      const accessEnv = encryptSecretEnvelope(profile.accessToken, { aad });
      const refreshEncrypted = profile.refreshToken
        ? encryptSecret(profile.refreshToken, { aad })
        : null;

      await db
        .insert(integrationConnections)
        .values({
          userId: activeSession.userId,
          integrationId: targetId,
          providerId: provider,
          status,
          accountEmail: profile.email,
          requestedScopes: requestedForTarget,
          grantedScopes: grantedScopeIds,
          accessTokenEnc: accessEnv.ciphertext,
          refreshTokenEnc: refreshEncrypted,
          encryptionIv: accessEnv.iv,
          encryptionAuthTag: accessEnv.authTag,
          encryptionKeyVersion: accessEnv.version,
          connectedAt: now,
          expiresAt,
          revokedAt: null,
          lastError: status === 'error' ? 'Nenhuma permissão necessária foi concedida.' : null,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [integrationConnections.userId, integrationConnections.integrationId],
          set: {
            providerId: provider,
            status,
            accountEmail: profile.email,
            requestedScopes: requestedForTarget,
            grantedScopes: grantedScopeIds,
            accessTokenEnc: accessEnv.ciphertext,
            ...(refreshEncrypted ? { refreshTokenEnc: refreshEncrypted } : {}),
            encryptionIv: accessEnv.iv,
            encryptionAuthTag: accessEnv.authTag,
            encryptionKeyVersion: accessEnv.version,
            connectedAt: now,
            expiresAt,
            revokedAt: null,
            lastError: status === 'error' ? 'Nenhuma permissão necessária foi concedida.' : null,
            updatedAt: now,
          },
        });
    }

    return redirectToIntegrationResult(request, {
      connected: targetIds.length > 1 ? 'all' : targetIds[0],
    });
  }

  const safeAvatarUrl = isSafeAvatarSrc(profile.avatarUrl) ? profile.avatarUrl : null;

  // 1. Resolve ou cria usuário + vínculo OAuth (`users` e `accounts`)
  const existingAccount = await db
    .select({ id: accounts.id, userId: accounts.userId })
    .from(accounts)
    .where(
      and(
        eq(accounts.provider, provider),
        eq(accounts.providerAccountId, profile.providerAccountId),
      ),
    )
    .limit(1);

  let userId: string;
  let isNewUser = false;

  if (existingAccount[0]) {
    userId = existingAccount[0].userId;
    await db
      .update(accounts)
      .set({
        providerEmail: profile.email,
        grantedScopes: profile.grantedProviderScopes,
        updatedAt: now,
      })
      .where(eq(accounts.id, existingAccount[0].id));
  } else {
    const existingUser = profile.emailVerified
      ? await db
          .select({ id: users.id })
          .from(users)
          .where(eq(users.email, profile.email))
          .limit(1)
      : [];

    if (existingUser[0]) {
      userId = existingUser[0].id;
    } else {
      isNewUser = true;
      const insertedUsers = await db
        .insert(users)
        .values({
          email: profile.email,
          emailVerifiedAt: profile.emailVerified ? now : null,
          displayName: profile.displayName.slice(0, 120),
          avatarInitials: deriveInitials(profile.displayName, 'LF'),
          avatarUrl: safeAvatarUrl,
          isPrivateRelayEmail: Boolean(profile.isPrivateRelayEmail),
        })
        .returning({ id: users.id });
      userId = insertedUsers[0].id;
    }

    await db.insert(accounts).values({
      userId,
      provider,
      providerAccountId: profile.providerAccountId,
      providerEmail: profile.email,
      grantedScopes: profile.grantedProviderScopes,
    });
  }

  // 2. Provisiona registros padrão em `user_preferences` e `subscriptions` no primeiro login
  if (isNewUser) {
    await db
      .insert(userPreferences)
      .values({
        userId,
        timezone: 'America/Sao_Paulo',
        currency: 'BRL',
        theme: 'dark',
        density: 'comfortable',
        consistencyTargetPercent: DEFAULT_PERFORMANCE_PREFS.consistencyTargetPercent,
        weeklyWeight: DEFAULT_PERFORMANCE_PREFS.weeklyWeight,
        dailyWeight: DEFAULT_PERFORMANCE_PREFS.dailyWeight,
        monthlySavingsTarget: String(DEFAULT_PERFORMANCE_PREFS.monthlySavingsTarget),
        dashboardConfig: DEFAULT_DASHBOARD_CONFIG,
      })
      .onConflictDoNothing({ target: userPreferences.userId });

    await db
      .insert(subscriptions)
      .values({
        userId,
        planTier: 'full',
        billingCycle: 'monthly',
        status: 'trialing',
        aiCopilotEnabled: false,
        customFeatures: [],
        priceBrl: '0.00',
      })
      .onConflictDoNothing({ target: subscriptions.userId });
  }

  // 3. Se houve opt-in de escopos de integração e chave de criptografia configurada, grava tokens cifrados
  const grants = getIntegrationGrants(provider, tx.requestedScopes);
  if (
    grants.length > 0 &&
    (provider === 'google' || provider === 'microsoft') &&
    profile.accessToken &&
    process.env.TOKEN_ENCRYPTION_KEY?.trim()
  ) {
    const expiresAt = profile.expiresInSeconds
      ? new Date(now.getTime() + profile.expiresInSeconds * 1000)
      : new Date(now.getTime() + 60 * 60 * 1000);

    for (const grant of grants) {
      const aad = `${userId}:${grant.id}`;
      const accessEnv = encryptSecretEnvelope(profile.accessToken, { aad });
      const refreshEnv = profile.refreshToken
        ? encryptSecretEnvelope(profile.refreshToken, { aad })
        : null;

      await db
        .insert(integrationConnections)
        .values({
          userId,
          integrationId: grant.id,
          providerId: provider,
          status: 'connected',
          accountEmail: profile.email,
          requestedScopes: grant.scopes,
          grantedScopes: grant.scopes,
          accessTokenEnc: accessEnv.ciphertext,
          refreshTokenEnc: refreshEnv
            ? `v${refreshEnv.version}:${refreshEnv.iv}:${refreshEnv.authTag}:${refreshEnv.ciphertext}`
            : null,
          encryptionIv: accessEnv.iv,
          encryptionAuthTag: accessEnv.authTag,
          encryptionKeyVersion: accessEnv.version,
          connectedAt: now,
          expiresAt,
          revokedAt: null,
          lastError: null,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [integrationConnections.userId, integrationConnections.integrationId],
          set: {
            providerId: provider,
            status: 'connected',
            accountEmail: profile.email,
            requestedScopes: grant.scopes,
            grantedScopes: grant.scopes,
            accessTokenEnc: accessEnv.ciphertext,
            refreshTokenEnc: refreshEnv
              ? `v${refreshEnv.version}:${refreshEnv.iv}:${refreshEnv.authTag}:${refreshEnv.ciphertext}`
              : null,
            encryptionIv: accessEnv.iv,
            encryptionAuthTag: accessEnv.authTag,
            encryptionKeyVersion: accessEnv.version,
            connectedAt: now,
            expiresAt,
            revokedAt: null,
            lastError: null,
            updatedAt: now,
          },
        });
    }
  }

  // 4. Cria sessão no Neon e define cookie httpOnly
  const { token, expiresAt } = await createSession({
    userId,
    authProvider: provider,
    request,
  });

  // 5. Resolve destino pós-login preservando intenção de plano (somente se ainda não tiver assinatura ativa)
  const resolvedPlanIntent =
    tx.planIntent ?? parsePlanCheckoutIntentFromPath(tx.next);
  let targetPath = sanitizeNextPath(tx.next);

  if (resolvedPlanIntent) {
    const existingSubRows = await db
      .select({
        status: subscriptions.status,
        source: subscriptions.source,
        providerSubscriptionId: subscriptions.providerSubscriptionId,
      })
      .from(subscriptions)
      .where(eq(subscriptions.userId, userId))
      .limit(1);

    if (hasActiveSubscriptionRecord(existingSubRows[0])) {
      targetPath = '/home';
    } else {
      targetPath = buildSettingsPlanCheckoutPath(resolvedPlanIntent);
    }
  }

  const secure = isRequestSecure(request);
  const destination = new URL(targetPath, origin);
  const response = NextResponse.redirect(destination, { status: 303 });
  clearOAuthTransactionCookie(response, secure);
  setSessionCookie(response, token, expiresAt, secure);

  return response;
}

export async function GET(
  request: NextRequest,
  ctx: { params: Promise<{ provider: string }> },
) {
  const { provider } = await ctx.params;
  return handle(request, provider, request.nextUrl.searchParams);
}

/** Apple (response_mode=form_post) envia code/state/user no corpo do POST. */
export async function POST(
  request: NextRequest,
  ctx: { params: Promise<{ provider: string }> },
) {
  const { provider } = await ctx.params;
  const form = await request.formData();
  const params = new URLSearchParams();
  for (const [key, value] of form.entries()) {
    if (typeof value === 'string') params.set(key, value);
  }
  return handle(request, provider, params);
}
