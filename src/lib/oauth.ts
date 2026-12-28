import {
  DISCONNECTED_CONNECTION,
  type ConnectionStatus,
  type IntegrationId,
  type OAuthConnection,
  type OAuthProviderId,
} from '../types/settings';

/* -------------------------------------------------------------------------- */
/* Catálogo de provedores e permissões                                        */
/* -------------------------------------------------------------------------- */

export interface OAuthProviderDef {
  id: OAuthProviderId;
  name: string;
  authorizeUrl: string;
  /** Escopos de identidade sempre pedidos (OIDC). */
  baseScopes: string[];
  /** Nome do parâmetro de retorno (OpenRouter usa `callback_url`). */
  redirectParam: 'redirect_uri' | 'callback_url';
}

export const OAUTH_PROVIDERS: Record<OAuthProviderId, OAuthProviderDef> = {
  google: {
    id: 'google',
    name: 'Google',
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    baseScopes: ['openid', 'email'],
    redirectParam: 'redirect_uri',
  },
  microsoft: {
    id: 'microsoft',
    name: 'Microsoft',
    authorizeUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    baseScopes: ['openid', 'email', 'offline_access'],
    redirectParam: 'redirect_uri',
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter',
    authorizeUrl: 'https://openrouter.ai/auth',
    baseScopes: [],
    redirectParam: 'callback_url',
  },
};

export interface IntegrationScopeDef {
  id: string;
  label: string;
  description: string;
  access: 'read' | 'write';
  required?: boolean;
  /** Escopo real do provedor; ausente = permissão aplicada pelo próprio app. */
  providerScopes?: Partial<Record<OAuthProviderId, string>>;
}

export interface IntegrationDef {
  id: IntegrationId;
  title: string;
  description: string;
  providers: OAuthProviderId[];
  scopes: IntegrationScopeDef[];
}

export const INTEGRATIONS: IntegrationDef[] = [
  {
    id: 'calendar',
    title: 'Calendário',
    description: 'Sincronize a grade semanal e os vencimentos com sua agenda.',
    providers: ['google', 'microsoft'],
    scopes: [
      {
        id: 'calendar.read',
        label: 'Ler eventos da agenda',
        description: 'Mostra compromissos existentes na grade semanal.',
        access: 'read',
        required: true,
        providerScopes: {
          google: 'https://www.googleapis.com/auth/calendar.readonly',
          microsoft: 'Calendars.Read',
        },
      },
      {
        id: 'calendar.write',
        label: 'Criar e editar eventos',
        description: 'Publica blocos da rotina e vencimentos de contas na agenda.',
        access: 'write',
        providerScopes: {
          google: 'https://www.googleapis.com/auth/calendar.events',
          microsoft: 'Calendars.ReadWrite',
        },
      },
    ],
  },
  {
    id: 'email',
    title: 'E-mail',
    description: 'Envio de resumos, alertas, lembretes e recados para a sua caixa.',
    providers: ['google', 'microsoft'],
    scopes: [
      {
        id: 'email.send',
        label: 'Enviar e-mails em seu nome',
        description: 'Resumos semanais, alertas de contas e recados do Coach.',
        access: 'write',
        required: true,
        providerScopes: {
          google: 'https://www.googleapis.com/auth/gmail.send',
          microsoft: 'Mail.Send',
        },
      },
      {
        id: 'email.read',
        label: 'Ler e-mails',
        description: 'Opcional: identificar boletos e faturas recebidos.',
        access: 'read',
        providerScopes: {
          google: 'https://www.googleapis.com/auth/gmail.readonly',
          microsoft: 'Mail.Read',
        },
      },
    ],
  },
  {
    id: 'reminders',
    title: 'Lembretes',
    description: 'Crie lembretes e tarefas no app de tarefas do seu provedor.',
    providers: ['google', 'microsoft'],
    scopes: [
      {
        id: 'tasks.read',
        label: 'Ler listas de tarefas',
        description: 'Importa tarefas existentes para a rotina semanal.',
        access: 'read',
        required: true,
        providerScopes: {
          google: 'https://www.googleapis.com/auth/tasks.readonly',
          microsoft: 'Tasks.Read',
        },
      },
      {
        id: 'tasks.write',
        label: 'Criar e concluir lembretes',
        description: 'Check-ins diários e contas a vencer viram lembretes.',
        access: 'write',
        providerScopes: {
          google: 'https://www.googleapis.com/auth/tasks',
          microsoft: 'Tasks.ReadWrite',
        },
      },
    ],
  },
  {
    id: 'ai',
    title: 'Assistente de IA',
    description: 'Conecte sua conta via OAuth (PKCE) e defina o que a IA pode ler ou escrever.',
    providers: ['openrouter'],
    scopes: [
      {
        id: 'ai.inference',
        label: 'Usar modelos com sua conta',
        description: 'Gera insights do Coach usando os créditos da sua conta.',
        access: 'read',
        required: true,
      },
      {
        id: 'ai.read_finance',
        label: 'Ler resumo financeiro',
        description: 'Totais do mês, metas e categorias (sem dados bancários).',
        access: 'read',
      },
      {
        id: 'ai.read_routine',
        label: 'Ler rotina e hábitos',
        description: 'Aderência semanal, hábitos e tarefas.',
        access: 'read',
      },
      {
        id: 'ai.write_suggestions',
        label: 'Criar sugestões de lançamentos',
        description: 'A IA pode propor lançamentos e tarefas (você confirma).',
        access: 'write',
      },
    ],
  },
];

