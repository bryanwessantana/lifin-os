import { stripeBillingAdapter } from './stripeAdapter';
import type { BillingProvider, BillingProviderId } from './types';

export * from './types';
export { StripeBillingAdapter, stripeBillingAdapter } from './stripeAdapter';

const ADAPTERS: Record<BillingProviderId, BillingProvider> = {
  stripe: stripeBillingAdapter,
};

export function resolveBillingProviderId(
  env: Record<string, string | undefined> = process.env,
): BillingProviderId {
  const raw = env.BILLING_PROVIDER?.trim().toLowerCase();
  if (raw === 'stripe') return 'stripe';
  return 'stripe';
}

export function getBillingProvider(
  overrideId?: BillingProviderId,
  env: Record<string, string | undefined> = process.env,
): BillingProvider {
  const id = overrideId ?? resolveBillingProviderId(env);
  return ADAPTERS[id] ?? stripeBillingAdapter;
}
