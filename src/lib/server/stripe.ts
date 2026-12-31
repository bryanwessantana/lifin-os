import { eq } from 'drizzle-orm';
import Stripe from 'stripe';
import { db } from '@/db';
import { subscriptions } from '@/db/schema';
import { parseCheckoutPlanSlug } from '@/lib/planCheckoutIntent';
import {
  ADD_ONS,
  ALL_FEATURES,
  FEATURE_LABELS,
  PLANS,
  calculateBillingPrice,
  calculateSubscriptionPriceBrl,
  resolveCustomFeaturesWithDependencies,
  type BillingCycle,
  type FeatureId,
  type PlanTier,
} from '@/lib/plans';

export const STRIPE_TRIAL_DAYS = 14;

export type DbSubscriptionStatus =
  | 'trialing'
  | 'active'
  | 'past_due'
  | 'canceled'
  | 'incomplete';

export interface ValidatedCheckoutInput {
  planTier: PlanTier;
  billingCycle: BillingCycle;
  includeAiAddon: boolean;
  customFeatures: FeatureId[];
}

export interface StripeCheckoutMetadata {
  userId: string;
  planTier: PlanTier;
  billingCycle: BillingCycle;
  includeAiAddon: 'true' | 'false';
  customFeatures: string;
}

export interface NormalizedStripeSubscriptionSync {
  userId: string | null;
  providerCustomerId: string | null;
  providerSubscriptionId: string | null;
  planTier?: PlanTier;
  billingCycle?: BillingCycle;
  aiCopilotEnabled?: boolean;
  customFeatures?: FeatureId[];
  status: DbSubscriptionStatus;
  trialEndsAt: Date | null;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  priceBrl: string | null;
}

let cachedStripeClient: { key: string; client: Stripe } | null = null;

/** Verifica se a chave secreta do Stripe está configurada no ambiente do servidor. */
export function isStripeConfigured(
  secretKey: string | undefined = process.env.STRIPE_SECRET_KEY,
): boolean {
  return Boolean(secretKey?.trim());
}

/** Retorna a instância singleton do cliente Stripe (inicialização preguiçosa e segura para build). */
export function getStripeClient(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) return null;
  if (cachedStripeClient && cachedStripeClient.key === key) {
    return cachedStripeClient.client;
  }
  const client = new Stripe(key);
  cachedStripeClient = { key, client };
  return client;
}

export function getStripeWebhookSecret(): string | null {
  return process.env.STRIPE_WEBHOOK_SECRET?.trim() || null;
}

/** Normaliza `planId` vindo do cliente (`complete`/`completo` -> `full`, `rotina` -> `routine`, `financas` -> `finance`). */
export function normalizeCheckoutPlanId(raw: unknown): PlanTier | null {
  if (typeof raw !== 'string') return null;
  return parseCheckoutPlanSlug(raw);
}

/** Valida o corpo de `POST /api/stripe/checkout`. */
export function validateStripeCheckoutInput(
  raw: unknown,
): { ok: true; data: ValidatedCheckoutInput } | { ok: false; message: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, message: 'Corpo da requisição inválido.' };
  }
  const body = raw as Record<string, unknown>;
  const planTier = normalizeCheckoutPlanId(body.planId ?? body.planTier);
  if (!planTier) {
    return {
      ok: false,
      message: 'Plano inválido. Use finance, routine, full/complete ou custom.',
    };
  }

  const rawCycle = typeof body.billingCycle === 'string' ? body.billingCycle.trim().toLowerCase() : 'monthly';
  if (rawCycle !== 'monthly' && rawCycle !== 'annual') {
    return { ok: false, message: 'Ciclo inválido. Use monthly ou annual.' };
  }
  const billingCycle: BillingCycle = rawCycle;

  const includeAiAddon = Boolean(body.includeAiAddon ?? body.aiCopilot);

  let customFeatures: FeatureId[] = [];
  if (planTier === 'custom') {
    const rawList = Array.isArray(body.customFeatures) ? body.customFeatures : [];
    const validOnly = rawList.filter(
      (f): f is FeatureId =>
        typeof f === 'string' &&
        f !== 'aiAssistant' &&
        ALL_FEATURES.includes(f as FeatureId),
    );
    customFeatures = resolveCustomFeaturesWithDependencies(validOnly);
    if (customFeatures.length === 0) {
      return {
        ok: false,
        message: 'Selecione ao menos um módulo para assinar o Plano Personalizado.',
      };
    }
  }

  return {
    ok: true,
    data: {
      planTier,
      billingCycle,
      includeAiAddon,
      customFeatures,
    },
  };
}

