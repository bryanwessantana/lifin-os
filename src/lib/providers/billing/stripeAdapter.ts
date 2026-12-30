import type Stripe from 'stripe';
import {
  STRIPE_TRIAL_DAYS,
  buildStripeCheckoutLineItems,
  extractStripeSubscriptionSync,
  getStripeClient,
  getStripeWebhookSecret,
  isStripeConfigured,
} from '@/lib/server/stripe';
import type {
  BillingProvider,
  CreateCheckoutSessionParams,
  CreateCheckoutSessionResult,
  CreatePortalSessionParams,
  CreatePortalSessionResult,
  ParsedBillingWebhookEvent,
} from './types';

export class StripeBillingAdapter implements BillingProvider {
  readonly id = 'stripe' as const;

  isConfigured(): boolean {
    return isStripeConfigured();
  }

  isWebhookConfigured(): boolean {
    return isStripeConfigured() && Boolean(getStripeWebhookSecret());
  }

  async createCheckoutSession(
    params: CreateCheckoutSessionParams,
  ): Promise<CreateCheckoutSessionResult> {
    const stripe = getStripeClient();
    if (!stripe) {
      throw new Error('stripe_not_configured');
    }

    let customerId = params.existingCustomerId?.trim() || null;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: params.userEmail,
        name: params.userDisplayName,
        metadata: { userId: params.userId },
      });
      customerId = customer.id;
    }

    const metadata = {
      userId: params.userId,
      planTier: params.planTier,
      billingCycle: params.billingCycle,
      includeAiAddon: params.includeAiAddon ? 'true' : 'false',
      customFeatures: params.customFeatures.join(','),
    };

    const lineItems = buildStripeCheckoutLineItems({
      planTier: params.planTier,
      billingCycle: params.billingCycle,
      includeAiAddon: params.includeAiAddon,
      customFeatures: params.customFeatures,
    });

    const checkoutSession = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: lineItems,
      allow_promotion_codes: true,
      metadata,
      subscription_data: {
        trial_period_days: params.trialDays ?? STRIPE_TRIAL_DAYS,
        metadata,
      },
      success_url: params.successUrl,
      cancel_url: params.cancelUrl,
    });

    if (!checkoutSession.url) {
      throw new Error('checkout_url_missing');
    }

    return {
      provider: this.id,
      customerId,
      sessionId: checkoutSession.id,
      url: checkoutSession.url,
    };
  }

  async createPortalSession(
    params: CreatePortalSessionParams,
  ): Promise<CreatePortalSessionResult> {
    const stripe = getStripeClient();
    if (!stripe) {
      throw new Error('stripe_not_configured');
    }

    const portalSession = await stripe.billingPortal.sessions.create({
      customer: params.customerId,
      return_url: params.returnUrl,
    });

    return {
      provider: this.id,
      url: portalSession.url,
    };
  }

  async parseWebhookEvent(
    rawBody: string,
    signature: string | null,
  ): Promise<ParsedBillingWebhookEvent> {
    const stripe = getStripeClient();
    const webhookSecret = getStripeWebhookSecret();
    if (!stripe || !webhookSecret) {
      throw new Error('stripe_webhook_not_configured');
    }
    if (!signature) {
      throw new Error('missing_signature');
    }

    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
    } catch {
      throw new Error('invalid_signature');
    }

    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.mode === 'subscription' && session.subscription) {
          const subscriptionId =
            typeof session.subscription === 'string'
              ? session.subscription
              : session.subscription.id;
          const fullSub = await stripe.subscriptions.retrieve(subscriptionId);
          return {
            provider: this.id,
            rawEventType: event.type,
            kind: 'checkout.completed',
            syncPayload: extractStripeSubscriptionSync(fullSub, session.metadata),
          };
        }
        return { provider: this.id, rawEventType: event.type, kind: 'ignored' };
      }

      case 'customer.subscription.updated': {
        const sub = event.data.object as Stripe.Subscription;
        return {
          provider: this.id,
          rawEventType: event.type,
          kind: 'subscription.updated',
          syncPayload: extractStripeSubscriptionSync(sub),
        };
      }

      case 'customer.subscription.deleted': {
        const sub = event.data.object as Stripe.Subscription;
        const syncPayload = extractStripeSubscriptionSync(sub);
        return {
          provider: this.id,
          rawEventType: event.type,
          kind: 'subscription.deleted',
          syncPayload: {
            ...syncPayload,
            status: 'canceled',
          },
        };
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
          return {
            provider: this.id,
            rawEventType: event.type,
            kind: 'payment.failed',
            syncPayload: {
              ...syncPayload,
              status: 'past_due',
            },
            fallbackCustomerId: customerId,
          };
        }

        return {
          provider: this.id,
          rawEventType: event.type,
          kind: 'payment.failed',
          fallbackCustomerId: customerId,
        };
      }

      default:
        return { provider: this.id, rawEventType: event.type, kind: 'ignored' };
    }
  }
}

export const stripeBillingAdapter = new StripeBillingAdapter();
