export type AppLanguage = 'pt-BR' | 'en';

export interface AccountProfile {
  displayName: string;
  avatarInitials: string;
  /** Foto local (data URL re-codificada em canvas, ~256px). */
  avatarDataUrl?: string;
  /** Reservado para quando houver storage remoto (S3/Supabase etc.). */
  avatarUrl?: string;
  timezone: string;
  currency: 'BRL';
  language?: AppLanguage;
}

/** Sem senha própria: só OAuth de terceiros ou modo local/demo. */
export type AuthMode = 'oauth' | 'demo' | 'signed_out';
export type AuthProviderId = 'google' | 'microsoft' | 'apple';

/** Login iniciado e aguardando o callback do provedor. */
export interface PendingSignIn {
  provider: AuthProviderId;
  /** `state` anti-CSRF que precisa voltar idêntico no callback. */
  state: string;
  requestedScopes: string[];
  startedAt: string;
}

export interface AuthSession {
  mode: AuthMode;
  email: string;
  isAuthenticated: boolean;
  provider?: AuthProviderId;
  /** IDs de permissão concedidos no login (ver `AUTH_PROVIDERS`). */
  grantedScopes?: string[];
  lastLoginAt?: string;
  pending?: PendingSignIn;
  /** true enquanto não há troca real de token no servidor. */
  simulated?: boolean;
}

/* ----------------------------- Integrações OAuth ----------------------------- */

export type IntegrationId = 'calendar' | 'email' | 'reminders' | 'ai';
export type OAuthProviderId = 'google' | 'microsoft' | 'openrouter';
export type AiProviderId = 'groq' | 'gemini' | 'anthropic' | 'openrouter';

/**
 * - disconnected: nunca conectado / desconectado
 * - awaiting_callback: autorização iniciada, aguardando retorno do provedor
 * - partial: conectado, mas o usuário negou parte das permissões pedidas
 * - connected: todas as permissões solicitadas concedidas
 * - error: callback falhou (negado, state inválido etc.)
 */
export type ConnectionStatus =
  | 'disconnected'
  | 'awaiting_callback'
  | 'partial'
  | 'connected'
  | 'error';

export interface OAuthConnection {
  status: ConnectionStatus;
  providerId: OAuthProviderId | null;
  requestedScopes: string[];
  grantedScopes: string[];
  accountEmail?: string;
  connectedAt?: string;
  expiresAt?: string;
  /** true quando existe refresh_token cifrado salvo no servidor (renovação automática ativa). */
  hasRefreshToken?: boolean;
  /** `state` anti-CSRF da autorização em andamento. */
  pendingState?: string;
  errorMessage?: string;
  /** true enquanto o callback é simulado localmente (sem backend). */
  simulated: boolean;
}

export type DigestFrequency = 'DIARIO' | 'SEMANAL' | 'MENSAL';
export type ReminderChannel = 'Push / Navegador' | 'E-mail' | 'Tarefas do provedor';

export interface CalendarIntegrationPrefs {
  syncScheduleBlocks: boolean;
  syncBillsDue: boolean;
}

export interface EmailIntegrationPrefs {
  frequency: DigestFrequency;
  sendSummaries: boolean;
  sendAlerts: boolean;
  sendReminders: boolean;
}

export interface RemindersIntegrationPrefs {
  channel: ReminderChannel;
  morningDigestTime: string;
  eveningCheckInTime: string;
  includeBillsDue: boolean;
}

export interface AiIntegrationPrefs {
  model: string;
}

export interface IntegrationPrefsMap {
  calendar: CalendarIntegrationPrefs;
  email: EmailIntegrationPrefs;
  reminders: RemindersIntegrationPrefs;
  ai: AiIntegrationPrefs;
}

export interface IntegrationsDraftConfig extends IntegrationPrefsMap {
  connections: Record<IntegrationId, OAuthConnection>;
}

export const DISCONNECTED_CONNECTION: OAuthConnection = {
  status: 'disconnected',
  providerId: null,
  requestedScopes: [],
  grantedScopes: [],
  simulated: true,
};

export const DEFAULT_ACCOUNT_PROFILE: AccountProfile = {
  displayName: 'Usuário Executivo',
  avatarInitials: 'UE',
  timezone: 'America/Sao_Paulo',
  currency: 'BRL',
  language: 'pt-BR',
};

export const DEFAULT_AUTH_SESSION: AuthSession = {
  mode: 'demo',
  email: 'demo@lifin.local',
  isAuthenticated: true,
  simulated: true,
};

export const DEFAULT_INTEGRATIONS_DRAFT: IntegrationsDraftConfig = {
  calendar: {
    syncScheduleBlocks: true,
    syncBillsDue: true,
  },
  email: {
    frequency: 'SEMANAL',
    sendSummaries: true,
    sendAlerts: true,
    sendReminders: true,
  },
  reminders: {
    channel: 'E-mail',
    morningDigestTime: '07:30',
    eveningCheckInTime: '20:30',
    includeBillsDue: true,
  },
  ai: {
    model: 'openrouter/auto',
  },
  connections: {
    calendar: DISCONNECTED_CONNECTION,
    email: DISCONNECTED_CONNECTION,
    reminders: DISCONNECTED_CONNECTION,
    ai: DISCONNECTED_CONNECTION,
  },
};