/** Resolve um Price ID pré-cadastrado no Stripe via variáveis de ambiente (alinhado ao `.env.example`). */
export function resolveConfiguredPlanPriceId(
  planTier: Exclude<PlanTier, 'custom'>,
  billingCycle: BillingCycle,
  env: Record<string, string | undefined> = process.env,
): string | null {
  const map: Record<Exclude<PlanTier, 'custom'>, Record<BillingCycle, string | undefined>> = {
    finance: {
      monthly: env.STRIPE_PRICE_FINANCE_MONTHLY || env.STRIPE_PRICE_FINANCAS_MONTHLY,
      annual: env.STRIPE_PRICE_FINANCE_ANNUAL || env.STRIPE_PRICE_FINANCAS_ANNUAL,
    },
    routine: {
      monthly: env.STRIPE_PRICE_ROUTINE_MONTHLY || env.STRIPE_PRICE_ROTINA_MONTHLY,
      annual: env.STRIPE_PRICE_ROUTINE_ANNUAL || env.STRIPE_PRICE_ROTINA_ANNUAL,
    },
    full: {
      monthly:
        env.STRIPE_PRICE_FULL_MONTHLY ||
        env.STRIPE_PRICE_COMPLETE_MONTHLY ||
        env.STRIPE_PRICE_COMPLETO_MONTHLY,
      annual:
        env.STRIPE_PRICE_FULL_ANNUAL ||
        env.STRIPE_PRICE_COMPLETE_ANNUAL ||
        env.STRIPE_PRICE_COMPLETO_ANNUAL,
    },
  };
  return map[planTier][billingCycle]?.trim() || null;
}

export function resolveConfiguredAiAddonPriceId(
  billingCycle: BillingCycle,
  env: Record<string, string | undefined> = process.env,
): string | null {
  const value =
    billingCycle === 'annual'
      ? env.STRIPE_PRICE_AI_ADDON_ANNUAL
      : env.STRIPE_PRICE_AI_ADDON_MONTHLY;
  return value?.trim() || null;
}

/**
 * Monta os `line_items` recorrentes para `stripe.checkout.sessions.create`:
 * - Usa `STRIPE_PRICE_*` quando configurado no ambiente.
 * - Faz fallback automático para `price_data` recorrente dinâmico em BRL (e sempre dinâmico para `custom`),
 *   alinhado ao centavo com `src/lib/plans.ts`.
 */
export function buildStripeCheckoutLineItems(
  input: ValidatedCheckoutInput,
  env: Record<string, string | undefined> = process.env,
): Stripe.Checkout.SessionCreateParams.LineItem[] {
  const interval: 'month' | 'year' = input.billingCycle === 'annual' ? 'year' : 'month';
  const items: Stripe.Checkout.SessionCreateParams.LineItem[] = [];

  if (input.planTier !== 'custom') {
    const configuredPriceId = resolveConfiguredPlanPriceId(
      input.planTier,
      input.billingCycle,
      env,
    );
    if (configuredPriceId) {
      items.push({ price: configuredPriceId, quantity: 1 });
    } else {
      const plan = PLANS[input.planTier];
      const billing = calculateBillingPrice(plan.priceMonthlyBrl, input.billingCycle);
      const amountBrl =
        input.billingCycle === 'annual'
          ? billing.annualTotalBrl
          : billing.monthlyEquivalentBrl;
      items.push({
        quantity: 1,
        price_data: {
          currency: 'brl',
          unit_amount: Math.round(amountBrl * 100),
          recurring: { interval },
          product_data: {
            name: `LiFin OS — ${plan.name}`,
            description: plan.description,
          },
        },
      });
    }
  } else {
    const baseMonthly = calculateSubscriptionPriceBrl({
      planTier: 'custom',
      customFeatures: input.customFeatures,
      addOns: { aiCopilot: false },
      billingCycle: input.billingCycle,
      simulated: false,
    });
    const billing = calculateBillingPrice(baseMonthly, input.billingCycle);
    const amountBrl =
      input.billingCycle === 'annual'
        ? billing.annualTotalBrl
        : billing.monthlyEquivalentBrl;
    const moduleList = input.customFeatures.map((f) => FEATURE_LABELS[f]).join(', ');

    items.push({
      quantity: 1,
      price_data: {
        currency: 'brl',
        unit_amount: Math.round(amountBrl * 100),
        recurring: { interval },
        product_data: {
          name: 'LiFin OS — Plano Personalizado',
          description: `Módulos: ${moduleList}`,
        },
      },
    });
  }

  if (input.includeAiAddon) {
    const aiPriceId = resolveConfiguredAiAddonPriceId(input.billingCycle, env);
    if (aiPriceId) {
      items.push({ price: aiPriceId, quantity: 1 });
    } else {
      const ai = ADD_ONS.aiCopilot;
      const billing = calculateBillingPrice(ai.priceMonthlyBrl, input.billingCycle);
      const amountBrl =
        input.billingCycle === 'annual'
          ? billing.annualTotalBrl
          : billing.monthlyEquivalentBrl;
      items.push({
        quantity: 1,
        price_data: {
          currency: 'brl',
          unit_amount: Math.round(amountBrl * 100),
          recurring: { interval },
          product_data: {
            name: `Add-on ${ai.name}`,
            description: ai.description,
          },
        },
      });
    }
  }

  return items;
}

