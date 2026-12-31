import {
  ALL_FEATURES,
  resolveCustomFeaturesWithDependencies,
  type BillingCycle,
  type FeatureId,
  type PlanTier,
} from '@/lib/plans';

export type CheckoutPlanSlug = 'rotina' | 'financas' | 'completo' | 'personalizado';

export interface PlanCheckoutIntent {
  planTier: PlanTier;
  billingCycle: BillingCycle;
  includeAiAddon?: boolean;
  customFeatures?: FeatureId[];
}

const TIER_TO_SLUG: Record<PlanTier, CheckoutPlanSlug> = {
  routine: 'rotina',
  finance: 'financas',
  full: 'completo',
  custom: 'personalizado',
};

/** Converte `PlanTier` interno no slug amigável usado nas URLs de conversão. */
export function toCheckoutPlanSlug(tier: PlanTier): CheckoutPlanSlug {
  return TIER_TO_SLUG[tier];
}

/** Normaliza slugs em PT-BR ou EN (`rotina`, `financas`, `completo`, `routine`, `finance`, `full`, `complete`, `custom`, `personalizado`). */
export function parseCheckoutPlanSlug(raw: string | null | undefined): PlanTier | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (cleaned === 'rotina' || cleaned === 'routine') return 'routine';
  if (cleaned === 'financas' || cleaned === 'finance') return 'finance';
  if (cleaned === 'completo' || cleaned === 'complete' || cleaned === 'full') return 'full';
  if (cleaned === 'personalizado' || cleaned === 'custom') return 'custom';
  return null;
}

/** Normaliza o ciclo de cobrança vindo da URL (`monthly` | `annual`). */
export function parseCheckoutBillingCycle(raw: string | null | undefined): BillingCycle {
  if (!raw || typeof raw !== 'string') return 'monthly';
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'annual' || cleaned === 'anual' || cleaned === 'yearly') {
    return 'annual';
  }
  return 'monthly';
}

function parseCustomFeaturesParam(raw: string | null | undefined): FeatureId[] | undefined {
  if (!raw) return undefined;
  const items = raw
    .split(',')
    .map((s) => s.trim())
    .filter(
      (f): f is FeatureId =>
        f !== 'aiAssistant' && ALL_FEATURES.includes(f as FeatureId),
    );
  if (items.length === 0) return undefined;
  return resolveCustomFeaturesWithDependencies(items);
}

/** Lê uma intenção de assinatura a partir de `URLSearchParams` (ex.: `?plan=completo&billing=annual`). */
export function parsePlanCheckoutIntentFromParams(
  params: Pick<URLSearchParams, 'get'>,
): PlanCheckoutIntent | null {
  const planTier = parseCheckoutPlanSlug(params.get('plan'));
  if (!planTier) return null;

  const billingCycle = parseCheckoutBillingCycle(params.get('billing'));
  const aiRaw = params.get('ai');
  const includeAiAddon = aiRaw === '1' || aiRaw === 'true';
  const customFeatures =
    planTier === 'custom' ? parseCustomFeaturesParam(params.get('features')) : undefined;

  return {
    planTier,
    billingCycle,
    ...(includeAiAddon ? { includeAiAddon: true } : {}),
    ...(customFeatures && customFeatures.length > 0 ? { customFeatures } : {}),
  };
}

/** Extrai intenção de checkout de um `next` interno (ex.: `/settings/plan?plan=rotina&billing=monthly&checkout=1`). */
export function parsePlanCheckoutIntentFromPath(path: string | null | undefined): PlanCheckoutIntent | null {
  if (!path || !path.startsWith('/')) return null;
  try {
    const parsed = new URL(path, 'http://localhost');
    if (parsed.pathname !== '/settings/plan') return null;
    return parsePlanCheckoutIntentFromParams(parsed.searchParams);
  } catch {
    return null;
  }
}

function appendIntentParams(params: URLSearchParams, intent: PlanCheckoutIntent): void {
  params.set('plan', toCheckoutPlanSlug(intent.planTier));
  params.set('billing', intent.billingCycle);
  if (intent.includeAiAddon) {
    params.set('ai', '1');
  }
  if (
    intent.planTier === 'custom' &&
    intent.customFeatures &&
    intent.customFeatures.length > 0
  ) {
    params.set('features', intent.customFeatures.join(','));
  }
}

/** Monta a URL `/login?plan=<slug>&billing=<ciclo>` preservando a escolha da landing ou `/planos`. */
export function buildLoginUrlWithPlanIntent(intent: PlanCheckoutIntent): string {
  const params = new URLSearchParams();
  appendIntentParams(params, intent);
  return `/login?${params.toString()}`;
}

/** Monta a URL de destino autenticado `/settings/plan?plan=<slug>&billing=<ciclo>&checkout=1`. */
export function buildSettingsPlanCheckoutPath(intent: PlanCheckoutIntent): string {
  const params = new URLSearchParams();
  appendIntentParams(params, intent);
  params.set('checkout', '1');
  return `/settings/plan?${params.toString()}`;
}

/**
 * Indica se o usuário já possui uma assinatura efetivamente ativa (Stripe pago/trial real ou código Beta),
 * diferenciando do registro padrão inicial (`source = 'trial'`, `providerSubscriptionId = null`).
 */
export function hasActiveSubscriptionRecord(
  sub:
    | {
        status?: string | null;
        source?: string | null;
        providerSubscriptionId?: string | null;
      }
    | null
    | undefined,
): boolean {
  if (!sub) return false;
  if (sub.status === 'active') return true;
  if (
    sub.source === 'stripe' &&
    Boolean(sub.providerSubscriptionId?.trim()) &&
    sub.status === 'trialing'
  ) {
    return true;
  }
  return false;
}
