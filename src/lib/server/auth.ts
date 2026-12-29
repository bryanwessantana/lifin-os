import { and, eq, gt, isNull } from 'drizzle-orm';
import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { db, isDatabaseConfigured } from '@/db';
import { sessions, users } from '@/db/schema';
import type { AuthProviderId } from '@/types/settings';
import {
  OAUTH_TX_COOKIE_DEV_NAME,
  OAUTH_TX_COOKIE_SECURE_NAME,
  OAUTH_TX_TTL_SECONDS,
  SESSION_COOKIE_DEV_NAME,
  SESSION_COOKIE_SECURE_NAME,
  SESSION_TTL_SECONDS,
  decodeOAuthTransaction,
  encodeOAuthTransaction,
  generateSessionToken,
  getOAuthTxCookieName,
  getSessionCookieName,
  hashIpAddress,
  hashSessionToken,
  isHttpsUrl,
  type OAuthTransactionPayload,
} from './authPrimitives';

export * from './authPrimitives';

export interface AuthenticatedUser {
  id: string;
  email: string;
  displayName: string;
  avatarInitials: string;
  avatarUrl: string | null;
  isPrivateRelayEmail: boolean;
}

export interface AuthenticatedSession {
  sessionId: string;
  userId: string;
  authProvider: AuthProviderId;
  expiresAt: string;
  user: AuthenticatedUser;
}

export type RequireSessionResult =
  | { ok: true; session: AuthenticatedSession }
  | { ok: false; response: NextResponse };

function extractCookieValueFromRequest(request: Request, name: string): string | undefined {
  const nextCookies = (request as NextRequest).cookies;
  if (nextCookies && typeof nextCookies.get === 'function') {
    return nextCookies.get(name)?.value;
  }
  const header = request.headers.get('cookie');
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(`${name}=`)) {
      return decodeURIComponent(trimmed.slice(name.length + 1));
    }
  }
  return undefined;
}

async function readCookieValue(name: string, request?: Request): Promise<string | undefined> {
  if (request) {
    return extractCookieValueFromRequest(request, name);
  }
  const store = await cookies();
  return store.get(name)?.value;
}

async function readSessionRawToken(request?: Request): Promise<string | undefined> {
  return (
    (await readCookieValue(SESSION_COOKIE_SECURE_NAME, request)) ??
    (await readCookieValue(SESSION_COOKIE_DEV_NAME, request))
  );
}

export function isRequestSecure(request?: Request): boolean {
  if (process.env.NODE_ENV === 'production') return true;
  if (!request) return isHttpsUrl(process.env.NEXT_PUBLIC_APP_URL);
  const proto = request.headers.get('x-forwarded-proto');
  if (proto) return proto.split(',')[0].trim() === 'https';
  return isHttpsUrl(request.url);
}

/**
 * Cria uma sessão persistida em `sessions` (salvando apenas o hash SHA-256)
 * e retorna o token bruto para ser gravado no cookie `httpOnly`.
 */
export async function createSession(params: {
  userId: string;
  authProvider: AuthProviderId;
  request?: Request;
}): Promise<{ token: string; expiresAt: Date }> {
  const token = generateSessionToken();
  const sessionTokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);

  const rawIp =
    params.request?.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    params.request?.headers.get('x-real-ip') ??
    null;
  const userAgent = params.request?.headers.get('user-agent')?.slice(0, 512) ?? null;

  await db.insert(sessions).values({
    userId: params.userId,
    sessionTokenHash,
    authProvider: params.authProvider,
    ipHash: hashIpAddress(rawIp, process.env.AUTH_SESSION_SECRET),
    userAgent,
    expiresAt,
  });

  return { token, expiresAt };
}

/** Aplica o cookie de sessão `httpOnly` na resposta HTTP. */
export function setSessionCookie(
  response: NextResponse,
  token: string,
  expiresAt: Date,
  secure: boolean,
): void {
  response.cookies.set(getSessionCookieName(secure), token, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
    expires: expiresAt,
  });
}

/** Remove cookies de sessão (dev e produção). */
export function clearSessionCookie(response: NextResponse, secure: boolean): void {
  response.cookies.set(SESSION_COOKIE_DEV_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: false,
    path: '/',
    maxAge: 0,
  });
  if (secure) {
    response.cookies.set(SESSION_COOKIE_SECURE_NAME, '', {
      httpOnly: true,
      sameSite: 'lax',
      secure: true,
      path: '/',
      maxAge: 0,
    });
  }
}