/** Mapeia qualquer status de Subscription do Stripe para o enum `subscription_status` do banco. */
export function mapStripeSubscriptionStatus(rawStatus: string | undefined): DbSubscriptionStatus {
  switch (rawStatus) {
    case 'trialing':
      return 'trialing';
    case 'active':
      return 'active';
    case 'past_due':
    case 'unpaid':
      return 'past_due';
    case 'canceled':
      return 'canceled';
    case 'incomplete':
    case 'incomplete_expired':
    case 'paused':
    default:
      return 'incomplete';
  }
}

function unixSecondsToDate(ts: number | null | undefined): Date | null {
  if (typeof ts !== 'number' || !Number.isFinite(ts) || ts <= 0) return null;
  return new Date(ts * 1000);
}

function parseCustomFeaturesCsv(raw: string | undefined): FeatureId[] | undefined {
  if (typeof raw !== 'string') return undefined;
  const parsed = raw
    .split(',')
    .map((s) => s.trim())
    .filter(
      (f): f is FeatureId =>
        f !== 'aiAssistant' && ALL_FEATURES.includes(f as FeatureId),
    );
  return resolveCustomFeaturesWithDependencies(parsed);
}

/**
 * Extrai os campos normalizados de uma `Stripe.Subscription` (SDK v23+) para persistência no Neon.
 */
export function extractStripeSubscriptionSync(
  sub: {
    id: string;
    customer: string | { id: string } | null;
    status: string;
    trial_end?: number | null;
    cancel_at_period_end?: boolean;
    metadata?: Record<string, string> | null;
    items?: {
      data?: Array<{
        current_period_start?: number;
        current_period_end?: number;
        price?: {
          unit_amount?: number | null;
          recurring?: { interval?: string | null } | null;
        } | null;
      }>;
    };
    current_period_start?: number;
    current_period_end?: number;
  },
  fallbackMetadata?: Record<string, string> | null,
): NormalizedStripeSubscriptionSync {
  const meta = {
    ...(fallbackMetadata ?? {}),
    ...(sub.metadata ?? {}),
  };

  const customerId =
    typeof sub.customer === 'string'
      ? sub.customer
      : sub.customer && typeof sub.customer === 'object'
        ? sub.customer.id
        : null;

  const firstItem = sub.items?.data?.[0];
  const interval = firstItem?.price?.recurring?.interval;
  const inferredCycle: BillingCycle | undefined =
    meta.billingCycle === 'annual' || meta.billingCycle === 'monthly'
      ? meta.billingCycle
      : interval === 'year'
        ? 'annual'
        : interval === 'month'
          ? 'monthly'
          : undefined;

  const planTier = normalizeCheckoutPlanId(meta.planTier ?? meta.planId) ?? undefined;
  const aiCopilotEnabled =
    meta.includeAiAddon === 'true'
      ? true
      : meta.includeAiAddon === 'false'
        ? false
        : undefined;
  const customFeatures = parseCustomFeaturesCsv(meta.customFeatures);

  const periodStartUnix = firstItem?.current_period_start ?? sub.current_period_start;
  const periodEndUnix = firstItem?.current_period_end ?? sub.current_period_end;

  const totalUnitCents = (sub.items?.data ?? []).reduce(
    (sum, item) => sum + (item.price?.unit_amount ?? 0),
    0,
  );
  const priceBrl =
    totalUnitCents > 0
      ? (
          inferredCycle === 'annual'
            ? totalUnitCents / 100 / 12
            : totalUnitCents / 100
        ).toFixed(2)
      : null;

  return {
    userId: meta.userId?.trim() || null,
    providerCustomerId: customerId,
    providerSubscriptionId: sub.id || null,
    planTier,
    billingCycle: inferredCycle,
    aiCopilotEnabled,
    customFeatures,
    status: mapStripeSubscriptionStatus(sub.status),
    trialEndsAt: unixSecondsToDate(sub.trial_end),
    currentPeriodStart: unixSecondsToDate(periodStartUnix),
    currentPeriodEnd: unixSecondsToDate(periodEndUnix),
    cancelAtPeriodEnd: Boolean(sub.cancel_at_period_end),
    priceBrl,
  };
}

