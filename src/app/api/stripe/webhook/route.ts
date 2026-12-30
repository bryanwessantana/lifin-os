import { eq } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { db, isDatabaseConfigured } from '@/db';
import { subscriptions } from '@/db/schema';
import { getBillingProvider } from '@/lib/providers/billing';
import { syncStripeSubscriptionToDb } from '@/lib/server/stripe';

export async function POST(request: NextRequest) {
  const billing = getBillingProvider('stripe');

  if (!billing.isWebhookConfigured() || !isDatabaseConfigured()) {
    return NextResponse.json(
      {
        error: 'stripe_webhook_not_configured',
        message: 'Webhook Stripe não configurado neste ambiente.',
      },
      { status: 503 },
    );
  }

  const signature = request.headers.get('stripe-signature');
  if (!signature) {
    return NextResponse.json(
      { error: 'missing_signature', message: 'Cabeçalho stripe-signature ausente.' },
      { status: 400 },
    );
  }

  const rawBody = await request.text();

  try {
    const parsed = await billing.parseWebhookEvent(rawBody, signature);

    if (parsed.syncPayload) {
      await syncStripeSubscriptionToDb(parsed.syncPayload);
    } else if (parsed.kind === 'payment.failed' && parsed.fallbackCustomerId) {
      await db
        .update(subscriptions)
        .set({ status: 'past_due', updatedAt: new Date() })
        .where(eq(subscriptions.providerCustomerId, parsed.fallbackCustomerId));
    }

    return NextResponse.json(
      { received: true, eventType: parsed.rawEventType },
      { status: 200 },
    );
  } catch (err) {
    if (err instanceof Error && err.message === 'invalid_signature') {
      return NextResponse.json(
        { error: 'invalid_signature', message: 'Assinatura do webhook Stripe inválida.' },
        { status: 400 },
      );
    }
    console.error('[POST /api/stripe/webhook] Erro ao processar evento:', err);
    return NextResponse.json(
      { error: 'webhook_processing_failed' },
      { status: 500 },
    );
  }
}