export function getIntegrationDef(id: IntegrationId): IntegrationDef {
  const def = INTEGRATIONS.find((i) => i.id === id);
  if (!def) throw new Error(`Integração desconhecida: ${id}`);
  return def;
}

export function getRequiredScopeIds(id: IntegrationId): string[] {
  return getIntegrationDef(id)
    .scopes.filter((s) => s.required)
    .map((s) => s.id);
}

/* -------------------------------------------------------------------------- */
/* State / PKCE                                                               */
/* -------------------------------------------------------------------------- */

function base64Url(bytes: Uint8Array): string {
  let bin = '';
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function generateRandomToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return base64Url(bytes);
}

export async function createPkceChallenge(verifier: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(verifier),
  );
  return base64Url(new Uint8Array(digest));
}

/* -------------------------------------------------------------------------- */
/* Fluxo                                                                      */
/* -------------------------------------------------------------------------- */

export interface AuthorizationParams {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}

/** Monta a URL de autorização real do provedor (exibida/usada quando houver backend). */
export function buildAuthorizationUrl(
  integrationId: IntegrationId,
  providerId: OAuthProviderId,
  scopeIds: string[],
  params: AuthorizationParams,
): string {
  const provider = OAUTH_PROVIDERS[providerId];
  const def = getIntegrationDef(integrationId);
  const providerScopes = def.scopes
    .filter((s) => scopeIds.includes(s.id))
    .map((s) => s.providerScopes?.[providerId])
    .filter((s): s is string => !!s);

  const url = new URL(provider.authorizeUrl);
  url.searchParams.set(provider.redirectParam, params.redirectUri);
  url.searchParams.set('code_challenge', params.codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');

  if (providerId !== 'openrouter') {
    url.searchParams.set('client_id', params.clientId);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('state', params.state);
    url.searchParams.set('scope', [...provider.baseScopes, ...providerScopes].join(' '));
    if (providerId === 'google') {
      url.searchParams.set('access_type', 'offline');
      url.searchParams.set('include_granted_scopes', 'true');
      url.searchParams.set('prompt', 'consent');
    }
  }

  return url.toString();
}

/** Inicia a autorização: garante escopos obrigatórios e registra o `state`. */
export function startAuthorization(
  integrationId: IntegrationId,
  providerId: OAuthProviderId,
  scopeIds: string[],
  state: string,
  previous: OAuthConnection = DISCONNECTED_CONNECTION,
): OAuthConnection {
  const def = getIntegrationDef(integrationId);
  if (!def.providers.includes(providerId)) {
    throw new Error(`Provedor ${providerId} não suportado em ${integrationId}`);
  }
  const known = new Set(def.scopes.map((s) => s.id));
  const requested = [
    ...new Set([...getRequiredScopeIds(integrationId), ...scopeIds.filter((s) => known.has(s))]),
  ];
  return {
    ...previous,
    status: 'awaiting_callback',
    providerId,
    requestedScopes: requested,
    pendingState: state,
    errorMessage: undefined,
    simulated: true,
  };
}

export interface OAuthCallbackInput {
  state: string;
  grantedScopeIds?: string[];
  accountEmail?: string;
  error?: string;
}

/**
 * Processa o retorno do provedor (simulado nesta fase). Valida o `state`,
 * restringe as permissões concedidas às pedidas e define o status final.
 * Tokens nunca são guardados no navegador — no backend real eles ficam no servidor.
 */
export function completeAuthorization(
  connection: OAuthConnection,
  integrationId: IntegrationId,
  input: OAuthCallbackInput,
  now: Date = new Date(),
): OAuthConnection {
  if (connection.status !== 'awaiting_callback' || !connection.pendingState) {
    return { ...connection, status: 'error', errorMessage: 'Nenhuma autorização em andamento.' };
  }
  if (input.state !== connection.pendingState) {
    return {
      ...connection,
      status: 'error',
      pendingState: undefined,
      errorMessage: 'State inválido no callback (possível CSRF). Tente conectar novamente.',
    };
  }
  if (input.error) {
    return {
      ...connection,
      status: 'error',
      pendingState: undefined,
      errorMessage:
        input.error === 'access_denied' ? 'Acesso negado no provedor.' : input.error,
    };
  }

  const granted = (input.grantedScopeIds ?? []).filter((s) =>
    connection.requestedScopes.includes(s),
  );
  const missingRequired = getRequiredScopeIds(integrationId).filter((s) => !granted.includes(s));
  if (missingRequired.length > 0 && granted.length === 0) {
    return {
      ...connection,
      status: 'error',
      pendingState: undefined,
      errorMessage: 'Nenhuma permissão concedida.',
    };
  }

  const status: ConnectionStatus =
    granted.length === connection.requestedScopes.length ? 'connected' : 'partial';

  return {
    ...connection,
    status,
    grantedScopes: granted,
    accountEmail: input.accountEmail ?? connection.accountEmail,
    connectedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + 60 * 60 * 1000).toISOString(),
    pendingState: undefined,
    errorMessage: undefined,
  };
}

