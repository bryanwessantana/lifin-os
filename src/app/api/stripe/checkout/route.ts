import { eq } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { db, isDatabaseConfigured } from '@/db';
import { subscriptions } from '@/db/schema';
import { getBillingProvider } from '@/lib/providers/billing';
import { requireSession } from '@/lib/server/auth';
import { STRIPE_TRIAL_DAYS, validateStripeCheckoutInput } from '@/lib/server/stripe';

function resolveAppOrigin(request: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // fallback para origin da requisição
    }
  }
  return request.nextUrl.origin;
}

export async function POST(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;

  const billing = getBillingProvider('stripe');

  if (!billing.isConfigured() || !isDatabaseConfigured()) {
    return NextResponse.json(
      {
        error: 'stripe_not_configured',
        configured: false,
        message:
          'O checkout com cartão (Stripe) ainda não foi ativado neste ambiente. Se você tiver um código Beta, resgate em Configurações → Plano.',
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'invalid_json', message: 'Corpo da requisição inválido.' },
      { status: 400 },
    );
  }

  const validated = validateStripeCheckoutInput(body);
  if (!validated.ok) {
    return NextResponse.json(
      { error: 'invalid_payload', message: validated.message },
      { status: 400 },
    );
  }

  const { userId, user } = auth.session;

  try {
    const existingRows = await db
      .select({
        providerCustomerId: subscriptions.providerCustomerId,
      })
      .from(subscriptions)
      .where(eq(subscriptions.userId, userId))
      .limit(1);

    const existingCustomerId = existingRows[0]?.providerCustomerId?.trim() || null;
    const origin = resolveAppOrigin(request);

    const result = await billing.createCheckoutSession({
      userId,
      userEmail: user.email,
      userDisplayName: user.displayName,
      existingCustomerId,
      planTier: validated.data.planTier,
      billingCycle: validated.data.billingCycle,
      includeAiAddon: validated.data.includeAiAddon,
      customFeatures: validated.data.customFeatures,
      trialDays: STRIPE_TRIAL_DAYS,
      successUrl: `${origin}/settings/plan?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${origin}/settings/plan?checkout=canceled`,
    });

    if (!existingCustomerId && result.customerId) {
      const now = new Date();
      await db
        .insert(subscriptions)
        .values({
          userId,
          providerCustomerId: result.customerId,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: subscriptions.userId,
          set: {
            providerCustomerId: result.customerId,
            updatedAt: now,
          },
        });
    }

    return NextResponse.json(
      {
        ok: true,
        url: result.url,
        sessionId: result.sessionId,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    if (err instanceof Error && err.message === 'checkout_url_missing') {
      return NextResponse.json(
        {
          error: 'checkout_url_missing',
          message: 'Não foi possível gerar a URL de checkout do Stripe.',
        },
        { status: 502 },
      );
    }
    console.error('[POST /api/stripe/checkout] Erro ao criar sessão Stripe:', err);
    return NextResponse.json(
      {
        error: 'stripe_checkout_failed',
        message: 'Não foi possível iniciar o checkout no Stripe agora. Tente novamente em instantes.',
      },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
