import { eq } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { db, isDatabaseConfigured } from '@/db';
import { subscriptions } from '@/db/schema';
import { requireSession } from '@/lib/server/auth';
import { getStripeClient, isStripeConfigured } from '@/lib/server/stripe';

function resolveAppOrigin(request: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // fallback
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
          'O portal de gerenciamento Stripe ainda não está configurado neste ambiente.',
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
        message: 'Portal Stripe indisponível neste ambiente no momento.',
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const rows = await db
    .select({
      providerCustomerId: subscriptions.providerCustomerId,
    })
    .from(subscriptions)
    .where(eq(subscriptions.userId, auth.session.userId))
    .limit(1);

  const customerId = rows[0]?.providerCustomerId?.trim();
  if (!customerId) {
    return NextResponse.json(
      {
        error: 'no_stripe_customer',
        message: 'Nenhuma assinatura Stripe encontrada para esta conta.',
      },
      { status: 404, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  try {
    const origin = resolveAppOrigin(request);
    const portalSession = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: `${origin}/settings/plan`,
    });

    return NextResponse.json(
      {
        ok: true,
        url: portalSession.url,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    console.error('[POST /api/stripe/portal] Erro ao abrir Stripe Customer Portal:', err);
    return NextResponse.json(
      {
        error: 'stripe_portal_failed',
        message: 'Não foi possível abrir o portal de assinatura agora. Tente novamente.',
      },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
