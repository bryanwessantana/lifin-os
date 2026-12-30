import { normalizeRecipients, type EmailProvider, type SendEmailInput, type SendEmailResult } from './types';

export class ConsoleEmailAdapter implements EmailProvider {
  readonly id = 'console' as const;

  isConfigured(): boolean {
    return true;
  }

  async sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
    const recipients = normalizeRecipients(input.to);
    if (recipients.length === 0 || !input.subject.trim() || (!input.html?.trim() && !input.text?.trim())) {
      return {
        ok: false,
        provider: this.id,
        code: 'invalid_input',
        message: 'Destinatário válido, assunto e conteúdo (html ou text) são obrigatórios.',
      };
    }

    const messageId = `console-${Date.now().toString(36)}`;
    const acceptedAt = new Date().toISOString();
    const preview = (input.text ?? input.html ?? '').replace(/\s+/g, ' ').trim().slice(0, 140);

    console.info('[EmailProvider:console]', {
      messageId,
      to: recipients,
      subject: input.subject.trim(),
      preview,
      acceptedAt,
    });

    return {
      ok: true,
      provider: this.id,
      messageId,
      acceptedAt,
    };
  }
}

export const consoleEmailAdapter = new ConsoleEmailAdapter();
