import { createSign } from 'node:crypto';
import type { AuthProviderId } from '@/types/settings';

export interface ProviderOAuthConfig {
  clientId: string;
  clientSecret: string;
  /** Tenant Entra ID da Microsoft (padrão `'common'`). */
  tenantId?: string;
}

export interface ExchangedOAuthProfile {
  providerAccountId: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  avatarUrl?: string;
  isPrivateRelayEmail?: boolean;
  accessToken?: string;
  refreshToken?: string;
  expiresInSeconds?: number;
  grantedProviderScopes: string[];
}

function derToJoseEs256(derSig: Buffer): Buffer {
  // Converte assinatura ASN.1 DER (SEQUENCE { INTEGER r, INTEGER s }) para raw r||s (64 bytes)
  let offset = 2;
  if (derSig[1] & 0x80) {
    offset += derSig[1] & 0x7f;
  }
  if (derSig[offset] !== 0x02) throw new Error('Assinatura ES256 inválida (r).');
  const rLen = derSig[offset + 1];
  const r = derSig.subarray(offset + 2, offset + 2 + rLen);
  offset += 2 + rLen;

  if (derSig[offset] !== 0x02) throw new Error('Assinatura ES256 inválida (s).');
  const sLen = derSig[offset + 1];
  const s = derSig.subarray(offset + 2, offset + 2 + sLen);

  const out = Buffer.alloc(64);
  const rTrim = r.length > 32 ? r.subarray(r.length - 32) : r;
  const sTrim = s.length > 32 ? s.subarray(s.length - 32) : s;
  rTrim.copy(out, 32 - rTrim.length);
  sTrim.copy(out, 64 - sTrim.length);
  return out;
}

function buildAppleClientSecret(params: {
  clientId: string;
  teamId: string;
  keyId: string;
  privateKeyPem: string;
}): string {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(
    JSON.stringify({ alg: 'ES256', kid: params.keyId, typ: 'JWT' }),
    'utf8',
  ).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      iss: params.teamId,
      iat: now,
      exp: now + 300,
      aud: 'https://appleid.apple.com',
      sub: params.clientId,
    }),
    'utf8',
  ).toString('base64url');

  const signingInput = `${header}.${payload}`;
  const pem = params.privateKeyPem.replace(/\\n/g, '\n');
  const signer = createSign('SHA256');
  signer.update(signingInput);
  signer.end();
  const derSig = signer.sign(pem);
  const joseSig = derToJoseEs256(derSig).toString('base64url');
  return `${signingInput}.${joseSig}`;
}

function decodeJwtPayload(jwt: string): Record<string, unknown> {
  const parts = jwt.split('.');
  if (parts.length !== 3) throw new Error('id_token JWT inválido.');
  return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as Record<string, unknown>;
}

function resolveMicrosoftTenantId(): string {
  const raw = process.env.MICROSOFT_TENANT_ID?.trim() || 'common';
  return raw.replace(/[^a-zA-Z0-9.-]/g, '') || 'common';
}

/**
 * Verifica de forma leve se as variáveis obrigatórias de um provedor OAuth estão
 * preenchidas no servidor (sem expor segredos nem lançar exceções).
 */
export function isProviderOAuthConfigured(provider: AuthProviderId): boolean {
  if (provider === 'google') {
    const clientId = (process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID)?.trim();
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
    return Boolean(clientId && clientSecret);
  }

  if (provider === 'microsoft') {
    const clientId = (
      process.env.MICROSOFT_CLIENT_ID || process.env.NEXT_PUBLIC_MICROSOFT_CLIENT_ID
    )?.trim();
    const clientSecret = process.env.MICROSOFT_CLIENT_SECRET?.trim();
    return Boolean(clientId && clientSecret);
  }

  if (provider === 'apple') {
    const clientId = (
      process.env.APPLE_CLIENT_ID || process.env.NEXT_PUBLIC_APPLE_SERVICES_ID
    )?.trim();
    const teamId = process.env.APPLE_TEAM_ID?.trim();
    const keyId = process.env.APPLE_KEY_ID?.trim();
    const privateKey = process.env.APPLE_PRIVATE_KEY?.trim();
    return Boolean(clientId && teamId && keyId && privateKey);
  }

  return false;
}

/**
 * Resolve credenciais server-side do provedor OAuth.
 * Retorna `null` se qualquer variável obrigatória não estiver configurada ou for inválida.
 */