/** Grava cookie temporário `httpOnly` com `state` + `PKCE` para proteger o callback OAuth. */
export function setOAuthTransactionCookie(
  response: NextResponse,
  payload: OAuthTransactionPayload,
  secure: boolean,
): void {
  const isSecureCookie = process.env.NODE_ENV === 'production' || secure;
  const value = encodeOAuthTransaction(payload);
  // Google/Microsoft usam redirect GET cross-site (SameSite=Lax obrigatório);
  // Apple `form_post` usa POST cross-site (SameSite=None em HTTPS).
  const sameSite: 'lax' | 'none' =
    payload.provider === 'apple' && isSecureCookie ? 'none' : 'lax';
  response.cookies.set(getOAuthTxCookieName(isSecureCookie), value, {
    httpOnly: true,
    sameSite,
    secure: isSecureCookie,
    path: '/',
    maxAge: OAUTH_TX_TTL_SECONDS,
  });
}

export function clearOAuthTransactionCookie(response: NextResponse, secure: boolean): void {
  response.cookies.set(OAUTH_TX_COOKIE_DEV_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: false,
    path: '/',
    maxAge: 0,
  });
  if (secure) {
    response.cookies.set(OAUTH_TX_COOKIE_SECURE_NAME, '', {
      httpOnly: true,
      sameSite: 'lax',
      secure: true,
      path: '/',
      maxAge: 0,
    });
  }
}

export async function readOAuthTransactionCookie(
  request?: Request,
): Promise<OAuthTransactionPayload | null> {
  const raw =
    (await readCookieValue(OAUTH_TX_COOKIE_SECURE_NAME, request)) ??
    (await readCookieValue(OAUTH_TX_COOKIE_DEV_NAME, request));
  return decodeOAuthTransaction(raw);
}

/**
 * Lê e valida a sessão atual no PostgreSQL a partir do cookie `httpOnly`.
 * Retorna `null` de forma segura quando não há cookie ou quando `DATABASE_URL` não está configurada.
 */
export async function getSession(request?: Request): Promise<AuthenticatedSession | null> {
  if (!isDatabaseConfigured()) return null;

  const rawToken = await readSessionRawToken(request);
  if (!rawToken) return null;

  const tokenHash = hashSessionToken(rawToken);
  const now = new Date();

  const rows = await db
    .select({
      sessionId: sessions.id,
      userId: sessions.userId,
      authProvider: sessions.authProvider,
      expiresAt: sessions.expiresAt,
      email: users.email,
      displayName: users.displayName,
      avatarInitials: users.avatarInitials,
      avatarUrl: users.avatarUrl,
      isPrivateRelayEmail: users.isPrivateRelayEmail,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(
      and(
        eq(sessions.sessionTokenHash, tokenHash),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, now),
      ),
    )
    .limit(1);

  const row = rows[0];
  if (!row) return null;

  return {
    sessionId: row.sessionId,
    userId: row.userId,
    authProvider: row.authProvider,
    expiresAt: row.expiresAt.toISOString(),
    user: {
      id: row.userId,
      email: row.email,
      displayName: row.displayName,
      avatarInitials: row.avatarInitials,
      avatarUrl: row.avatarUrl,
      isPrivateRelayEmail: row.isPrivateRelayEmail,
    },
  };
}

/**
 * Exige sessão autenticada em Route Handlers; retorna `401` JSON quando ausente ou inválida.
 */
export async function requireSession(request?: Request): Promise<RequireSessionResult> {
  const session = await getSession(request);
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'unauthorized', message: 'Autenticação obrigatória.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } },
      ),
    };
  }
  return { ok: true, session };
}

/**
 * Revoga a sessão atual no PostgreSQL (`revoked_at`) e limpa o cookie de sessão.
 */
export async function revokeSession(
  response: NextResponse,
  request?: Request,
): Promise<boolean> {
  const secure = isRequestSecure(request);
  const rawToken = await readSessionRawToken(request);
  clearSessionCookie(response, secure);

  if (!rawToken || !isDatabaseConfigured()) {
    return false;
  }

  const tokenHash = hashSessionToken(rawToken);
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.sessionTokenHash, tokenHash), isNull(sessions.revokedAt)));

  return true;
}
