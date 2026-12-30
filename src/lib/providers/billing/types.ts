import type { BillingCycle, FeatureId, PlanTier } from '@/lib/plans';
import type { NormalizedStripeSubscriptionSync } from '@/lib/server/stripe';

export type BillingProviderId = 'stripe';

export interface CreateCheckoutSessionParams {
  userId: string;
  userEmail: string;
  userDisplayName: string;
  existingCustomerId?: string | null;
  planTier: PlanTier;
  billingCycle: BillingCycle;
  includeAiAddon: boolean;
  customFeatures: FeatureId[];
  successUrl: string;
  cancelUrl: string;
  trialDays?: number;
}

export interface CreateCheckoutSessionResult {
  provider: BillingProviderId;
  customerId: string;
  sessionId: string;
  url: string;
}

export interface CreatePortalSessionParams {
  customerId: string;
  returnUrl: string;
}

export interface CreatePortalSessionResult {
  provider: BillingProviderId;
  url: string;
}

export type BillingWebhookEventKind =
  | 'checkout.completed'
  | 'subscription.updated'
  | 'subscription.deleted'
  | 'payment.failed'
  | 'ignored';

export interface ParsedBillingWebhookEvent {
  provider: BillingProviderId;
  rawEventType: string;
  kind: BillingWebhookEventKind;
  syncPayload?: NormalizedStripeSubscriptionSync;
  /** Preenchido em `payment.failed` quando apenas o customerId está disponível. */
  fallbackCustomerId?: string | null;
}

export interface BillingProvider {
  readonly id: BillingProviderId;
  isConfigured(): boolean;
  isWebhookConfigured(): boolean;
  createCheckoutSession(
    params: CreateCheckoutSessionParams,
  ): Promise<CreateCheckoutSessionResult>;
  createPortalSession(
    params: CreatePortalSessionParams,
  ): Promise<CreatePortalSessionResult>;
  parseWebhookEvent(
    rawBody: string,
    signature: string | null,
  ): Promise<ParsedBillingWebhookEvent>;
}
