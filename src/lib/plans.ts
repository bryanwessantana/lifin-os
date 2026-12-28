/**
 * Planos modulares e regras de acesso (entitlements).
 *
 * Nesta fase o plano fica só na sessão local (localStorage) e pode ser trocado
 * livremente em /configuracoes/plano para testes — não há cobrança. Toda a UI
 * (navegação, widgets, busca, captura rápida, rotas e assistente) consulta
 * `getEntitlements()` em vez de checar o plano diretamente.
 */

export type PlanTier = 'finance' | 'routine' | 'full' | 'custom';
export type PlanAddOnId = 'aiCopilot';
export type BillingCycle = 'monthly' | 'annual';

/** Capacidades que a UI consulta. */
export type FeatureId =
  | 'finance' // lançamentos, contas, meios de pagamento, widgets financeiros
  | 'goals' // metas financeiras e aportes
  | 'monthPlanning' // planejar meses futuros / templates de mês
  | 'routine' // grade semanal, tarefas e hábitos
  | 'performance' // metas de performance, aderência e roadmap
  | 'aiAssistant'; // assistente / planejador IA

export interface PlanSubscription {
  planTier: PlanTier;
  addOns: Record<PlanAddOnId, boolean>;
  /** Módulos selecionados quando `planTier === 'custom'`. */
  customFeatures?: FeatureId[];
  billingCycle?: BillingCycle;
  status?: string;
  source?: string;
  redeemedCode?: string;
  trialEndsAt?: string;
  currentPeriodEnd?: string;
  cancelAtPeriodEnd?: boolean;
  hasStripeCustomer?: boolean;
  hasStripeSubscription?: boolean;
  updatedAt?: string;
  /** true enquanto o plano é só de teste (sem cobrança/backend). */
  simulated: boolean;
}

export interface PlanDefinition {
  id: PlanTier;
  name: string;
  shortName: string;
  description: string;
  priceMonthlyBrl: number;
  features: FeatureId[];
}

export interface AddOnDefinition {
  id: PlanAddOnId;
  name: string;
  description: string;
  priceMonthlyBrl: number;
  features: FeatureId[];
  /** Planos em que o add-on pode ser ativado. */
  availableOn: PlanTier[];
}

const FINANCE_FEATURES: FeatureId[] = ['finance', 'goals', 'monthPlanning'];
const ROUTINE_FEATURES: FeatureId[] = ['routine', 'performance'];

export const PLAN_ORDER: Exclude<PlanTier, 'custom'>[] = ['routine', 'finance', 'full'];

export const FEATURE_PRICES_BRL: Record<FeatureId, number> = {
  finance: 14.9,
  goals: 5.9,
  monthPlanning: 5.9,
  routine: 12.9,
  performance: 7.9,
  aiAssistant: 14.9,
};

export const FEATURE_DEPENDENCIES: Partial<Record<FeatureId, FeatureId[]>> = {
  goals: ['finance'],
  monthPlanning: ['finance'],
  performance: ['routine'],
};

export const PLANS: Record<PlanTier, PlanDefinition> = {
  finance: {
    id: 'finance',
    name: 'Apenas Finanças',
    shortName: 'Finanças',
    description: 'Entradas, saídas, contas fixas, metas financeiras e planejamento de meses.',
    priceMonthlyBrl: 24.9,
    features: FINANCE_FEATURES,
  },
  routine: {
    id: 'routine',
    name: 'Rotina & Performance',
    shortName: 'Rotina',
    description: 'Grade semanal, tarefas, hábitos, metas de performance e aderência.',
    priceMonthlyBrl: 19.9,
    features: ROUTINE_FEATURES,
  },
  full: {
    id: 'full',
    name: 'Completo',
    shortName: 'Completo',
    description: 'Finanças + Rotina & Performance, com a visão geral integrada.',
    priceMonthlyBrl: 29.9,
    features: [...FINANCE_FEATURES, ...ROUTINE_FEATURES],
  },
  custom: {
    id: 'custom',
    name: 'Personalizado',
    shortName: 'Personalizado',
    description: 'Monte seu plano escolhendo apenas os módulos que você usa.',
    priceMonthlyBrl: 0,
    features: [],
  },
};

export const ADD_ONS: Record<PlanAddOnId, AddOnDefinition> = {
  aiCopilot: {
    id: 'aiCopilot',
    name: 'IA & Automações',
    description: 'Assistente que sugere lançamentos, planejamentos, tarefas e ajustes — sempre com prévia, confirmação e desfazer.',
    priceMonthlyBrl: 14.9,
    features: ['aiAssistant'],
    availableOn: ['finance', 'routine', 'full', 'custom'],
  },
};

