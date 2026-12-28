import {
  DEFAULT_AUTH_SESSION,
  type AuthMode,
  type AuthProviderId,
  type AuthSession,
  type IntegrationId,
} from '../types/settings';

/* -------------------------------------------------------------------------- */
/* Catálogo de provedores de login (sem senha própria)                        */
/* -------------------------------------------------------------------------- */

export type AuthService = 'identity' | 'email' | 'calendar';

export interface AuthScopeDef {
  id: string;
  service: AuthService;
  label: string;
  description: string;
  required?: boolean;
  /** Escopos reais enviados ao provedor. */
  providerScopes: string[];
  /** Ao conceder, já conecta esta integração com estas permissões. */
  integration?: { id: IntegrationId; scopes: string[] };
}

export interface AuthProviderDef {
  id: AuthProviderId;
  name: string;
  authorizeUrl: string;
  /** Apple não usa PKCE; autentica o app com client_secret (JWT) no servidor. */
  pkce: boolean;
  /** Apple exige `form_post` quando pede nome/e-mail → callback via POST. */
  responseMode?: 'form_post';
  accountPlaceholder: string;
  scopes: AuthScopeDef[];
}

export const AUTH_PROVIDERS: Record<AuthProviderId, AuthProviderDef> = {
  google: {
    id: 'google',
    name: 'Google',
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    pkce: true,
    accountPlaceholder: 'voce@gmail.com',
    scopes: [
      {
        id: 'identity',
        service: 'identity',
        label: 'Identidade',
        description: 'Nome, e-mail e foto da Conta Google para entrar.',
        required: true,
        providerScopes: ['openid', 'email', 'profile'],
      },
      {
        id: 'email.send',
        service: 'email',
        label: 'Gmail · enviar resumos',
        description: 'Resumos, alertas, lembretes e recados para sua caixa.',
        providerScopes: ['https://www.googleapis.com/auth/gmail.send'],
        integration: { id: 'email', scopes: ['email.send'] },
      },
      {
        id: 'calendar',
        service: 'calendar',
        label: 'Google Agenda',
        description: 'Ler eventos e publicar blocos da rotina e vencimentos.',
        providerScopes: [
          'https://www.googleapis.com/auth/calendar.readonly',
          'https://www.googleapis.com/auth/calendar.events',
        ],
        integration: { id: 'calendar', scopes: ['calendar.read', 'calendar.write'] },
      },
    ],
  },
  microsoft: {
    id: 'microsoft',
    name: 'Microsoft 365',
    authorizeUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    pkce: true,
    accountPlaceholder: 'voce@outlook.com',
    scopes: [
      {
        id: 'identity',
        service: 'identity',
        label: 'Identidade',
        description: 'Nome e e-mail da conta Microsoft (pessoal ou trabalho).',
        required: true,
        providerScopes: ['openid', 'email', 'profile', 'offline_access', 'User.Read'],
      },
      {
        id: 'email.send',
        service: 'email',
        label: 'Outlook · enviar e-mails',
        description: 'Resumos, alertas, lembretes e recados pelo Outlook.',
        providerScopes: ['Mail.Send'],
        integration: { id: 'email', scopes: ['email.send'] },
      },
      {
        id: 'calendar',
        service: 'calendar',
        label: 'Calendário do Outlook',
        description: 'Ler e criar eventos da rotina e vencimentos.',
        providerScopes: ['Calendars.ReadWrite'],
        integration: { id: 'calendar', scopes: ['calendar.read', 'calendar.write'] },
      },
    ],
  },
  apple: {
    id: 'apple',
    name: 'Apple',
    authorizeUrl: 'https://appleid.apple.com/auth/authorize',
    pkce: false,
    responseMode: 'form_post',
    accountPlaceholder: 'voce@icloud.com',
    scopes: [
      {
        id: 'identity',
        service: 'identity',
        label: 'Conta Apple',
        description: 'Nome e e-mail (você pode ocultar o e-mail real com um endereço de retransmissão).',
        required: true,
        providerScopes: ['name', 'email'],
      },
    ],
  },
};

export const AUTH_PROVIDER_ORDER: AuthProviderId[] = ['google', 'microsoft', 'apple'];

export function getRequiredAuthScopes(provider: AuthProviderId): string[] {
  return AUTH_PROVIDERS[provider].scopes.filter((s) => s.required).map((s) => s.id);
}

/* -------------------------------------------------------------------------- */
/* Fluxo                                                                      */
/* -------------------------------------------------------------------------- */

export function getAuthCallbackPath(provider: AuthProviderId): string {
  return `/api/oauth/callback/${provider}`;
}

