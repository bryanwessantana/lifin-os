import { eq } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { db, isDatabaseConfigured } from '@/db';
import { integrationConnections } from '@/db/schema';
import { getAuthCallbackPath } from '@/lib/authProviders';
import {
  generateOAuthState,
  generatePkcePair,
  isRequestSecure,
  requireSession,
  resolveRequestOrigin,
  setOAuthTransactionCookie,
} from '@/lib/server/auth';
import {
  PRODUCTIVITY_INTEGRATION_IDS,
  buildIntegrationAuthorizeUrl,
  mapBatchIntegrationScopesToProvider,
  mapIntegrationScopesToProvider,
  type ProductivityIntegrationId,
  type ProductivityProviderId,
} from '@/lib/server/integrationsHelper';
import { getProviderOAuthConfig } from '@/lib/server/oauthExchange';

const ALL_PRODUCTIVITY_IDS: ProductivityIntegrationId[] = ['calendar', 'email', 'reminders'];

export async function GET(
  request: NextRequest,
  ctx: { params: Promise<{ integrationId: string }> },
) {
  const { integrationId: rawId } = await ctx.params;
  const isBatchAll = rawId === 'all';
  if (!isBatchAll && !PRODUCTIVITY_INTEGRATION_IDS.has(rawId as ProductivityIntegrationId)) {
    return NextResponse.json(
      { error: 'unknown_integration', message: 'Integração não suportada para OAuth.' },
      { status: 404 },
    );
  }

  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;

  const origin = resolveRequestOrigin(request);
  const queryProvider = request.nextUrl.searchParams.get('provider');
  const providerId: ProductivityProviderId =
    queryProvider === 'microsoft'
      ? 'microsoft'
      : queryProvider === 'google'
        ? 'google'
        : auth.session.authProvider === 'microsoft'
          ? 'microsoft'
          : 'google';

  const config = getProviderOAuthConfig(providerId);
  if (!config || !isDatabaseConfigured()) {
    const back = new URL('/settings/integrations', origin);
    back.searchParams.set('integration', rawId);
    back.searchParams.set('integration_error', 'provider_not_configured');
    return NextResponse.redirect(back, { status: 303 });
  }

  const state = generateOAuthState(24);
  const { codeVerifier, codeChallenge } = generatePkcePair();
  const redirectUri = `${origin}${getAuthCallbackPath(providerId)}`;

  if (isBatchAll) {
    // Preserva escopos já concedidos/solicitados de cada integração ou solicita o conjunto completo do pacote
    const existingRows = await db
      .select({
        integrationId: integrationConnections.integrationId,
        requestedScopes: integrationConnections.requestedScopes,
        grantedScopes: integrationConnections.grantedScopes,
      })
      .from(integrationConnections)
      .where(eq(integrationConnections.userId, auth.session.userId));

    const existingScopesByIntegration: Partial<Record<ProductivityIntegrationId, string[]>> = {};
    for (const row of existingRows) {
      if (PRODUCTIVITY_INTEGRATION_IDS.has(row.integrationId as ProductivityIntegrationId)) {
        const merged = [
          ...new Set([
            ...(Array.isArray(row.requestedScopes) ? row.requestedScopes : []),
            ...(Array.isArray(row.grantedScopes) ? row.grantedScopes : []),
          ]),
        ];
        if (merged.length > 0) {
          existingScopesByIntegration[row.integrationId as ProductivityIntegrationId] = merged;
        }
      }
    }

    const { requestedScopesByIntegration, allRequestedScopeIds, providerScopes } =
      mapBatchIntegrationScopesToProvider(
        ALL_PRODUCTIVITY_IDS,
        providerId,
        existingScopesByIntegration,
      );

    const authorizeUrl = buildIntegrationAuthorizeUrl({
      integrationId: 'calendar',
      providerId,
      clientId: config.clientId,
      redirectUri,
      state,
      codeChallenge,
      providerScopes,
      loginHint: auth.session.user.email,
    });

    const response = NextResponse.redirect(authorizeUrl, { status: 302 });
    setOAuthTransactionCookie(
      response,
      {
        provider: providerId,
        state,
        codeVerifier,
        next: '/settings/integrations',
        redirectUri,
        requestedScopes: allRequestedScopeIds,
        createdAt: Date.now(),
        purpose: 'integration',
        integrationId: 'calendar',
        integrationIds: ALL_PRODUCTIVITY_IDS,
        requestedScopesByIntegration,
        userId: auth.session.userId,
      },
      isRequestSecure(request),
    );

    return response;
  }

  const integrationId = rawId as ProductivityIntegrationId;
  const rawScopes = request.nextUrl.searchParams.get('scopes') ?? '';
  const requestedList = rawScopes
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const { requestedScopeIds, providerScopes } = mapIntegrationScopesToProvider(
    integrationId,
    providerId,
    requestedList,
  );

  const authorizeUrl = buildIntegrationAuthorizeUrl({
    integrationId,
    providerId,
    clientId: config.clientId,
    redirectUri,
    state,
    codeChallenge,
    providerScopes,
    loginHint: auth.session.user.email,
  });

  const response = NextResponse.redirect(authorizeUrl, { status: 302 });
  setOAuthTransactionCookie(
    response,
    {
      provider: providerId,
      state,
      codeVerifier,
      next: '/settings/integrations',
      redirectUri,
      requestedScopes: requestedScopeIds,
      createdAt: Date.now(),
      purpose: 'integration',
      integrationId,
      userId: auth.session.userId,
    },
    isRequestSecure(request),
  );

  return response;
}
