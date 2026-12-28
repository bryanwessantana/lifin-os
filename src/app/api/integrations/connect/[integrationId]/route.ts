import { NextResponse, type NextRequest } from 'next/server';
import { isDatabaseConfigured } from '@/db';
import { getAuthCallbackPath } from '@/lib/authProviders';
import {
  generateOAuthState,
  generatePkcePair,
  isRequestSecure,
  requireSession,
  setOAuthTransactionCookie,
} from '@/lib/server/auth';
import {
  PRODUCTIVITY_INTEGRATION_IDS,
  buildIntegrationAuthorizeUrl,
  mapIntegrationScopesToProvider,
  type ProductivityIntegrationId,
  type ProductivityProviderId,
} from '@/lib/server/integrationsHelper';
import { getProviderOAuthConfig } from '@/lib/server/oauthExchange';

function resolveAppOrigin(request: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // fallback
    }
  }
  return request.nextUrl.origin;
}

export async function GET(
  request: NextRequest,
  ctx: { params: Promise<{ integrationId: string }> },
) {
  const { integrationId: rawId } = await ctx.params;
  if (!PRODUCTIVITY_INTEGRATION_IDS.has(rawId as ProductivityIntegrationId)) {
    return NextResponse.json(
      { error: 'unknown_integration', message: 'Integração não suportada para OAuth.' },
      { status: 404 },
    );
  }
  const integrationId = rawId as ProductivityIntegrationId;

  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;

  const origin = resolveAppOrigin(request);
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
    back.searchParams.set('integration', integrationId);
    back.searchParams.set('integration_error', 'provider_not_configured');
    return NextResponse.redirect(back, { status: 303 });
  }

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

  const state = generateOAuthState(24);
  const { codeVerifier, codeChallenge } = generatePkcePair();
  const redirectUri = `${origin}${getAuthCallbackPath(providerId)}`;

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
