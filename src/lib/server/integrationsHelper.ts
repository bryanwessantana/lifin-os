import { getIntegrationDef, getRequiredScopeIds } from '@/lib/oauth';
import type { AiProviderId, ConnectionStatus, IntegrationId, OAuthProviderId } from '@/types/settings';

export type StoredIntegrationProviderId = OAuthProviderId | AiProviderId;

export type ProductivityIntegrationId = 'calendar' | 'email' | 'reminders';
export type ProductivityProviderId = 'google' | 'microsoft';

export const PRODUCTIVITY_INTEGRATION_IDS = new Set<ProductivityIntegrationId>([
  'calendar',
  'email',
  'reminders',
]);

export interface IntegrationConnectionRowLike {
  integrationId: IntegrationId;
  providerId: StoredIntegrationProviderId;
  status: ConnectionStatus | 'revoked';
  accountEmail: string | null;
  requestedScopes: string[];
  grantedScopes: string[];
  connectedAt: Date | string | null;
  expiresAt: Date | string | null;
  revokedAt?: Date | string | null;
  lastError: string | null;
  // Campos sensíveis que JAMAIS devem ser serializados para o cliente:
  accessTokenEnc?: string | null;
  refreshTokenEnc?: string | null;
  encryptionIv?: string | null;
  encryptionAuthTag?: string | null;
  encryptionKeyVersion?: number;
}

export interface SafeIntegrationConnectionDto {
  integrationId: IntegrationId;
  providerId: StoredIntegrationProviderId;
  status: ConnectionStatus;
  accountEmail: string | null;
  requestedScopes: string[];
  grantedScopes: string[];
  connectedAt: string | null;
  expiresAt: string | null;
  hasRefreshToken: boolean;
  lastError: string | null;
}

function toIsoOrNull(v: Date | string | null | undefined): string | null {
  if (!v) return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString();
  return typeof v === 'string' ? v : null;
}

/**
 * Serializa uma linha de `integration_connections` para resposta HTTP pública ao dono da sessão.
 * Whitelist estrita: garante que tokens cifrados, IV, authTag e versão de chave nunca vazem.
 */
export function serializeIntegrationConnection(
  row: IntegrationConnectionRowLike,
): SafeIntegrationConnectionDto {
  const normalizedStatus: ConnectionStatus =
    row.status === 'revoked' ? 'disconnected' : row.status;

  return {
    integrationId: row.integrationId,
    providerId: row.providerId,
    status: normalizedStatus,
    accountEmail: row.accountEmail ?? null,
    requestedScopes: Array.isArray(row.requestedScopes) ? [...row.requestedScopes] : [],
    grantedScopes: Array.isArray(row.grantedScopes) ? [...row.grantedScopes] : [],
    connectedAt: toIsoOrNull(row.connectedAt),
    expiresAt: toIsoOrNull(row.expiresAt),
    hasRefreshToken: Boolean(row.refreshTokenEnc),
    lastError: row.lastError ?? null,
  };
}

/**
 * Resolve escopos internos solicitados (sempre incluindo obrigatórios da integração)
 * e retorna os escopos OAuth reais do provedor (`google` ou `microsoft`).
 */
export function mapIntegrationScopesToProvider(
  integrationId: ProductivityIntegrationId,
  providerId: ProductivityProviderId,
  rawRequestedScopeIds: string[],
): { requestedScopeIds: string[]; providerScopes: string[] } {
  const def = getIntegrationDef(integrationId);
  const validIds = new Set(def.scopes.map((s) => s.id));
  const requestedScopeIds = [
    ...new Set([
      ...getRequiredScopeIds(integrationId),
      ...rawRequestedScopeIds.filter((s) => validIds.has(s)),
    ]),
  ];

  const baseScopes =
    providerId === 'google'
      ? ['openid', 'email']
      : ['openid', 'email', 'offline_access', 'User.Read'];

  const mapped = def.scopes
    .filter((s) => requestedScopeIds.includes(s.id))
    .map((s) => s.providerScopes?.[providerId])
    .filter((s): s is string => Boolean(s));

  return {
    requestedScopeIds,
    providerScopes: [...new Set([...baseScopes, ...mapped])],
  };
}

/**
 * Combina escopos de múltiplas integrações (ex.: Calendar + Gmail + Tasks)
 * para renovação/conexão em lote em um único fluxo OAuth incremental.
 */
