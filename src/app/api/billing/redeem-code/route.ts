import { sql } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@/db';
import { betaInviteCodes } from '@/db/schema';
import { normalizeBetaCode, validateBetaInviteCode } from '@/lib/betaCodes';
import { requireSession } from '@/lib/server/auth';

interface RedeemedSubscriptionRow {
  plan_tier: string;
  billing_cycle: string;
  status: string;
  ai_copilot_enabled: boolean;
  source: string;
  redeemed_code: string | null;
  updated_at: string | Date;
}

export async function POST(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'invalid_json', message: 'Corpo da requisição inválido.' },
      { status: 400 },
    );
  }

  const rawCode =
    body && typeof body === 'object' && !Array.isArray(body)
      ? (body as Record<string, unknown>).code
      : undefined;

  const normalizedCode = normalizeBetaCode(rawCode);
  if (!normalizedCode) {
    return NextResponse.json(
      {
        error: 'invalid_code',
        message: 'Informe um código de convite válido (3 a 64 caracteres: letras, números, - ou _).',
      },
      { status: 400 },
    );
  }

  const now = new Date();
  const nowIso = now.toISOString();

  // Busca case-insensitive pelo código normalizado
  const foundRows = await db
    .select()
    .from(betaInviteCodes)
    .where(sql`UPPER(${betaInviteCodes.code}) = ${normalizedCode}`)
    .limit(1);

  const invite = foundRows[0] ?? null;
  const validation = validateBetaInviteCode(invite, now);
  if (!validation.ok) {
    return NextResponse.json(
      { error: validation.error, message: validation.message },
      { status: validation.status, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  // Transação atômica única no PostgreSQL (CTE modificadora de dados compatível com neon-http):
  // garante que used_count só é incrementado se o código ainda estiver válido e, no mesmo commit,
  // atualiza/insere a assinatura em `subscriptions` com status 'active' e origem 'beta_code'.
  const result = await db.execute(sql`
    WITH claimed AS (
      UPDATE beta_invite_codes
      SET used_count = used_count + 1
      WHERE id = ${invite!.id}::uuid
        AND is_active = true
        AND used_count < max_uses
        AND (expires_at IS NULL OR expires_at > ${nowIso}::timestamptz)
      RETURNING id, code, plan_id, includes_ai_addon, max_uses, used_count
    )
    INSERT INTO subscriptions (
      user_id,
      plan_tier,
      billing_cycle,
      status,
      ai_copilot_enabled,
      custom_features,
      price_brl,
      source,
      redeemed_code,
      current_period_start,
      updated_at
    )
    SELECT
      ${auth.session.userId}::uuid,
      ${validation.planTier}::plan_tier,
      'monthly'::billing_cycle,
      'active'::subscription_status,
      claimed.includes_ai_addon,
      '{}'::text[],
      '0.00'::numeric,
      'beta_code',
      UPPER(claimed.code),
      ${nowIso}::timestamptz,
      ${nowIso}::timestamptz
    FROM claimed
    ON CONFLICT (user_id) DO UPDATE SET
      plan_tier = EXCLUDED.plan_tier,
      status = 'active'::subscription_status,
      ai_copilot_enabled = EXCLUDED.ai_copilot_enabled,
      custom_features = EXCLUDED.custom_features,
      price_brl = '0.00'::numeric,
      source = 'beta_code',
      redeemed_code = EXCLUDED.redeemed_code,
      current_period_start = EXCLUDED.current_period_start,
      cancel_at_period_end = false,
      updated_at = EXCLUDED.updated_at
    RETURNING
      plan_tier,
      billing_cycle,
      status,
      ai_copilot_enabled,
      source,
      redeemed_code,
      updated_at
  `);

  const rows = (result.rows ?? []) as unknown as RedeemedSubscriptionRow[];
  const redeemed = rows[0];

  if (!redeemed) {
    return NextResponse.json(
      {
        error: 'code_exhausted',
        message: 'Este código de convite não está mais disponível (esgotado, expirado ou inativo).',
      },
      { status: 409, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  return NextResponse.json(
    {
      ok: true,
      subscription: {
        planId: invite!.planId,
        planTier: redeemed.plan_tier,
        billingCycle: redeemed.billing_cycle,
        status: redeemed.status,
        includesAiAddon: Boolean(redeemed.ai_copilot_enabled),
        aiCopilotEnabled: Boolean(redeemed.ai_copilot_enabled),
        source: redeemed.source,
        redeemedCode: redeemed.redeemed_code,
        updatedAt:
          redeemed.updated_at instanceof Date
            ? redeemed.updated_at.toISOString()
            : String(redeemed.updated_at),
      },
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}
