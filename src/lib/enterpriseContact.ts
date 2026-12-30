/**
 * Validação e formatação do formulário de contato Enterprise / Suporte Business
 * (POST /api/contact/enterprise -> EmailProvider).
 */

export interface EnterpriseContactPayload {
  name: string;
  email: string;
  company: string;
  estimatedSeats: string;
  message: string;
  planInterest?: string;
}

export type EnterpriseContactValidationResult =
  | { ok: true; data: EnterpriseContactPayload }
  | { ok: false; error: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function validateEnterpriseContactInput(
  raw: unknown,
): EnterpriseContactValidationResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Payload inválido.' };
  }

  const r = raw as Record<string, unknown>;
  const name = typeof r.name === 'string' ? r.name.replace(/\s+/g, ' ').trim() : '';
  const email = typeof r.email === 'string' ? r.email.trim().toLowerCase() : '';
  const company = typeof r.company === 'string' ? r.company.replace(/\s+/g, ' ').trim() : '';
  const rawSeats =
    typeof r.estimatedSeats === 'number'
      ? String(r.estimatedSeats)
      : typeof r.estimatedSeats === 'string'
        ? r.estimatedSeats.trim()
        : '';
  const message = typeof r.message === 'string' ? r.message.trim() : '';
  const planInterest =
    typeof r.planInterest === 'string' && r.planInterest.trim()
      ? r.planInterest.trim().slice(0, 40)
      : 'Enterprise';

  if (name.length < 2 || name.length > 120) {
    return { ok: false, error: 'Informe seu nome completo (mínimo 2 caracteres).' };
  }
  if (!EMAIL_RE.test(email) || email.length > 255) {
    return { ok: false, error: 'Informe um e-mail corporativo válido.' };
  }
  if (company.length < 2 || company.length > 120) {
    return { ok: false, error: 'Informe o nome da empresa.' };
  }
  if (!rawSeats || rawSeats.length > 40) {
    return { ok: false, error: 'Informe a quantidade estimada de assentos.' };
  }
  if (message.length < 10 || message.length > 2000) {
    return {
      ok: false,
      error: 'Descreva sua necessidade em pelo menos 10 caracteres (máx. 2000).',
    };
  }

  return {
    ok: true,
    data: {
      name,
      email,
      company,
      estimatedSeats: rawSeats,
      message,
      planInterest,
    },
  };
}

export function buildEnterpriseContactEmail(data: EnterpriseContactPayload): {
  subject: string;
  text: string;
  html: string;
} {
  const plan = data.planInterest || 'Enterprise';
  const subject = `[LiFin OS ${plan}] Novo contato comercial — ${data.company}`;

  const text = [
    `Nova solicitação comercial (${plan}) no LiFin OS`,
    '',
    `Nome: ${data.name}`,
    `E-mail corporativo: ${data.email}`,
    `Empresa: ${data.company}`,
    `Assentos estimados: ${data.estimatedSeats}`,
    '',
    'Mensagem:',
    data.message,
  ].join('\n');

  const html = [
    `<div style="font-family:system-ui,-apple-system,sans-serif;line-height:1.5;color:#111827">`,
    `<h2 style="margin:0 0 12px">Nova solicitação ${escapeHtml(plan)} — LiFin OS</h2>`,
    `<table style="border-collapse:collapse;width:100%;max-width:560px;margin-bottom:16px">`,
    `<tr><td style="padding:6px 0;color:#6b7280;width:160px">Nome</td><td style="padding:6px 0;font-weight:600">${escapeHtml(data.name)}</td></tr>`,
    `<tr><td style="padding:6px 0;color:#6b7280">E-mail corporativo</td><td style="padding:6px 0"><a href="mailto:${escapeHtml(data.email)}">${escapeHtml(data.email)}</a></td></tr>`,
    `<tr><td style="padding:6px 0;color:#6b7280">Empresa</td><td style="padding:6px 0;font-weight:600">${escapeHtml(data.company)}</td></tr>`,
    `<tr><td style="padding:6px 0;color:#6b7280">Assentos estimados</td><td style="padding:6px 0">${escapeHtml(data.estimatedSeats)}</td></tr>`,
    `</table>`,
    `<p style="margin:0 0 6px;color:#6b7280;font-size:13px">Mensagem:</p>`,
    `<div style="padding:12px 14px;border-radius:10px;background:#f5f6f8;white-space:pre-wrap">${escapeHtml(data.message)}</div>`,
    `</div>`,
  ].join('');

  return { subject, text, html };
}