export function buildSignInUrl(
  provider: AuthProviderId,
  scopeIds: string[],
  params: {
    clientId: string;
    redirectUri: string;
    state: string;
    codeChallenge?: string;
    nonce?: string;
    tenantId?: string;
  },
): string {
  const def = AUTH_PROVIDERS[provider];
  const scopes = def.scopes
    .filter((s) => s.required || scopeIds.includes(s.id))
    .flatMap((s) => s.providerScopes);

  let authorizeBase = def.authorizeUrl;
  if (provider === 'microsoft' && params.tenantId) {
    const safeTenant = params.tenantId.trim().replace(/[^a-zA-Z0-9.-]/g, '') || 'common';
    authorizeBase = `https://login.microsoftonline.com/${encodeURIComponent(safeTenant)}/oauth2/v2.0/authorize`;
  }

  const url = new URL(authorizeBase);
  url.searchParams.set('client_id', params.clientId);
  url.searchParams.set('redirect_uri', params.redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('state', params.state);
  url.searchParams.set('scope', [...new Set(scopes)].join(' '));
  if (params.nonce) url.searchParams.set('nonce', params.nonce);
  if (def.responseMode) url.searchParams.set('response_mode', def.responseMode);
  if (def.pkce && params.codeChallenge) {
    url.searchParams.set('code_challenge', params.codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');
  }
  if (provider === 'google') {
    url.searchParams.set('access_type', 'offline');
    url.searchParams.set('include_granted_scopes', 'true');
    url.searchParams.set('prompt', 'select_account');
  }
  if (provider === 'microsoft') url.searchParams.set('prompt', 'select_account');
  return url.toString();
}

/** Registra o login pendente (provedor, `state` e permissões escolhidas). */
export function beginSignIn(
  session: AuthSession,
  provider: AuthProviderId,
  scopeIds: string[],
  state: string,
  now: Date = new Date(),
): AuthSession {
  const known = new Set(AUTH_PROVIDERS[provider].scopes.map((s) => s.id));
  const requested = [
    ...new Set([...getRequiredAuthScopes(provider), ...scopeIds.filter((s) => known.has(s))]),
  ];
  return {
    ...session,
    pending: { provider, state, requestedScopes: requested, startedAt: now.toISOString() },
  };
}

export interface SignInCallbackInput {
  state: string;
  email?: string;
  grantedScopeIds?: string[];
  error?: string;
}

export type SignInResult =
  | { ok: true; session: AuthSession }
  | { ok: false; session: AuthSession; error: string };

/**
 * Conclui o login a partir do callback (simulado nesta fase). Valida o `state`,
 * exige a permissão de identidade e mantém só os escopos realmente pedidos.
 */
export function completeSignIn(
  session: AuthSession,
  input: SignInCallbackInput,
  now: Date = new Date(),
): SignInResult {
  const pending = session.pending;
  const cleared: AuthSession = { ...session, pending: undefined };
  if (!pending) return { ok: false, session: cleared, error: 'Nenhum login em andamento.' };
  if (input.state !== pending.state) {
    return { ok: false, session: cleared, error: 'State inválido no retorno do provedor (possível CSRF).' };
  }
  if (input.error) {
    return {
      ok: false,
      session: cleared,
      error: input.error === 'access_denied' ? 'Acesso negado no provedor.' : input.error,
    };
  }
  const granted = (input.grantedScopeIds ?? []).filter((s) => pending.requestedScopes.includes(s));
  const missing = getRequiredAuthScopes(pending.provider).filter((s) => !granted.includes(s));
  if (missing.length > 0) {
    return { ok: false, session: cleared, error: 'A permissão de identidade é obrigatória para entrar.' };
  }
  const email = (input.email ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, session: cleared, error: 'O provedor não retornou um e-mail válido.' };
  }

  return {
    ok: true,
    session: {
      mode: 'oauth',
      provider: pending.provider,
      email,
      grantedScopes: granted,
      isAuthenticated: true,
      lastLoginAt: now.toISOString(),
      simulated: true,
    },
  };
}

/** Integrações que o login já deixa conectadas (escopos de e-mail/calendário). */
export function getIntegrationGrants(
  provider: AuthProviderId,
  grantedScopeIds: string[],
): Array<{ id: IntegrationId; scopes: string[] }> {
  return AUTH_PROVIDERS[provider].scopes
    .filter((s) => s.integration && grantedScopeIds.includes(s.id))
    .map((s) => s.integration!);
}

export function createDemoSession(now: Date = new Date()): AuthSession {
  return { ...DEFAULT_AUTH_SESSION, lastLoginAt: now.toISOString() };
}

export const SIGNED_OUT_SESSION: AuthSession = {
  mode: 'signed_out',
  email: '',
  isAuthenticated: false,
};

/**
 * Normaliza a sessão do localStorage. Sessões do antigo login por e-mail/senha
 * (mode 'email') não são mais aceitas: viram "desconectado".
 */
export function sanitizeAuthSession(raw: unknown): AuthSession {
  if (!raw || typeof raw !== 'object') return DEFAULT_AUTH_SESSION;
  const r = raw as Partial<AuthSession> & { mode?: string };
  const modes: AuthMode[] = ['oauth', 'demo', 'signed_out'];
  if (!modes.includes(r.mode as AuthMode)) return SIGNED_OUT_SESSION;
  const provider = r.provider && r.provider in AUTH_PROVIDERS ? r.provider : undefined;
  if (r.mode === 'oauth' && !provider) return SIGNED_OUT_SESSION;

  const pending =
    r.pending && typeof r.pending === 'object' && r.pending.provider in AUTH_PROVIDERS && typeof r.pending.state === 'string'
      ? {
          provider: r.pending.provider,
          state: r.pending.state,
          requestedScopes: Array.isArray(r.pending.requestedScopes) ? r.pending.requestedScopes.map(String) : [],
          startedAt: String(r.pending.startedAt ?? ''),
        }
      : undefined;

  return {
    mode: r.mode as AuthMode,
    email: typeof r.email === 'string' ? r.email : '',
    isAuthenticated: r.mode !== 'signed_out',
    provider: r.mode === 'oauth' ? provider : undefined,
    grantedScopes: Array.isArray(r.grantedScopes) ? r.grantedScopes.map(String) : undefined,
    lastLoginAt: typeof r.lastLoginAt === 'string' ? r.lastLoginAt : undefined,
    pending,
    simulated: r.simulated !== false,
  };
}

export function describeSession(session: AuthSession): string {
  if (!session.isAuthenticated) return 'Desconectado';
  if (session.mode === 'demo') return 'Modo local / demo';
  const providerName = AUTH_PROVIDERS[session.provider ?? 'google'].name;
  if (session.simulated === false) {
    return `${providerName} · Neon Sync`;
  }
  return `${providerName} · ${session.email}`;
}
