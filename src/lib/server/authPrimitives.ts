import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { PlanCheckoutIntent } from '@/lib/planCheckoutIntent';
import type { AuthProviderId, IntegrationId } from '@/types/settings';

export const SESSION_COOKIE_SECURE_NAME = '__Host-lifin_session';
export const SESSION_COOKIE_DEV_NAME = 'lifin_session';
export const OAUTH_TX_COOKIE_SECURE_NAME = '__Host-lifin_oauth_tx';
export const OAUTH_TX_COOKIE_DEV_NAME = 'lifin_oauth_tx';

export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 dias
export const OAUTH_TX_TTL_SECONDS = 15 * 60; // 15 minutos

export interface OAuthTransactionPayload {
  provider: AuthProviderId;
  state: string;
  codeVerifier: string;
  nonce?: string;
  next: string;
  /** `redirect_uri` exato enviado ao provedor no `/start` para garantir paridade no `/callback`. */
  redirectUri?: string;
  requestedScopes: string[];
  createdAt: number;
  /** 'login' (padrão) ou 'integration' (OAuth incremental para integration_connections). */
  purpose?: 'login' | 'integration';
  integrationId?: IntegrationId;
  /** Lista de integrações quando o fluxo OAuth renova/conecta múltiplas em lote (ex.: Google Workspace). */
  integrationIds?: IntegrationId[];
  /** Escopos internos solicitados por integração no fluxo em lote. */
  requestedScopesByIntegration?: Record<string, string[]>;
  /** Intenção de assinatura preservada de `/` ou `/planos` até o pós-login. */
  planIntent?: PlanCheckoutIntent;
  userId?: string;
}

/** Gera token opaco de sessão (256 bits de entropia CSPRNG). */
export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Calcula o hash SHA-256 (64 hex chars) salvo em `sessions.session_token_hash`. */
export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/** Gera hash determinístico de IP para auditoria sem persistir IP puro. */
export function hashIpAddress(ip: string | null | undefined, secret?: string): string | null {
  const clean = ip?.trim();
  if (!clean) return null;
  return createHash('sha256')
    .update(`${secret ?? ''}:${clean}`, 'utf8')
    .digest('hex');
}

/** Calcula `code_challenge` PKCE S256 a partir de um `code_verifier`. */
export function computePkceChallenge(codeVerifier: string): string {
  return createHash('sha256').update(codeVerifier, 'ascii').digest('base64url');
}

/** Gera par PKCE compatível com RFC 7636 (43+ chars base64url + S256). */
export function generatePkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = randomBytes(32).toString('base64url');
  return {
    codeVerifier,
    codeChallenge: computePkceChallenge(codeVerifier),
  };
}

/** Gera valor aleatório base64url para `state` ou `nonce`. */
export function generateOAuthState(byteLength = 24): string {
  return randomBytes(byteLength).toString('base64url');
}

/** Comparação em tempo constante contra ataques de timing/CSRF. */
export function timingSafeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Garante que o destino pós-login seja um caminho relativo interno seguro
 * (previne open redirect com `//evil.com`, esquemas absolutos ou loop em `/login`).
 */
export function sanitizeNextPath(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return '/home';
  const trimmed = raw.trim();
  if (
    trimmed === '/' ||
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    trimmed.includes('\r') ||
    trimmed.includes('\n') ||
    trimmed === '/login' ||
    trimmed.startsWith('/login?') ||
    trimmed.startsWith('/login/')
  ) {
    return '/home';
  }
  return trimmed;
}

/**
 * Resolve a origem real da requisição (respeitando `x-forwarded-host` / `x-forwarded-proto`
 * em proxies como Vercel) para que cookie de sessão/OAuth e `redirect_uri` usem sempre o
 * mesmo host (`www` vs. apex, domínio customizado, preview ou `localhost`).
 */
export function resolveRequestOrigin(request: {
  headers: Pick<Headers, 'get'>;
  url: string;
}): string {
  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const host = forwardedHost || request.headers.get('host')?.split(',')[0]?.trim();
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();

  if (host) {
    const isLocalHost =
      host.startsWith('localhost') || host.startsWith('127.0.0.1') || host.startsWith('[::1]');
    const proto =
      forwardedProto === 'http' || forwardedProto === 'https'
        ? forwardedProto
        : request.url.startsWith('https://')
          ? 'https'
          : !isLocalHost && process.env.NODE_ENV === 'production'
            ? 'https'
            : 'http';
    return `${proto}://${host}`;
  }

  try {
    return new URL(request.url).origin;
  } catch {
    const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
    if (configured) {
      try {
        return new URL(configured).origin;
      } catch {
        // ignore
      }
    }
    return 'http://localhost:3000';
  }
}