export const FEATURE_LABELS: Record<FeatureId, string> = {
  finance: 'Finanças',
  goals: 'Metas financeiras',
  monthPlanning: 'Planejamento de meses',
  routine: 'Rotina semanal',
  performance: 'Performance',
  aiAssistant: 'Assistente IA',
};

export const ALL_FEATURES: FeatureId[] = Object.keys(FEATURE_LABELS) as FeatureId[];

/** Padrão do modo demo: tudo liberado para explorar o app. */
export const DEFAULT_PLAN_SUBSCRIPTION: PlanSubscription = {
  planTier: 'full',
  addOns: { aiCopilot: true },
  simulated: true,
};

export interface Entitlements {
  planTier: PlanTier;
  plan: PlanDefinition;
  addOns: Record<PlanAddOnId, boolean>;
  features: Record<FeatureId, boolean>;
  can: (feature: FeatureId) => boolean;
}

export function resolveCustomFeaturesWithDependencies(
  features: FeatureId[],
): FeatureId[] {
  const set = new Set<FeatureId>(features);
  for (const f of [...set]) {
    const deps = FEATURE_DEPENDENCIES[f] ?? [];
    for (const d of deps) set.add(d);
  }
  return ALL_FEATURES.filter((f) => f !== 'aiAssistant' && set.has(f));
}

export function toggleCustomFeatureWithDependencies(
  currentFeatures: FeatureId[],
  target: FeatureId,
  enabled: boolean,
): {
  features: FeatureId[];
  autoAdded: FeatureId[];
  autoRemoved: FeatureId[];
  message: string | null;
} {
  const currentSet = new Set<FeatureId>(
    resolveCustomFeaturesWithDependencies(currentFeatures),
  );
  const autoAdded: FeatureId[] = [];
  const autoRemoved: FeatureId[] = [];

  if (enabled) {
    currentSet.add(target);
    const deps = FEATURE_DEPENDENCIES[target] ?? [];
    for (const dep of deps) {
      if (!currentSet.has(dep)) {
        currentSet.add(dep);
        autoAdded.push(dep);
      }
    }
    const message =
      autoAdded.length > 0
        ? `${FEATURE_LABELS[target]} requer ${autoAdded.map((d) => FEATURE_LABELS[d]).join(', ')} — ativado automaticamente.`
        : null;
    return {
      features: ALL_FEATURES.filter((f) => f !== 'aiAssistant' && currentSet.has(f)),
      autoAdded,
      autoRemoved,
      message,
    };
  }

  currentSet.delete(target);
  for (const candidate of ALL_FEATURES) {
    const deps = FEATURE_DEPENDENCIES[candidate] ?? [];
    if (deps.includes(target) && currentSet.has(candidate)) {
      currentSet.delete(candidate);
      autoRemoved.push(candidate);
    }
  }
  const message =
    autoRemoved.length > 0
      ? `Ao desativar ${FEATURE_LABELS[target]}, os dependentes (${autoRemoved.map((d) => FEATURE_LABELS[d]).join(', ')}) também foram desmarcados.`
      : null;

  return {
    features: ALL_FEATURES.filter((f) => f !== 'aiAssistant' && currentSet.has(f)),
    autoAdded,
    autoRemoved,
    message,
  };
}

export function calculateSubscriptionPriceBrl(
  subscription: PlanSubscription,
): number {
  let base = 0;
  if (subscription.planTier === 'custom') {
    const resolved = resolveCustomFeaturesWithDependencies(
      subscription.customFeatures ?? [],
    );
    base = resolved.reduce((sum, f) => sum + FEATURE_PRICES_BRL[f], 0);
  } else {
    base = (PLANS[subscription.planTier] ?? PLANS.full).priceMonthlyBrl;
  }

  const addOnTotal = Object.values(ADD_ONS).reduce(
    (sum, addOn) =>
      subscription.addOns[addOn.id] ? sum + addOn.priceMonthlyBrl : sum,
    0,
  );
  return Math.round((base + addOnTotal) * 100) / 100;
}

export function calculateBillingPrice(
  monthlyPriceBrl: number,
  cycle: BillingCycle,
): { monthlyEquivalentBrl: number; annualTotalBrl: number; discountPercent: number } {
  if (cycle === 'annual') {
    const monthlyEquivalentBrl = Math.round(monthlyPriceBrl * 0.8 * 100) / 100;
    const annualTotalBrl = Math.round(monthlyEquivalentBrl * 12 * 100) / 100;
    return { monthlyEquivalentBrl, annualTotalBrl, discountPercent: 20 };
  }
  return {
    monthlyEquivalentBrl: monthlyPriceBrl,
    annualTotalBrl: Math.round(monthlyPriceBrl * 12 * 100) / 100,
    discountPercent: 0,
  };
}

