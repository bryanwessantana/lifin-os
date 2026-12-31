import { NextResponse, type NextRequest } from 'next/server';
import { db, isDatabaseConfigured } from '@/db';
import {
  AUTH_PROVIDERS,
  buildSignInUrl,
  getAuthCallbackPath,
  getRequiredAuthScopes,
} from '@/lib/authProviders';
import {
  buildSettingsPlanCheckoutPath,
  parsePlanCheckoutIntentFromParams,
  parsePlanCheckoutIntentFromPath,
} from '@/lib/planCheckoutIntent';
import {
  generateOAuthState,
  generatePkcePair,
  isRequestSecure,
  resolveRequestOrigin,
  sanitizeNextPath,
  setOAuthTransactionCookie,
} from '@/lib/server/auth';
import { getProviderOAuthConfig } from '@/lib/server/oauthExchange';
import type { AuthProviderId } from '@/types/settings';

const SUPPORTED_PROVIDERS = new Set<AuthProviderId>(['google', 'microsoft', 'apple']);

export async function GET(
  request: NextRequest,
  ctx: { params: Promise<{ provider: string }> },
) {
  const { provider: rawProvider } = await ctx.params;
  if (!SUPPORTED_PROVIDERS.has(rawProvider as AuthProviderId)) {
    return NextResponse.json({ error: 'unknown_provider' }, { status: 404 });
  }
  const provider = rawProvider as AuthProviderId;
  const origin = resolveRequestOrigin(request);

  const config = getProviderOAuthConfig(provider);
  if (!config || !isDatabaseConfigured()) {
    const loginUrl = new URL('/login', origin);
    loginUrl.searchParams.set('error', 'server_exchange_not_configured');
    loginUrl.searchParams.set('provider', provider);
    return NextResponse.redirect(loginUrl, { status: 303 });
  }

  // Princípio do menor privilégio: apenas identidade por padrão; escopos extras só se pedidos via query.
  const allowedOptional = new Set(
    AUTH_PROVIDERS[provider].scopes.filter((s) => !s.required).map((s) => s.id),
  );
  const rawScopes = request.nextUrl.searchParams.get('scopes') ?? '';
  const optInScopes = rawScopes
    .split(',')
    .map((s) => s.trim())
    .filter((s) => allowedOptional.has(s));

  const requestedScopes = [...new Set([...getRequiredAuthScopes(provider), ...optInScopes])];
  const rawNext = sanitizeNextPath(request.nextUrl.searchParams.get('next'));
  const planIntent =
    parsePlanCheckoutIntentFromParams(request.nextUrl.searchParams) ??
    parsePlanCheckoutIntentFromPath(rawNext);
  const next = planIntent ? buildSettingsPlanCheckoutPath(planIntent) : rawNext;
  const state = generateOAuthState(24);
  const { codeVerifier, codeChallenge } = generatePkcePair();
  const nonce = provider === 'apple' ? generateOAuthState(16) : undefined;
  const redirectUri = `${origin}${getAuthCallbackPath(provider)}`;

  const authorizeUrl = buildSignInUrl(provider, optInScopes, {
    clientId: config.clientId,
    redirectUri,
    state,
    codeChallenge: AUTH_PROVIDERS[provider].pkce ? codeChallenge : undefined,
    nonce,
    tenantId: config.tenantId,
  });

  // Garante referência ao schema/cliente lazy somente em runtime
  void db;

  const response = NextResponse.redirect(authorizeUrl, { status: 302 });
  setOAuthTransactionCookie(
    response,
    {
      provider,
      state,
      codeVerifier,
      nonce,
      next,
      redirectUri,
      requestedScopes,
      ...(planIntent ? { planIntent } : {}),
      createdAt: Date.now(),
    },
    isRequestSecure(request),
  );

  return response;
}