export function disconnect(): OAuthConnection {
  return DISCONNECTED_CONNECTION;
}

export function hasScope(connection: OAuthConnection, scopeId: string): boolean {
  return (
    (connection.status === 'connected' || connection.status === 'partial') &&
    connection.grantedScopes.includes(scopeId)
  );
}

export function isUsable(connection: OAuthConnection, integrationId: IntegrationId): boolean {
  return getRequiredScopeIds(integrationId).every((s) => hasScope(connection, s));
}

export function getMissingScopes(connection: OAuthConnection): string[] {
  return connection.requestedScopes.filter((s) => !connection.grantedScopes.includes(s));
}

/** Indica se a autorização conectada atingiu `expiresAt` e precisa ser renovada. */
export function isConnectionExpired(
  connection: OAuthConnection,
  now: Date = new Date(),
): boolean {
  if (connection.status !== 'connected' && connection.status !== 'partial') {
    return false;
  }
  if (!connection.expiresAt) return false;
  const expiresMs = Date.parse(connection.expiresAt);
  if (Number.isNaN(expiresMs)) return false;
  return expiresMs <= now.getTime();
}

export const CONNECTION_STATUS_LABELS: Record<ConnectionStatus, string> = {
  disconnected: 'Desconectado',
  awaiting_callback: 'Aguardando autorização',
  partial: 'Permissões pendentes',
  connected: 'Conectado',
  error: 'Erro na conexão',
};

/** Normaliza conexões vindas do localStorage (ex.: versões antigas). */
export function sanitizeConnection(raw: unknown): OAuthConnection {
  if (!raw || typeof raw !== 'object') return DISCONNECTED_CONNECTION;
  const c = raw as Partial<OAuthConnection>;
  const validStatus: ConnectionStatus[] = [
    'disconnected',
    'awaiting_callback',
    'partial',
    'connected',
    'error',
  ];
  return {
    status: validStatus.includes(c.status as ConnectionStatus)
      ? (c.status as ConnectionStatus)
      : 'disconnected',
    providerId: c.providerId ?? null,
    requestedScopes: Array.isArray(c.requestedScopes) ? c.requestedScopes.map(String) : [],
    grantedScopes: Array.isArray(c.grantedScopes) ? c.grantedScopes.map(String) : [],
    accountEmail: typeof c.accountEmail === 'string' ? c.accountEmail : undefined,
    connectedAt: typeof c.connectedAt === 'string' ? c.connectedAt : undefined,
    expiresAt: typeof c.expiresAt === 'string' ? c.expiresAt : undefined,
    pendingState: typeof c.pendingState === 'string' ? c.pendingState : undefined,
    errorMessage: typeof c.errorMessage === 'string' ? c.errorMessage : undefined,
    simulated: c.simulated !== false,
  };
}