export interface CheaperPlanRecommendation {
  recommendedTier: Exclude<PlanTier, 'custom'>;
  planName: string;
  currentMonthlyEquivalentBrl: number;
  recommendedMonthlyEquivalentBrl: number;
  savingsPerMonthBrl: number;
  savingsPerYearBrl: number;
  extraFeaturesIncluded: FeatureId[];
}

/**
 * Compara a seleção atual do Plano Personalizado contra todos os planos prontos
 * que cobrem integralmente os módulos marcados. Retorna o plano pronto mais barato
 * somente quando ele é estritamente mais econômico do que a seleção personalizada.
 */
export function getCheaperPlanRecommendation(
  subscription: PlanSubscription,
): CheaperPlanRecommendation | null {
  if (subscription.planTier !== 'custom') return null;
  const selectedModules = resolveCustomFeaturesWithDependencies(
    subscription.customFeatures ?? [],
  );
  if (selectedModules.length === 0) return null;

  const customBaseMonthly = selectedModules.reduce(
    (sum, f) => sum + FEATURE_PRICES_BRL[f],
    0,
  );

  const cheaperCandidates = PLAN_ORDER.map((id) => ({
    tier: id,
    plan: PLANS[id],
  }))
    .filter(
      ({ plan }) =>
        selectedModules.every((f) => plan.features.includes(f)) &&
        plan.priceMonthlyBrl < customBaseMonthly - 0.001,
    )
    .sort((a, b) => a.plan.priceMonthlyBrl - b.plan.priceMonthlyBrl);

  const best = cheaperCandidates[0];
  if (!best) return null;

  const cycle: BillingCycle = subscription.billingCycle ?? 'monthly';
  const currentTotalMonthly = calculateSubscriptionPriceBrl(subscription);
  const recommendedTotalMonthly = calculateSubscriptionPriceBrl({
    ...subscription,
    planTier: best.tier,
  });

  const currentBilling = calculateBillingPrice(currentTotalMonthly, cycle);
  const recommendedBilling = calculateBillingPrice(recommendedTotalMonthly, cycle);

  const savingsPerMonthBrl =
    Math.round(
      (currentBilling.monthlyEquivalentBrl - recommendedBilling.monthlyEquivalentBrl) * 100,
    ) / 100;
  const savingsPerYearBrl =
    Math.round((currentBilling.annualTotalBrl - recommendedBilling.annualTotalBrl) * 100) / 100;

  if (savingsPerMonthBrl <= 0) return null;

  const extraFeaturesIncluded = best.plan.features.filter(
    (f) => !selectedModules.includes(f),
  );

  return {
    recommendedTier: best.tier,
    planName: best.plan.name,
    currentMonthlyEquivalentBrl: currentBilling.monthlyEquivalentBrl,
    recommendedMonthlyEquivalentBrl: recommendedBilling.monthlyEquivalentBrl,
    savingsPerMonthBrl,
    savingsPerYearBrl,
    extraFeaturesIncluded,
  };
}

export function getEntitlements(subscription: PlanSubscription): Entitlements {
  const plan = PLANS[subscription.planTier] ?? PLANS.full;
  const baseFeatures =
    plan.id === 'custom'
      ? resolveCustomFeaturesWithDependencies(subscription.customFeatures ?? [])
      : plan.features;
  const enabled = new Set<FeatureId>(baseFeatures);
  for (const addOn of Object.values(ADD_ONS)) {
    if (subscription.addOns[addOn.id] && addOn.availableOn.includes(plan.id)) {
      addOn.features.forEach((f) => enabled.add(f));
    }
  }
  const features = Object.fromEntries(ALL_FEATURES.map((f) => [f, enabled.has(f)])) as Record<FeatureId, boolean>;
  return {
    planTier: plan.id,
    plan,
    addOns: { ...subscription.addOns },
    features,
    can: (feature) => features[feature],
  };
}

/* ----------------------------- Mapas de acesso ----------------------------- */

/** Rotas que exigem uma feature (prefixo). Rotas fora do mapa são livres. */
export const ROUTE_FEATURES: Array<{ prefix: string; feature: FeatureId }> = [
  { prefix: '/finances', feature: 'finance' },
  { prefix: '/routine', feature: 'routine' },
  { prefix: '/goals', feature: 'performance' },
  { prefix: '/performance', feature: 'performance' },
];

