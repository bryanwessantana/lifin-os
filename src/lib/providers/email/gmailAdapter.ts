import { normalizeRecipients, type EmailProvider, type SendEmailInput, type SendEmailResult } from './types';

const GMAIL_SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';

function encodeMimeHeaderUtf8(value: string): string {
  const clean = value.replace(/[\r\n]+/g, ' ').trim();
  if (/^[\x20-\x7E]*$/.test(clean)) return clean;
  return `=?UTF-8?B?${Buffer.from(clean, 'utf8').toString('base64')}?=`;
}

/**
 * Monta uma mensagem RFC 2822 pronta para base64url na Gmail API (`users.messages.send`).
 */
export function buildRawGmailMessage(input: SendEmailInput): string {
  const recipients = normalizeRecipients(input.to);
  const headers: string[] = [
    `To: ${recipients.join(', ')}`,
    `Subject: ${encodeMimeHeaderUtf8(input.subject)}`,
    'MIME-Version: 1.0',
  ];

  if (input.fromEmail?.trim()) {
    headers.push(`From: ${input.fromEmail.trim()}`);
  }
  if (input.replyTo?.trim()) {
    headers.push(`Reply-To: ${input.replyTo.trim()}`);
  }
  if (input.headers) {
    for (const [k, v] of Object.entries(input.headers)) {
      const safeKey = k.replace(/[\r\n:]+/g, '').trim();
      const safeVal = v.replace(/[\r\n]+/g, ' ').trim();
      if (safeKey && safeVal) headers.push(`${safeKey}: ${safeVal}`);
    }
  }

  const hasText = Boolean(input.text?.trim());
  const hasHtml = Boolean(input.html?.trim());

  if (hasText && hasHtml) {
    const boundary = `lifin_alt_${Date.now().toString(36)}`;
    headers.push(`Content-Type: multipart/alternative; boundary="${boundary}"`);
    return [
      headers.join('\r\n'),
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset="UTF-8"',
      '',
      input.text!.trim(),
      `--${boundary}`,
      'Content-Type: text/html; charset="UTF-8"',
      '',
      input.html!.trim(),
      `--${boundary}--`,
    ].join('\r\n');
  }

  if (hasHtml) {
    headers.push('Content-Type: text/html; charset="UTF-8"');
    return `${headers.join('\r\n')}\r\n\r\n${input.html!.trim()}`;
  }

  headers.push('Content-Type: text/plain; charset="UTF-8"');
  return `${headers.join('\r\n')}\r\n\r\n${(input.text ?? '').trim()}`;
}

export class GmailEmailAdapter implements EmailProvider {
  readonly id = 'gmail' as const;

  isConfigured(env: Record<string, string | undefined> = process.env): boolean {
    return Boolean(env.GMAIL_ACCESS_TOKEN?.trim());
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

    const token = input.accessToken?.trim() || process.env.GMAIL_ACCESS_TOKEN?.trim();
    if (!token) {
      return {
        ok: false,
        provider: this.id,
        code: 'not_configured',
        message:
          'Gmail API não está configurada para envio (forneça accessToken OAuth com escopo gmail.send ou GMAIL_ACCESS_TOKEN).',
      };
    }

    const rawMime = buildRawGmailMessage(input);
    const rawBase64Url = Buffer.from(rawMime, 'utf8').toString('base64url');

    try {
      const res = await fetch(GMAIL_SEND_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ raw: rawBase64Url }),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        return {
          ok: false,
          provider: this.id,
          code: res.status === 401 || res.status === 403 ? 'auth_error' : 'upstream_error',
          status: res.status,
          message: `Gmail API send falhou (${res.status}): ${errText.slice(0, 200)}`,
        };
      }

      const payload = (await res.json().catch(() => null)) as { id?: string } | null;
      return {
        ok: true,
        provider: this.id,
        messageId: payload?.id ?? `gmail-${Date.now()}`,
        acceptedAt: new Date().toISOString(),
      };
    } catch (err) {
      return {
        ok: false,
        provider: this.id,
        code: 'upstream_error',
        message: err instanceof Error ? err.message : 'Falha de rede ao chamar Gmail API.',
      };
    }
  }
}

export const gmailEmailAdapter = new GmailEmailAdapter();
