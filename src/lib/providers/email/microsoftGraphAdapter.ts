import { normalizeRecipients, type EmailProvider, type SendEmailInput, type SendEmailResult } from './types';

const GRAPH_BASE_URL = 'https://graph.microsoft.com/v1.0';

async function acquireAppOnlyGraphToken(
  env: Record<string, string | undefined> = process.env,
): Promise<string | null> {
  const staticToken = env.MICROSOFT_GRAPH_ACCESS_TOKEN?.trim();
  if (staticToken) return staticToken;

  const clientId = env.MICROSOFT_CLIENT_ID?.trim();
  const clientSecret = env.MICROSOFT_CLIENT_SECRET?.trim();
  const tenantId = env.MICROSOFT_TENANT_ID?.trim();
  if (!clientId || !clientSecret || !tenantId || tenantId === 'common') {
    return null;
  }

  const tokenUrl = `https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`;
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    scope: 'https://graph.microsoft.com/.default',
    grant_type: 'client_credentials',
  });

  const res = await fetch(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!res.ok) return null;
  const payload = (await res.json().catch(() => null)) as { access_token?: string } | null;
  return payload?.access_token?.trim() || null;
}

export function buildMicrosoftGraphMailPayload(input: SendEmailInput) {
  const recipients = normalizeRecipients(input.to);
  const useHtml = Boolean(input.html?.trim());
  const content = useHtml ? input.html!.trim() : (input.text ?? '').trim();

  return {
    message: {
      subject: input.subject.trim(),
      body: {
        contentType: useHtml ? 'HTML' : 'Text',
        content,
      },
      toRecipients: recipients.map((address) => ({
        emailAddress: { address },
      })),
      ...(input.replyTo?.trim()
        ? {
            replyTo: [{ emailAddress: { address: input.replyTo.trim() } }],
          }
        : {}),
    },
    saveToSentItems: true,
  };
}

export class MicrosoftGraphEmailAdapter implements EmailProvider {
  readonly id = 'microsoft-graph' as const;

  isConfigured(env: Record<string, string | undefined> = process.env): boolean {
    if (env.MICROSOFT_GRAPH_ACCESS_TOKEN?.trim()) return true;
    const hasAppCreds = Boolean(
      env.MICROSOFT_CLIENT_ID?.trim() &&
        env.MICROSOFT_CLIENT_SECRET?.trim() &&
        env.MICROSOFT_TENANT_ID?.trim() &&
        env.MICROSOFT_TENANT_ID.trim() !== 'common' &&
        env.MICROSOFT_GRAPH_SENDER?.trim(),
    );
    return hasAppCreds;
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

    const delegatedToken = input.accessToken?.trim();
    const token = delegatedToken || (await acquireAppOnlyGraphToken());
    if (!token) {
      return {
        ok: false,
        provider: this.id,
        code: 'not_configured',
        message:
          'Microsoft Graph não está configurado para envio de e-mail (forneça accessToken OAuth ou credenciais app-only com MICROSOFT_GRAPH_SENDER).',
      };
    }

    const sender = input.fromEmail?.trim() || process.env.MICROSOFT_GRAPH_SENDER?.trim();
    const endpoint = delegatedToken
      ? `${GRAPH_BASE_URL}/me/sendMail`
      : sender
        ? `${GRAPH_BASE_URL}/users/${encodeURIComponent(sender)}/sendMail`
        : null;

    if (!endpoint) {
      return {
        ok: false,
        provider: this.id,
        code: 'not_configured',
        message: 'Configure MICROSOFT_GRAPH_SENDER ou informe fromEmail para envio app-only.',
      };
    }

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(buildMicrosoftGraphMailPayload(input)),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        return {
          ok: false,
          provider: this.id,
          code: res.status === 401 || res.status === 403 ? 'auth_error' : 'upstream_error',
          status: res.status,
          message: `Microsoft Graph sendMail falhou (${res.status}): ${errText.slice(0, 200)}`,
        };
      }

      const requestId = res.headers.get('request-id') ?? `msgraph-${Date.now()}`;
      return {
        ok: true,
        provider: this.id,
        messageId: requestId,
        acceptedAt: new Date().toISOString(),
      };
    } catch (err) {
      return {
        ok: false,
        provider: this.id,
        code: 'upstream_error',
        message: err instanceof Error ? err.message : 'Falha de rede ao chamar Microsoft Graph.',
      };
    }
  }
}

export const microsoftGraphEmailAdapter = new MicrosoftGraphEmailAdapter();
