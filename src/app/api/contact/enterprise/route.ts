import { NextResponse, type NextRequest } from 'next/server';
import {
  buildEnterpriseContactEmail,
  validateEnterpriseContactInput,
} from '@/lib/enterpriseContact';
import { consoleEmailAdapter, getEmailProvider } from '@/lib/providers/email';

const MAX_BODY_BYTES = 32 * 1024;

export async function POST(request: NextRequest) {
  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > MAX_BODY_BYTES) {
    return NextResponse.json(
      { error: 'payload_too_large', message: 'Mensagem muito grande.' },
      { status: 413 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'invalid_json', message: 'Corpo JSON inválido.' },
      { status: 400 },
    );
  }

  const validated = validateEnterpriseContactInput(body);
  if (!validated.ok) {
    return NextResponse.json(
      { error: 'validation_error', message: validated.error },
      { status: 400 },
    );
  }

  const supportRecipient =
    process.env.ENTERPRISE_CONTACT_EMAIL?.trim() || 'contato@lifinos.app';
  const emailContent = buildEnterpriseContactEmail(validated.data);

  const primaryProvider = getEmailProvider();
  let sendResult = await primaryProvider.sendEmail({
    to: supportRecipient,
    replyTo: validated.data.email,
    subject: emailContent.subject,
    text: emailContent.text,
    html: emailContent.html,
  });

  // Se o provedor configurado ainda não tiver credenciais no ambiente, usa consoleAdapter como fallback seguro
  if (!sendResult.ok && sendResult.code === 'not_configured' && primaryProvider.id !== 'console') {
    sendResult = await consoleEmailAdapter.sendEmail({
      to: supportRecipient,
      replyTo: validated.data.email,
      subject: emailContent.subject,
      text: emailContent.text,
      html: emailContent.html,
    });
  }

  if (!sendResult.ok) {
    console.error('[POST /api/contact/enterprise] Falha no envio de e-mail:', sendResult);
    return NextResponse.json(
      {
        error: 'email_delivery_failed',
        message:
          'Não foi possível enviar sua solicitação agora. Tente novamente ou escreva para contato@lifinos.app.',
      },
      { status: 502 },
    );
  }

  return NextResponse.json(
    {
      ok: true,
      provider: sendResult.provider,
      messageId: sendResult.messageId,
      message:
        'Solicitação recebida! Nossa equipe Business responderá em breve no seu e-mail corporativo.',
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}
