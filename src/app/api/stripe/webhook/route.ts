import { eq } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import type Stripe from 'stripe';
import { db, isDatabaseConfigured } from '@/db';
import { subscriptions } from '@/db/schema';
import {
  extractStripeSubscriptionSync,
  getStripeClient,
  getStripeWebhookSecret,
  syncStripeSubscriptionToDb,
} from '@/lib/server/stripe';

export async function POST(request: NextRequest) {
  const stripe = getStripeClient();
  const webhookSecret = getStripeWebhookSecret();

  if (!stripe || !webhookSecret || !isDatabaseConfigured()) {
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
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    console.error('[POST /api/stripe/webhook] Assinatura inválida:', err);
    return NextResponse.json(
      { error: 'invalid_signature', message: 'Assinatura do webhook Stripe inválida.' },
      { status: 400 },
    );
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.mode === 'subscription' && session.subscription) {
          const subscriptionId =
            typeof session.subscription === 'string'
              ? session.subscription
              : session.subscription.id;
          const fullSub = await stripe.subscriptions.retrieve(subscriptionId);
          const syncPayload = extractStripeSubscriptionSync(fullSub, session.metadata);
          await syncStripeSubscriptionToDb(syncPayload);
        }
        break;
      }

      case 'customer.subscription.updated': {
        const sub = event.data.object as Stripe.Subscription;
        await syncStripeSubscriptionToDb(extractStripeSubscriptionSync(sub));
        break;
      }

      case 'customer.subscription.deleted': {
        const sub = event.data.object as Stripe.Subscription;
        const syncPayload = extractStripeSubscriptionSync(sub);
        await syncStripeSubscriptionToDb({
          ...syncPayload,
          status: 'canceled',
        });
        break;
      }

      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice;
        const parentSub = invoice.parent?.subscription_details?.subscription;
        const subscriptionId =
          typeof parentSub === 'string'
            ? parentSub
            : parentSub && typeof parentSub === 'object'
              ? parentSub.id
              : null;
        const customerId =
          typeof invoice.customer === 'string'
            ? invoice.customer
            : invoice.customer && typeof invoice.customer === 'object'
              ? invoice.customer.id
              : null;

        if (subscriptionId) {
          const fullSub = await stripe.subscriptions.retrieve(subscriptionId);
          const syncPayload = extractStripeSubscriptionSync(fullSub);
          await syncStripeSubscriptionToDb({
            ...syncPayload,
            status: 'past_due',
          });
        } else if (customerId) {
          await db
            .update(subscriptions)
            .set({ status: 'past_due', updatedAt: new Date() })
            .where(eq(subscriptions.providerCustomerId, customerId));
        }
        break;
      }

      default:
        // Outros eventos Stripe são confirmados com 200 sem erro
        break;
    }

    return NextResponse.json({ received: true, eventType: event.type }, { status: 200 });
  } catch (err) {
    console.error('[POST /api/stripe/webhook] Erro ao processar evento:', {
      eventType: event.type,
      err,
    });
    return NextResponse.json(
      { error: 'webhook_processing_failed' },
      { status: 500 },
    );
  }
}
