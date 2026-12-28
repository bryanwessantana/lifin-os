import { eq } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { db, isDatabaseConfigured } from '@/db';
import { subscriptions } from '@/db/schema';
import { requireSession } from '@/lib/server/auth';
import {
  STRIPE_TRIAL_DAYS,
  buildStripeCheckoutLineItems,
  getStripeClient,
  isStripeConfigured,
  validateStripeCheckoutInput,
} from '@/lib/server/stripe';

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

  if (!isStripeConfigured()) {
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

  const stripe = getStripeClient();
  if (!stripe || !isDatabaseConfigured()) {
    return NextResponse.json(
      {
        error: 'stripe_not_configured',
        configured: false,
        message: 'Checkout Stripe indisponível neste ambiente no momento.',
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
    // 1. Reutiliza ou cria o Stripe Customer do usuário logado
    const existingRows = await db
      .select({
        providerCustomerId: subscriptions.providerCustomerId,
      })
      .from(subscriptions)
      .where(eq(subscriptions.userId, userId))
      .limit(1);

    let customerId = existingRows[0]?.providerCustomerId?.trim() || null;

    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        name: user.displayName,
        metadata: { userId },
      });
      customerId = customer.id;

      const now = new Date();
      await db
        .insert(subscriptions)
        .values({
          userId,
          providerCustomerId: customerId,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: subscriptions.userId,
          set: {
            providerCustomerId: customerId,
            updatedAt: now,
          },
        });
    }

    const origin = resolveAppOrigin(request);
    const metadata = {
      userId,
      planTier: validated.data.planTier,
      billingCycle: validated.data.billingCycle,
      includeAiAddon: validated.data.includeAiAddon ? 'true' : 'false',
      customFeatures: validated.data.customFeatures.join(','),
    };

    const lineItems = buildStripeCheckoutLineItems(validated.data);

    const checkoutSession = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: lineItems,
      allow_promotion_codes: true,
      metadata,
      subscription_data: {
        trial_period_days: STRIPE_TRIAL_DAYS,
        metadata,
      },
      success_url: `${origin}/settings/plan?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/settings/plan?checkout=canceled`,
    });

    if (!checkoutSession.url) {
      return NextResponse.json(
        {
          error: 'checkout_url_missing',
          message: 'Não foi possível gerar a URL de checkout do Stripe.',
        },
        { status: 502 },
      );
    }

    return NextResponse.json(
      {
        ok: true,
        url: checkoutSession.url,
        sessionId: checkoutSession.id,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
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