export function getRouteFeature(pathname: string): FeatureId | null {
  const match = ROUTE_FEATURES.find(
    (r) => pathname === r.prefix || pathname.startsWith(`${r.prefix}/`),
  );
  return match?.feature ?? null;
}

export function canAccessRoute(entitlements: Entitlements, pathname: string): boolean {
  const feature = getRouteFeature(pathname);
  return feature === null || entitlements.can(feature);
}

/** Feature exigida por cada tipo de resultado da busca global. */
export const SEARCH_KIND_FEATURES: Record<string, FeatureId | undefined> = {
  income: 'finance',
  expense: 'finance',
  month: 'finance',
  goal: 'goals',
  'performance-goal': 'performance',
  task: 'routine',
  habit: 'routine',
};

/* ------------------------------ Troca de plano ----------------------------- */

/**
 * Menor mudança de plano que libera a feature, preservando o que já existe
 * (ex.: Finanças + rotina → Completo; IA → liga o add-on).
 */
export function getUpgradeFor(
  subscription: PlanSubscription,
  feature: FeatureId,
): PlanSubscription | null {
  if (getEntitlements(subscription).can(feature)) return null;

  const addOn = Object.values(ADD_ONS).find((a) => a.features.includes(feature));
  if (addOn) {
    const planTier = addOn.availableOn.includes(subscription.planTier)
      ? subscription.planTier
      : 'full';
    return { ...subscription, planTier, addOns: { ...subscription.addOns, [addOn.id]: true } };
  }

  const current = PLANS[subscription.planTier];
  const candidate = PLAN_ORDER.map((id) => PLANS[id]).find(
    (p) => p.features.includes(feature) && current.features.every((f) => p.features.includes(f)),
  );
  return candidate ? { ...subscription, planTier: candidate.id } : null;
}

export function describeSubscription(subscription: PlanSubscription): string {
  const plan = PLANS[subscription.planTier] ?? PLANS.full;
  const extras = Object.values(ADD_ONS)
    .filter((a) => subscription.addOns[a.id])
    .map((a) => a.name);
  return extras.length > 0 ? `${plan.name} + ${extras.join(' + ')}` : plan.name;
}

/** Features que deixariam de existir ao trocar de `from` para `to`. */
export function getLostFeatures(from: PlanSubscription, to: PlanSubscription): FeatureId[] {
  const a = getEntitlements(from);
  const b = getEntitlements(to);
  return ALL_FEATURES.filter((f) => a.can(f) && !b.can(f));
}

/** Normaliza o valor salvo no localStorage. */
export function sanitizePlanSubscription(raw: unknown): PlanSubscription {
  if (!raw || typeof raw !== 'object') return DEFAULT_PLAN_SUBSCRIPTION;
  const r = raw as Partial<PlanSubscription>;
  const validTiers: PlanTier[] = ['finance', 'routine', 'full', 'custom'];
  const planTier = validTiers.includes(r.planTier as PlanTier)
    ? (r.planTier as PlanTier)
    : DEFAULT_PLAN_SUBSCRIPTION.planTier;
  const addOns = r.addOns && typeof r.addOns === 'object' ? r.addOns : {};
  const customFeatures = Array.isArray(r.customFeatures)
    ? resolveCustomFeaturesWithDependencies(
        r.customFeatures.filter((f): f is FeatureId =>
          ALL_FEATURES.includes(f as FeatureId),
        ),
      )
    : undefined;
  const billingCycle: BillingCycle =
    r.billingCycle === 'annual' ? 'annual' : 'monthly';
  return {
    planTier,
    addOns: { aiCopilot: (addOns as Record<string, unknown>).aiCopilot === true },
    ...(customFeatures ? { customFeatures } : {}),
    billingCycle,
    ...(typeof r.status === 'string' ? { status: r.status } : {}),
    ...(typeof r.source === 'string' ? { source: r.source } : {}),
    ...(typeof r.redeemedCode === 'string' ? { redeemedCode: r.redeemedCode } : {}),
    ...(typeof r.trialEndsAt === 'string' ? { trialEndsAt: r.trialEndsAt } : {}),
    ...(typeof r.currentPeriodEnd === 'string' ? { currentPeriodEnd: r.currentPeriodEnd } : {}),
    ...(typeof r.cancelAtPeriodEnd === 'boolean'
      ? { cancelAtPeriodEnd: r.cancelAtPeriodEnd }
      : {}),
    ...(typeof r.hasStripeCustomer === 'boolean'
      ? { hasStripeCustomer: r.hasStripeCustomer }
      : {}),
    ...(typeof r.hasStripeSubscription === 'boolean'
      ? { hasStripeSubscription: r.hasStripeSubscription }
      : {}),
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : undefined,
    simulated: true,
  };
}