/**
 * Sincroniza no Neon o estado vindo do Stripe (via webhook) sem quebrar assinaturas `beta_code`.
 */
export async function syncStripeSubscriptionToDb(
  payload: NormalizedStripeSubscriptionSync,
): Promise<{ updated: boolean; userId: string | null }> {
  const now = new Date();
  let targetUserId = payload.userId;

  // Fallback: encontra o usuário pelo providerSubscriptionId ou providerCustomerId
  if (!targetUserId && payload.providerSubscriptionId) {
    const bySub = await db
      .select({ userId: subscriptions.userId })
      .from(subscriptions)
      .where(eq(subscriptions.providerSubscriptionId, payload.providerSubscriptionId))
      .limit(1);
    targetUserId = bySub[0]?.userId ?? null;
  }

  if (!targetUserId && payload.providerCustomerId) {
    const byCustomer = await db
      .select({ userId: subscriptions.userId })
      .from(subscriptions)
      .where(eq(subscriptions.providerCustomerId, payload.providerCustomerId))
      .limit(1);
    targetUserId = byCustomer[0]?.userId ?? null;
  }

  if (!targetUserId) {
    return { updated: false, userId: null };
  }

  const existingRows = await db
    .select({
      planTier: subscriptions.planTier,
      billingCycle: subscriptions.billingCycle,
      aiCopilotEnabled: subscriptions.aiCopilotEnabled,
      customFeatures: subscriptions.customFeatures,
      priceBrl: subscriptions.priceBrl,
      source: subscriptions.source,
    })
    .from(subscriptions)
    .where(eq(subscriptions.userId, targetUserId))
    .limit(1);

  const existing = existingRows[0];

  // Proteção: nunca rebaixar automaticamente uma conta com acesso Beta ativo por evento antigo de cancelamento
  if (existing?.source === 'beta_code' && payload.status === 'canceled') {
    return { updated: false, userId: targetUserId };
  }

  const nextPlanTier: PlanTier = payload.planTier ?? existing?.planTier ?? 'full';
  const nextCycle: BillingCycle = payload.billingCycle ?? existing?.billingCycle ?? 'monthly';
  const nextAi = payload.aiCopilotEnabled ?? existing?.aiCopilotEnabled ?? false;
  const existingCustomFeatures: FeatureId[] = (existing?.customFeatures ?? []).filter(
    (f): f is FeatureId => f !== 'aiAssistant' && ALL_FEATURES.includes(f as FeatureId),
  );
  const nextCustom: FeatureId[] =
    nextPlanTier === 'custom'
      ? (payload.customFeatures ?? existingCustomFeatures)
      : [];
  const nextPrice =
    payload.priceBrl ??
    existing?.priceBrl ??
    calculateSubscriptionPriceBrl({
      planTier: nextPlanTier,
      billingCycle: nextCycle,
      customFeatures: nextCustom,
      addOns: { aiCopilot: nextAi },
      simulated: false,
    }).toFixed(2);

  await db
    .insert(subscriptions)
    .values({
      userId: targetUserId,
      planTier: nextPlanTier,
      billingCycle: nextCycle,
      status: payload.status,
      aiCopilotEnabled: nextAi,
      customFeatures: nextCustom,
      priceBrl: nextPrice,
      source: 'stripe',
      redeemedCode: null,
      providerCustomerId: payload.providerCustomerId,
      providerSubscriptionId: payload.providerSubscriptionId,
      trialEndsAt: payload.trialEndsAt,
      currentPeriodStart: payload.currentPeriodStart,
      currentPeriodEnd: payload.currentPeriodEnd,
      cancelAtPeriodEnd: payload.cancelAtPeriodEnd,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: subscriptions.userId,
      set: {
        planTier: nextPlanTier,
        billingCycle: nextCycle,
        status: payload.status,
        aiCopilotEnabled: nextAi,
        customFeatures: nextCustom,
        priceBrl: nextPrice,
        source: 'stripe',
        ...(payload.providerCustomerId
          ? { providerCustomerId: payload.providerCustomerId }
          : {}),
        ...(payload.providerSubscriptionId
          ? { providerSubscriptionId: payload.providerSubscriptionId }
          : {}),
        trialEndsAt: payload.trialEndsAt,
        currentPeriodStart: payload.currentPeriodStart,
        currentPeriodEnd: payload.currentPeriodEnd,
        cancelAtPeriodEnd: payload.cancelAtPeriodEnd,
        updatedAt: now,
      },
    });

  return { updated: true, userId: targetUserId };
}
