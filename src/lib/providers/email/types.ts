export type EmailProviderId = 'microsoft-graph' | 'gmail' | 'console';

export interface SendEmailInput {
  to: string | string[];
  subject: string;
  html?: string;
  text?: string;
  fromEmail?: string;
  replyTo?: string;
  /** Token OAuth delegado opcional (ex.: envio em nome do usuário autenticado). */
  accessToken?: string;
  headers?: Record<string, string>;
}

export type SendEmailResult =
  | {
      ok: true;
      provider: EmailProviderId;
      messageId: string;
      acceptedAt: string;
    }
  | {
      ok: false;
      provider: EmailProviderId;
      code: 'not_configured' | 'invalid_input' | 'auth_error' | 'upstream_error';
      message: string;
      status?: number;
    };

export interface EmailProvider {
  readonly id: EmailProviderId;
  isConfigured(): boolean;
  sendEmail(input: SendEmailInput): Promise<SendEmailResult>;
}

export function normalizeRecipients(to: string | string[]): string[] {
  const list = Array.isArray(to) ? to : [to];
  return list
    .map((addr) => addr.trim())
    .filter((addr) => addr.length > 3 && addr.includes('@'));
}