export function mapBatchIntegrationScopesToProvider(
  integrationIds: ProductivityIntegrationId[],
  providerId: ProductivityProviderId,
  existingScopesByIntegration?: Partial<Record<ProductivityIntegrationId, string[]>>,
): {
  requestedScopesByIntegration: Record<ProductivityIntegrationId, string[]>;
  allRequestedScopeIds: string[];
  providerScopes: string[];
} {
  const requestedScopesByIntegration = {} as Record<ProductivityIntegrationId, string[]>;
  const allRequestedScopeIds: string[] = [];
  const providerScopes: string[] = [];

  for (const id of integrationIds) {
    const existing = existingScopesByIntegration?.[id];
    const targetScopes =
      existing && existing.length > 0
        ? existing
        : getIntegrationDef(id).scopes.map((s) => s.id);
    const mapped = mapIntegrationScopesToProvider(id, providerId, targetScopes);
    requestedScopesByIntegration[id] = mapped.requestedScopeIds;
    allRequestedScopeIds.push(...mapped.requestedScopeIds);
    providerScopes.push(...mapped.providerScopes);
  }

  return {
    requestedScopesByIntegration,
    allRequestedScopeIds: [...new Set(allRequestedScopeIds)],
    providerScopes: [...new Set(providerScopes)],
  };
}

/**
 * Mapeia os escopos efetivamente devolvidos pelo provedor no token exchange
 * de volta para os IDs internos de permissão (detectando concessão parcial).
 */
export function mapProviderScopesToGrantedIds(
  integrationId: ProductivityIntegrationId,
  providerId: ProductivityProviderId,
  grantedProviderScopes: string[],
  requestedScopeIds: string[],
): { grantedScopeIds: string[]; status: 'connected' | 'partial' | 'error' } {
  const def = getIntegrationDef(integrationId);
  const grantedSet = new Set(grantedProviderScopes.map((s) => s.toLowerCase()));

  // Se o provedor não retornou `scope` no body, assume os solicitados (padrão OAuth2 RFC 6749 §5.1)
  const effectiveGranted =
    grantedSet.size === 0
      ? [...requestedScopeIds]
      : def.scopes
          .filter((s) => requestedScopeIds.includes(s.id))
          .filter((s) => {
            const target = s.providerScopes?.[providerId]?.toLowerCase();
            if (!target) return true;
            if (grantedSet.has(target)) return true;
            // Google `calendar.events` / `tasks` também satisfazem leitura quando concedidos
            if (
              providerId === 'google' &&
              s.id === 'calendar.read' &&
              grantedSet.has('https://www.googleapis.com/auth/calendar.events')
            ) {
              return true;
            }
            if (
              providerId === 'google' &&
              s.id === 'tasks.read' &&
              grantedSet.has('https://www.googleapis.com/auth/tasks')
            ) {
              return true;
            }
            if (
              providerId === 'microsoft' &&
              s.id === 'calendar.read' &&
              grantedSet.has('calendars.readwrite')
            ) {
              return true;
            }
            if (
              providerId === 'microsoft' &&
              s.id === 'tasks.read' &&
              grantedSet.has('tasks.readwrite')
            ) {
              return true;
            }
            return false;
          })
          .map((s) => s.id);

  if (effectiveGranted.length === 0) {
    return { grantedScopeIds: [], status: 'error' };
  }

  const allRequestedGranted = requestedScopeIds.every((id) => effectiveGranted.includes(id));
  return {
    grantedScopeIds: effectiveGranted,
    status: allRequestedGranted ? 'connected' : 'partial',
  };
}

/**
 * Monta a URL de autorização OAuth 2.0 incremental para integrações
 * (`access_type=offline` + `prompt=consent` no Google para garantir `refresh_token`).
 */
export function buildIntegrationAuthorizeUrl(params: {
  integrationId: ProductivityIntegrationId;
  providerId: ProductivityProviderId;
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
  providerScopes: string[];
  loginHint?: string;
}): string {
  const baseUrl =
    params.providerId === 'google'
      ? 'https://accounts.google.com/o/oauth2/v2/auth'
      : 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize';

  const url = new URL(baseUrl);
  url.searchParams.set('client_id', params.clientId);
  url.searchParams.set('redirect_uri', params.redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('state', params.state);
  url.searchParams.set('scope', params.providerScopes.join(' '));
  url.searchParams.set('code_challenge', params.codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');

  if (params.loginHint) {
    url.searchParams.set('login_hint', params.loginHint);
  }

  if (params.providerId === 'google') {
    url.searchParams.set('access_type', 'offline');
    url.searchParams.set('include_granted_scopes', 'true');
    url.searchParams.set('prompt', 'consent');
  } else {
    url.searchParams.set('prompt', 'consent');
  }

  return url.toString();
}

/**
 * Tenta revogar o token OAuth diretamente no provedor (best-effort; nunca lança exceção).
 */
export async function revokeProviderTokenBestEffort(
  providerId: StoredIntegrationProviderId,
  token: string,
): Promise<boolean> {
  if (!token) return false;
  try {
    if (providerId === 'google') {
      const res = await fetch('https://oauth2.googleapis.com/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token }),
      });
      return res.ok;
    }
    // Microsoft Graph não possui endpoint público simples de revogação por token opaco sem Graph revokeSignInSessions;
    // a limpeza/revogação no banco garante interrupção imediata pelo LiFin OS.
    return false;
  } catch {
    return false;
  }
}