export function getProviderOAuthConfig(provider: AuthProviderId): ProviderOAuthConfig | null {
  if (provider === 'google') {
    const clientId = (process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID)?.trim();
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) return null;
    return { clientId, clientSecret };
  }

  if (provider === 'microsoft') {
    const clientId = (
      process.env.MICROSOFT_CLIENT_ID || process.env.NEXT_PUBLIC_MICROSOFT_CLIENT_ID
    )?.trim();
    const clientSecret = process.env.MICROSOFT_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) return null;
    return { clientId, clientSecret, tenantId: resolveMicrosoftTenantId() };
  }

  if (provider === 'apple') {
    const clientId = (
      process.env.APPLE_CLIENT_ID || process.env.NEXT_PUBLIC_APPLE_SERVICES_ID
    )?.trim();
    const teamId = process.env.APPLE_TEAM_ID?.trim();
    const keyId = process.env.APPLE_KEY_ID?.trim();
    const privateKey = process.env.APPLE_PRIVATE_KEY?.trim();
    if (!clientId || !teamId || !keyId || !privateKey) return null;
    try {
      return {
        clientId,
        clientSecret: buildAppleClientSecret({
          clientId,
          teamId,
          keyId,
          privateKeyPem: privateKey,
        }),
      };
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Executa a troca real de `code` + `PKCE` por tokens e perfil no provedor OAuth.
 */
export async function exchangeOAuthCode(params: {
  provider: AuthProviderId;
  code: string;
  redirectUri: string;
  codeVerifier: string;
  nonce?: string;
  appleUserJson?: string | null;
  config: ProviderOAuthConfig;
}): Promise<ExchangedOAuthProfile> {
  const { provider, code, redirectUri, codeVerifier, nonce, appleUserJson, config } = params;

  if (provider === 'google') {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: redirectUri,
        code_verifier: codeVerifier,
      }),
    });
    if (!tokenRes.ok) {
      throw new Error(`Google token exchange falhou (${tokenRes.status}).`);
    }
    const tokens = (await tokenRes.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
      id_token?: string;
    };
    if (!tokens.access_token) throw new Error('Google não retornou access_token.');

    const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!infoRes.ok) {
      throw new Error(`Google userinfo falhou (${infoRes.status}).`);
    }
    const info = (await infoRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };
    if (!info.sub || !info.email) {
      throw new Error('Google não retornou identidade válida.');
    }

    return {
      providerAccountId: info.sub,
      email: info.email.trim().toLowerCase(),
      emailVerified: info.email_verified === true,
      displayName: info.name?.trim() || info.email.split('@')[0],
      avatarUrl: info.picture,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiresInSeconds: tokens.expires_in,
      grantedProviderScopes: tokens.scope ? tokens.scope.split(/\s+/).filter(Boolean) : [],
    };
  }

  if (provider === 'microsoft') {
    const tenant = config.tenantId || resolveMicrosoftTenantId();
    const tokenRes = await fetch(
      `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/token`,
      {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: redirectUri,
        code_verifier: codeVerifier,
      }),
    });
    if (!tokenRes.ok) {
      throw new Error(`Microsoft token exchange falhou (${tokenRes.status}).`);
    }
    const tokens = (await tokenRes.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
      id_token?: string;
    };
    if (!tokens.access_token) throw new Error('Microsoft não retornou access_token.');

    const meRes = await fetch('https://graph.microsoft.com/v1.0/me', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!meRes.ok) {
      throw new Error(`Microsoft Graph /me falhou (${meRes.status}).`);
    }
    const me = (await meRes.json()) as {
      id?: string;
      displayName?: string;
      mail?: string | null;
      userPrincipalName?: string;
    };
    const email = (me.mail || me.userPrincipalName || '').trim().toLowerCase();
    if (!me.id || !email) {
      throw new Error('Microsoft não retornou identidade válida.');
    }

    return {
      providerAccountId: me.id,
      email,
      emailVerified: true,
      displayName: me.displayName?.trim() || email.split('@')[0],
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiresInSeconds: tokens.expires_in,
      grantedProviderScopes: tokens.scope ? tokens.scope.split(/\s+/).filter(Boolean) : [],
    };
  }

  // Apple
  const tokenRes = await fetch('https://appleid.apple.com/auth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: redirectUri,
    }),
  });
  if (!tokenRes.ok) {
    throw new Error(`Apple token exchange falhou (${tokenRes.status}).`);
  }
  const tokens = (await tokenRes.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    id_token?: string;
  };
  if (!tokens.id_token) throw new Error('Apple não retornou id_token.');

  const claims = decodeJwtPayload(tokens.id_token);
  if (claims.iss !== 'https://appleid.apple.com' || claims.aud !== config.clientId) {
    throw new Error('id_token da Apple com iss/aud inválidos.');
  }
  if (nonce && claims.nonce !== nonce) {
    throw new Error('Nonce inválido no retorno da Apple.');
  }

  const sub = typeof claims.sub === 'string' ? claims.sub : '';
  const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';
  if (!sub || !email) {
    throw new Error('Apple não retornou identidade válida.');
  }

  let parsedName = '';
  if (appleUserJson) {
    try {
      const u = JSON.parse(appleUserJson) as {
        name?: { firstName?: string; lastName?: string };
      };
      parsedName = [u.name?.firstName, u.name?.lastName].filter(Boolean).join(' ').trim();
    } catch {
      // ignora se não vier JSON de nome
    }
  }

  const isPrivateRelay =
    claims.is_private_email === true ||
    claims.is_private_email === 'true' ||
    email.endsWith('@privaterelay.appleid.com');

  return {
    providerAccountId: sub,
    email,
    emailVerified: claims.email_verified === true || claims.email_verified === 'true',
    displayName: parsedName || email.split('@')[0],
    isPrivateRelayEmail: isPrivateRelay,
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresInSeconds: tokens.expires_in,
    grantedProviderScopes: ['name', 'email'],
  };
}
