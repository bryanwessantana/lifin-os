import { NextResponse, type NextRequest } from 'next/server';

/**
 * Callback OAuth (login e integrações). Ponto de entrada da troca real
 * `code` → tokens, que deve acontecer SOMENTE no servidor:
 *  1. validar `state` (cookie httpOnly gravado ao iniciar o login);
 *  2. trocar `code` + `code_verifier` (PKCE) por tokens no endpoint do provedor
 *     (Apple: autenticar com client_secret JWT; resposta chega via POST form_post);
 *  3. validar o id_token, criar sessão em cookie httpOnly e guardar refresh token cifrado.
 * Enquanto isso não existe, o fluxo é simulado no navegador e esta rota
 * devolve o usuário ao /login com um erro explícito.
 */
const PROVIDERS = new Set(['google', 'microsoft', 'apple', 'openrouter']);

async function handle(request: NextRequest, provider: string, params: URLSearchParams) {
  const loginUrl = new URL('/login', request.url);
  if (!PROVIDERS.has(provider)) {
    return NextResponse.json({ error: 'unknown_provider' }, { status: 404 });
  }
  const providerError = params.get('error');
  loginUrl.searchParams.set('provider', provider);
  loginUrl.searchParams.set('oauth_error', providerError ? 'access_denied' : 'server_exchange_not_configured');
  return NextResponse.redirect(loginUrl, { status: 303 });
}

export async function GET(request: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  return handle(request, provider, request.nextUrl.searchParams);
}

/** Apple (response_mode=form_post) envia code/state no corpo. */
export async function POST(request: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  const form = await request.formData();
  const params = new URLSearchParams();
  for (const [key, value] of form.entries()) if (typeof value === 'string') params.set(key, value);
  return handle(request, provider, params);
}