export function isHttpsUrl(urlOrOrigin?: string | null): boolean {
  if (urlOrOrigin && urlOrOrigin.toLowerCase().startsWith('https://')) {
    return true;
  }
  return process.env.NODE_ENV === 'production';
}

export function getSessionCookieName(secure: boolean): string {
  return secure ? SESSION_COOKIE_SECURE_NAME : SESSION_COOKIE_DEV_NAME;
}

export function getOAuthTxCookieName(secure: boolean): string {
  return secure ? OAUTH_TX_COOKIE_SECURE_NAME : OAUTH_TX_COOKIE_DEV_NAME;
}

function resolveSigningSecret(explicit?: string): string {
  const secret = explicit ?? process.env.AUTH_SESSION_SECRET?.trim();
  if (secret && secret.length >= 16) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('AUTH_SESSION_SECRET não configurada (mínimo 16 caracteres em produção).');
  }
  return 'lifin-os-dev-fallback-session-secret-not-for-prod';
}

/** Serializa e assina (HMAC-SHA256) o payload temporário da transação OAuth. */
export function encodeOAuthTransaction(
  payload: OAuthTransactionPayload,
  secret?: string,
): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = createHmac('sha256', resolveSigningSecret(secret))
    .update(encoded, 'utf8')
    .digest('base64url');
  return `${encoded}.${sig}`;
}

/** Valida assinatura HMAC e expiração do cookie temporário OAuth. */
export function decodeOAuthTransaction(
  rawCookie: string | undefined | null,
  options?: { secret?: string; nowMs?: number },
): OAuthTransactionPayload | null {
  if (!rawCookie || typeof rawCookie !== 'string') return null;
  const dot = rawCookie.indexOf('.');
  if (dot <= 0 || dot !== rawCookie.lastIndexOf('.')) return null;

  const encoded = rawCookie.slice(0, dot);
  const sig = rawCookie.slice(dot + 1);
  const expectedSig = createHmac('sha256', resolveSigningSecret(options?.secret))
    .update(encoded, 'utf8')
    .digest('base64url');

  if (!timingSafeEqualStrings(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as Partial<OAuthTransactionPayload>;

    if (
      !parsed ||
      (parsed.provider !== 'google' &&
        parsed.provider !== 'microsoft' &&
        parsed.provider !== 'apple') ||
      typeof parsed.state !== 'string' ||
      typeof parsed.codeVerifier !== 'string' ||
      typeof parsed.createdAt !== 'number'
    ) {
      return null;
    }

    const nowMs = options?.nowMs ?? Date.now();
    if (nowMs - parsed.createdAt > OAUTH_TX_TTL_SECONDS * 1000 || parsed.createdAt > nowMs + 60_000) {
      return null;
    }

    return {
      provider: parsed.provider,
      state: parsed.state,
      codeVerifier: parsed.codeVerifier,
      nonce: typeof parsed.nonce === 'string' ? parsed.nonce : undefined,
      next: sanitizeNextPath(parsed.next),
      redirectUri:
        typeof parsed.redirectUri === 'string' &&
        (parsed.redirectUri.startsWith('https://') || parsed.redirectUri.startsWith('http://'))
          ? parsed.redirectUri
          : undefined,
      requestedScopes: Array.isArray(parsed.requestedScopes)
        ? parsed.requestedScopes.map(String)
        : [],
      createdAt: parsed.createdAt,
      purpose: parsed.purpose === 'integration' ? 'integration' : 'login',
      integrationId:
        parsed.integrationId === 'calendar' ||
        parsed.integrationId === 'email' ||
        parsed.integrationId === 'reminders' ||
        parsed.integrationId === 'ai'
          ? parsed.integrationId
          : undefined,
      userId: typeof parsed.userId === 'string' ? parsed.userId : undefined,
    };
  } catch {
    return null;
  }
}
