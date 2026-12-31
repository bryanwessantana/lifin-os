'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowDown,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  CircleAlert,
  FlaskConical,
  Info,
  Loader2,
  PiggyBank,
  ShieldCheck,
  Sliders,
  Sparkles,
  UserRound,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BusinessPlanShowcase } from '@/components/marketing/BusinessPlanShowcase';
import {
  EASE_EXPO,
  LandingMotionProvider,
} from '@/components/marketing/MotionPrimitives';
import {
  PERSONAL_PLAN_HIGHLIGHTS,
  PlanComparisonTable,
} from '@/components/plans/PlanComparisonTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Switch } from '@/components/ui/Switch';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import { isLocalDemoAllowed } from '@/lib/demoMode';
import { formatBRL } from '@/lib/format';
import { buildLoginUrlWithPlanIntent } from '@/lib/planCheckoutIntent';
import {
  ADD_ONS,
  ALL_FEATURES,
  FEATURE_DEPENDENCIES,
  FEATURE_LABELS,
  FEATURE_PRICES_BRL,
  PLAN_ORDER,
  PLANS,
  calculateBillingPrice,
  calculateSubscriptionPriceBrl,
  describeSubscription,
  getCheaperPlanRecommendation,
  getEntitlements,
  getLostFeatures,
  toggleCustomFeatureWithDependencies,
  type BillingCycle,
  type FeatureId,
  type PlanSubscription,
} from '@/lib/plans';

export function PlansShowcase() {
  const router = useRouter();
  const prefersReduced = useReducedMotion();
  const allowLocalDemo = isLocalDemoAllowed();
  const { isCloudSession, planSubscription, updatePlanSubscription } = useLifeOs();

  const [audience, setAudience] = useState<'personal' | 'business'>('personal');
  const [draft, setDraft] = useState<PlanSubscription>(() => ({
    ...planSubscription,
    billingCycle: planSubscription.billingCycle ?? 'monthly',
  }));
  const [dependencyNotice, setDependencyNotice] = useState<string | null>(null);
  const [activatedNotice, setActivatedNotice] = useState<string | null>(null);
  const [checkoutNotice, setCheckoutNotice] = useState<{
    tone: 'info' | 'error';
    message: string;
  } | null>(null);
  const [isStartingCheckout, setIsStartingCheckout] = useState(false);
  const [confirmDowngrade, setConfirmDowngrade] = useState<PlanSubscription | null>(null);

  const cycle: BillingCycle = draft.billingCycle ?? 'monthly';
  const customModules = ALL_FEATURES.filter((f) => f !== 'aiAssistant');
  const activeCustomFeatures =
    draft.planTier === 'custom'
      ? (draft.customFeatures ?? [])
      : PLANS[draft.planTier].features;

  const monthlyTotal = calculateSubscriptionPriceBrl(draft);
  const billing = calculateBillingPrice(monthlyTotal, cycle);
  const draftEntitlements = getEntitlements(draft);
  const enabledFeatures = ALL_FEATURES.filter((f) => draftEntitlements.can(f));
  const cheaperRecommendation = getCheaperPlanRecommendation(draft);

  const handleSelectTier = (tier: PlanSubscription['planTier']) => {
    setActivatedNotice(null);
    setConfirmDowngrade(null);
    if (tier !== 'custom') setDependencyNotice(null);
    setDraft((prev) => ({
      ...prev,
      planTier: tier,
      ...(tier === 'custom' && !prev.customFeatures
        ? { customFeatures: activeCustomFeatures }
        : {}),
    }));
  };

  const handleToggleCustomModule = (feature: FeatureId, checked: boolean) => {
    setActivatedNotice(null);
    setConfirmDowngrade(null);
    const res = toggleCustomFeatureWithDependencies(
      activeCustomFeatures,
      feature,
      checked,
    );
    setDependencyNotice(res.message);
    setDraft((prev) => ({
      ...prev,
      planTier: 'custom',
      customFeatures: res.features,
    }));
  };

  const handleActivate = async (force = false, overrideSub?: PlanSubscription) => {
    const targetSub = overrideSub ?? draft;
    const targetCycle: BillingCycle = targetSub.billingCycle ?? 'monthly';
    const targetCustomFeatures =
      targetSub.planTier === 'custom'
        ? (targetSub.customFeatures ?? activeCustomFeatures)
        : PLANS[targetSub.planTier].features;
    setCheckoutNotice(null);

    if (!allowLocalDemo) {
      const loginIntentUrl = buildLoginUrlWithPlanIntent({
        planTier: targetSub.planTier,
        billingCycle: targetCycle,
        includeAiAddon: targetSub.addOns.aiCopilot,
        ...(targetSub.planTier === 'custom'
          ? { customFeatures: targetCustomFeatures }
          : {}),
      });

      if (!isCloudSession) {
        router.push(loginIntentUrl);
        return;
      }

      setIsStartingCheckout(true);
      try {
        const res = await fetch('/api/stripe/checkout', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            planId: targetSub.planTier,
            billingCycle: targetCycle,
            includeAiAddon: targetSub.addOns.aiCopilot,
            ...(targetSub.planTier === 'custom'
              ? { customFeatures: targetCustomFeatures }
              : {}),
          }),
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          url?: string;
          error?: string;
          message?: string;
        } | null;

        if (res.status === 401) {
          router.push(loginIntentUrl);
          return;
        }

        if (!res.ok || !data?.url) {
          setCheckoutNotice({
            tone: data?.error === 'stripe_not_configured' ? 'info' : 'error',
            message:
              data?.message ??
              'Não foi possível iniciar o checkout agora. Tente novamente em instantes.',
          });
          return;
        }

        window.location.assign(data.url);
      } catch {
        setCheckoutNotice({
          tone: 'error',
          message: 'Erro de conexão ao iniciar o checkout. Tente novamente.',
        });
      } finally {
        setIsStartingCheckout(false);
      }
      return;
    }

    const lost = getLostFeatures(planSubscription, targetSub);
    if (!force && lost.length > 0) {
      setConfirmDowngrade(targetSub);
      return;
    }
    setConfirmDowngrade(null);
    updatePlanSubscription(targetSub);
    setActivatedNotice(
      `Plano "${describeSubscription(targetSub)}" (${targetCycle === 'annual' ? 'Anual' : 'Mensal'}) ativado localmente neste navegador.`,
    );
  };

  const ai = ADD_ONS.aiCopilot;

  return (
    <LandingMotionProvider>
      <div className="min-w-0 space-y-10 pb-8">
        {/* Cabeçalho alinhado à linguagem visual da Landing Page */}
        <div className="flex flex-col items-center justify-between gap-6 text-center md:flex-row md:items-end md:text-left">
          <div className="max-w-xl space-y-3">
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-cyan-600 dark:text-cyan-400">
              Planos &amp; Preços
            </p>
            <h1 className="text-[1.85rem] leading-[1.12] font-bold tracking-[-0.03em] text-[var(--text-primary)] sm:text-4xl">
              Escolha o plano ideal para sua rotina ou empresa.
            </h1>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
              {audience === 'business'
                ? 'Workspaces isolados por CNPJ, múltiplos assentos com permissões, centros de custo e IA para prestação de contas.'
                : allowLocalDemo
                  ? 'Comece com planos prontos ou personalize os módulos pagando apenas pelo que usar. Ativação local imediata neste ambiente.'
                  : 'Comece com planos prontos ou personalize cada módulo. 14 dias grátis — cobrança apenas no 15º dia se não cancelar antes.'}
            </p>
          </div>

          {/* Alternadores alinhados: Pessoal (CPF) | Business (CNPJ) + Mensal | Anual -20% */}
          <div className="flex flex-col items-center gap-2.5 sm:flex-row md:items-end">
            <div
              role="group"
              aria-label="Tipo de conta"
              className="inline-flex max-w-full shrink-0 items-center gap-1 rounded-xl border border-slate-200/80 bg-[var(--bg-surface)] p-1 shadow-2xs dark:border-[var(--border-subtle)]"
            >
              {(
                [
                  { id: 'personal', label: 'Pessoal (CPF)', icon: UserRound },
                  { id: 'business', label: 'Business (CNPJ)', icon: Building2 },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = audience === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setAudience(opt.id)}
                    className={cn(
                      'relative flex min-h-[36px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                      active
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]',
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="planos-audience-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute inset-0 rounded-lg bg-[var(--bg-subtle)]"
                      />
                    )}
                    <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <div
              role="group"
              aria-label="Periodicidade de cobrança"
              className="inline-flex max-w-full shrink-0 items-center gap-1 rounded-xl border border-slate-200/80 bg-[var(--bg-surface)] p-1 shadow-2xs dark:border-[var(--border-subtle)]"
            >
              {(
                [
                  { id: 'monthly', label: 'Mensal', badge: null },
                  { id: 'annual', label: 'Anual', badge: '-20%' },
                ] as const
              ).map((opt) => {
                const active = cycle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDraft((prev) => ({ ...prev, billingCycle: opt.id }))}
                    className={cn(
                      'relative flex min-h-[36px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors',
                      active
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]',
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="planos-cycle-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute inset-0 rounded-lg bg-[var(--bg-subtle)]"
                      />
                    )}
                    <span className="relative z-10">{opt.label}</span>
                    {opt.badge && (
                      <span className="relative z-10 rounded-full bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        {opt.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {audience === 'business' ? (
          <BusinessPlanShowcase cycle={cycle} />
        ) : (
          <>
            {/* Cards de Planos Pessoais */}
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
              {PLAN_ORDER.map((id) => {
                const plan = PLANS[id];
                const selected = draft.planTier === id;
                const isPopular = id === 'full';
                const price = calculateBillingPrice(plan.priceMonthlyBrl, cycle);
                const annualSavings =
                  Math.round((plan.priceMonthlyBrl * 12 - price.annualTotalBrl) * 100) / 100;
                return (
                  <div
                    key={id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleSelectTier(id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectTier(id);
                      }
                    }}
                    className={cn(
                      'relative flex min-w-0 cursor-pointer flex-col rounded-3xl border p-5 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] sm:p-6',
                      selected
                        ? 'border-cyan-500/75 bg-[var(--bg-surface)] ring-1 ring-cyan-500/35 shadow-[var(--shadow-elevated)]'
                        : isPopular
                          ? 'border-slate-300/90 bg-[var(--bg-surface)] shadow-[var(--shadow-card)] hover:border-cyan-500/50 dark:border-cyan-500/30'
                          : 'border-slate-200/80 bg-[var(--bg-surface)] shadow-[var(--shadow-card)] hover:border-slate-300 dark:border-[var(--border-subtle)] dark:hover:border-[var(--border-strong)]',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-bold tracking-tight text-[var(--text-primary)]">
                        {plan.name}
                      </span>
                      {selected ? (
                        <Badge tone="cyan">
                          <Check /> Selecionado
                        </Badge>
                      ) : isPopular ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300">
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          Mais popular
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-3 min-h-[54px]">
                      <AnimatePresence mode="wait" initial={false}>
                        <motion.div
                          key={`${id}-${cycle}`}
                          initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={prefersReduced ? undefined : { opacity: 0, y: -8 }}
                          transition={{ duration: 0.18, ease: EASE_EXPO }}
                        >
                          <div className="flex flex-wrap items-baseline gap-1.5">
                            {cycle === 'annual' && (
                              <span className="font-mono text-xs text-[var(--text-muted)] line-through">
                                {formatBRL(plan.priceMonthlyBrl)}
                              </span>
                            )}
                            <span className="font-mono text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                              {formatBRL(price.monthlyEquivalentBrl)}
                            </span>
                            <span className="text-xs text-[var(--text-muted)]">/mês</span>
                          </div>
                          {cycle === 'annual' ? (
                            <p className="mt-1 font-mono text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                              {formatBRL(price.annualTotalBrl)}/ano · economize{' '}
                              {formatBRL(annualSavings)}
                            </p>
                          ) : (
                            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                              14 dias grátis · cobrança só no 15º dia
                            </p>
                          )}
                        </motion.div>
                      </AnimatePresence>
                    </div>

                    <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {plan.description}
                    </p>

                    <ul className="mt-4 flex-1 space-y-2 border-t border-[var(--border-subtle)] pt-4 text-xs">
                      {PERSONAL_PLAN_HIGHLIGHTS[id].map((item) => (
                        <li
                          key={item}
                          className="flex items-start gap-2 text-[var(--text-primary)]"
                        >
                          <Check
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500"
                            aria-hidden="true"
                          />
                          <span className="leading-snug">{item}</span>
                        </li>
                      ))}
                    </ul>

                    <Button
                      type="button"
                      variant={isPopular || selected ? 'primary' : 'outline'}
                      size="sm"
                      disabled={isStartingCheckout}
                      onClick={(e) => {
                        e.stopPropagation();
                        const nextSub: PlanSubscription = { ...draft, planTier: id };
                        handleSelectTier(id);
                        void handleActivate(false, nextSub);
                      }}
                      className="mt-5 w-full"
                    >
                      <span>
                        {allowLocalDemo ? 'Ativar plano' : 'Testar 14 dias grátis'}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                );
              })}

              {/* Plano Personalizado */}
              <div
                role="button"
                tabIndex={0}
                onClick={() => handleSelectTier('custom')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelectTier('custom');
                  }
                }}
                className={cn(
                  'relative flex min-w-0 cursor-pointer flex-col rounded-3xl border p-5 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] sm:p-6',
                  draft.planTier === 'custom'
                    ? 'border-cyan-500/75 bg-[var(--bg-surface)] ring-1 ring-cyan-500/35 shadow-[var(--shadow-elevated)]'
                    : 'border-slate-200/80 bg-[var(--bg-surface)] shadow-[var(--shadow-card)] hover:border-slate-300 dark:border-[var(--border-subtle)] dark:hover:border-[var(--border-strong)]',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-base font-bold tracking-tight text-[var(--text-primary)]">
                    <Sliders className="h-4 w-4 text-cyan-500" aria-hidden="true" />
                    {PLANS.custom.name}
                  </span>
                  {draft.planTier === 'custom' && (
                    <Badge tone="cyan">
                      <Check /> Selecionado
                    </Badge>
                  )}
                </div>

                <div className="mt-3 min-h-[54px]">
                  <div className="flex items-baseline gap-1">
                    <span className="font-mono text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                      {formatBRL(
                        calculateBillingPrice(
                          calculateSubscriptionPriceBrl({
                            ...draft,
                            planTier: 'custom',
                            customFeatures: activeCustomFeatures,
                            addOns: { aiCopilot: false },
                          }),
                          cycle,
                        ).monthlyEquivalentBrl,
                      )}
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">/mês</span>
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                    Calculado pelos módulos escolhidos
                  </p>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {PLANS.custom.description}
                </p>

                <ul className="mt-4 flex-1 space-y-2 border-t border-[var(--border-subtle)] pt-4 text-xs text-[var(--text-secondary)]">
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-500" aria-hidden="true" />
                    <span>Escolha só os módulos que realmente usa</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-500" aria-hidden="true" />
                    <span>Preço calculado ao vivo com dica de economia</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-500" aria-hidden="true" />
                    <span>Adicione IA &amp; Automações quando quiser</span>
                  </li>
                </ul>

                <p className="mt-5 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/10 text-xs font-semibold text-cyan-700 dark:text-cyan-300">
                  <span>
                    {draft.planTier === 'custom'
                      ? 'Configure os módulos abaixo'
                      : 'Montar plano personalizado'}
                  </span>
                  <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                </p>
              </div>
            </div>

            {/* Avisos de ativação / checkout quando um plano pronto estiver selecionado */}
            {draft.planTier !== 'custom' &&
              (checkoutNotice || (allowLocalDemo && (activatedNotice || confirmDowngrade))) && (
                <div className="space-y-3">
                  {allowLocalDemo && confirmDowngrade && (
                    <div
                      role="alert"
                      className="flex flex-col gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-1">
                        <p className="flex items-center gap-1.5 font-semibold text-rose-700 dark:text-rose-300">
                          <CircleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                          Confirmar redução de módulos?
                        </p>
                        <p className="text-[var(--text-secondary)]">
                          Seus dados permanecem salvos, mas os módulos removidos ficarão ocultos até
                          reativar.
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <Button
                          variant="danger"
                          size="xs"
                          onClick={() => void handleActivate(true, confirmDowngrade)}
                        >
                          Confirmar ativação
                        </Button>
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() => setConfirmDowngrade(null)}
                        >
                          Cancelar
                        </Button>
                      </div>
                    </div>
                  )}

                  {allowLocalDemo && activatedNotice && (
                    <div
                      role="status"
                      className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-200"
                    >
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <p className="font-medium">{activatedNotice}</p>
                      </div>
                      <Link
                        href="/home"
                        className="inline-flex shrink-0 items-center gap-1 font-semibold underline"
                      >
                        Ir para o painel <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  )}

                  {checkoutNotice && (
                    <div
                      role={checkoutNotice.tone === 'error' ? 'alert' : 'status'}
                      className={cn(
                        'flex items-start gap-2 rounded-2xl border p-4 text-xs leading-relaxed',
                        checkoutNotice.tone === 'info'
                          ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-900 dark:text-cyan-100'
                          : 'border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200',
                      )}
                    >
                      {checkoutNotice.tone === 'info' ? (
                        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      )}
                      <div className="space-y-1">
                        <p>{checkoutNotice.message}</p>
                        {checkoutNotice.tone === 'info' && (
                          <Link
                            href="/settings/plan"
                            className="inline-flex items-center gap-1 font-semibold underline underline-offset-2"
                          >
                            Resgatar código Beta em Configurações
                            <ArrowRight className="h-3 w-3" aria-hidden="true" />
                          </Link>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

            {/* Construtor + Add-on + Resumo de Assinatura (exibidos apenas quando Personalizado está ativo) */}
            {draft.planTier === 'custom' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 lg:gap-6">
              <div className="min-w-0 space-y-5 rounded-3xl border border-slate-200/80 bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] dark:border-[var(--border-subtle)] sm:p-7 lg:col-span-2">
                {/* Cabeçalho do construtor com preço em tempo real no topo + dica de economia */}
                <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold tracking-tight text-[var(--text-primary)]">
                        Construtor de Plano Personalizado &amp; Add-on
                      </h2>
                      <Badge tone="cyan" className="font-mono">
                        {activeCustomFeatures.length}{' '}
                        {activeCustomFeatures.length === 1 ? 'módulo' : 'módulos'}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                      Marque ou desmarque módulos abaixo — o preço atualiza em tempo real.
                    </p>
                  </div>

                  <div className="shrink-0 text-left sm:text-right">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Total em tempo real
                    </span>
                    <div className="flex items-baseline gap-1 sm:justify-end">
                      <span className="font-mono text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                        {formatBRL(billing.monthlyEquivalentBrl)}
                      </span>
                      <span className="text-xs text-[var(--text-muted)]">/mês</span>
                    </div>
                    {cycle === 'annual' && (
                      <span className="block font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                        {formatBRL(billing.annualTotalBrl)}/ano
                      </span>
                    )}
                  </div>
                </div>

                {/* Dica automática de economia em destaque no topo do construtor */}
                {cheaperRecommendation && (
                  <div
                    role="status"
                    className="flex flex-col gap-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-2.5 sm:items-center">
                      <PiggyBank
                        className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300 sm:mt-0"
                        aria-hidden="true"
                      />
                      <p className="leading-relaxed text-emerald-900 dark:text-emerald-100">
                        <strong>Dica de economia:</strong> o plano{' '}
                        <strong>{cheaperRecommendation.planName}</strong> sai mais barato e economiza{' '}
                        <strong className="font-mono">
                          {cycle === 'annual'
                            ? `${formatBRL(cheaperRecommendation.savingsPerYearBrl)}/ano`
                            : `${formatBRL(cheaperRecommendation.savingsPerMonthBrl)}/mês`}
                        </strong>{' '}
                        mantendo todos os módulos selecionados.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectTier(cheaperRecommendation.recommendedTier)}
                      className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-500 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                    >
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      <span>Trocar para {cheaperRecommendation.planName}</span>
                    </button>
                  </div>
                )}

                {dependencyNotice && (
                  <p
                    role="status"
                    className="flex items-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-2.5 text-xs text-cyan-800 dark:text-cyan-200"
                  >
                    <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{dependencyNotice}</span>
                  </p>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {customModules.map((feature) => {
                    const enabled = activeCustomFeatures.includes(feature);
                    const deps = FEATURE_DEPENDENCIES[feature] ?? [];
                    const unitPrice = calculateBillingPrice(FEATURE_PRICES_BRL[feature], cycle);
                    return (
                      <label
                        key={feature}
                        className={cn(
                          'flex cursor-pointer items-start justify-between gap-3 rounded-2xl border p-4 transition-colors',
                          enabled
                            ? 'border-cyan-500/50 bg-cyan-500/[0.06]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 hover:border-[var(--border-strong)]',
                        )}
                      >
                        <div className="min-w-0">
                          <span className="block text-xs font-semibold text-[var(--text-primary)]">
                            {FEATURE_LABELS[feature]}
                          </span>
                          <span className="mt-0.5 block font-mono text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                            + {formatBRL(unitPrice.monthlyEquivalentBrl)}/mês
                          </span>
                          {deps.length > 0 && (
                            <span className="mt-0.5 block text-[10px] text-[var(--text-muted)]">
                              Requer: {deps.map((d) => FEATURE_LABELS[d]).join(', ')}
                            </span>
                          )}
                        </div>
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={(e) => handleToggleCustomModule(feature, e.target.checked)}
                          className="mt-0.5 h-4 w-4 accent-cyan-600"
                        />
                      </label>
                    );
                  })}
                </div>

                <div className="flex flex-col gap-3 rounded-2xl border border-violet-500/30 bg-violet-500/[0.06] p-4 sm:flex-row sm:items-center">
                  <Sparkles className="h-5 w-5 shrink-0 text-violet-600 dark:text-violet-300" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        Add-on {ai.name}
                      </span>
                      <Badge tone="violet" className="font-mono">
                        + {formatBRL(calculateBillingPrice(ai.priceMonthlyBrl, cycle).monthlyEquivalentBrl)}/mês
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{ai.description}</p>
                  </div>
                  <Switch
                    checked={draft.addOns.aiCopilot}
                    onCheckedChange={(on) => {
                      setActivatedNotice(null);
                      setDraft((prev) => ({
                        ...prev,
                        addOns: { ...prev.addOns, aiCopilot: on },
                      }));
                    }}
                    label={`Incluir ${ai.name}`}
                  />
                </div>
              </div>

              {/* Resumo da Assinatura */}
              <aside className="flex min-w-0 flex-col justify-between gap-4 rounded-3xl border border-slate-200/80 bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-elevated)] dark:border-[var(--border-subtle)] sm:p-6">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold tracking-tight text-[var(--text-primary)]">
                      Resumo da Assinatura
                    </h2>
                    {allowLocalDemo ? (
                      <Badge tone="amber">
                        <FlaskConical /> Local / Demo
                      </Badge>
                    ) : (
                      <Badge tone="emerald">
                        <ShieldCheck /> 14 dias grátis
                      </Badge>
                    )}
                  </div>

                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
                    <p className="text-xs font-medium text-[var(--text-secondary)]">
                      {describeSubscription(draft)} · {cycle === 'annual' ? 'Ciclo Anual' : 'Ciclo Mensal'}
                    </p>
                    <p className="mt-1 font-mono text-2xl font-bold text-[var(--text-primary)]">
                      {formatBRL(billing.monthlyEquivalentBrl)}
                      <span className="text-xs font-normal text-[var(--text-muted)]">/mês</span>
                    </p>
                    {cycle === 'annual' && (
                      <p className="mt-0.5 font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                        Total anual: {formatBRL(billing.annualTotalBrl)}
                      </p>
                    )}
                  </div>

                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Módulos incluídos ({enabledFeatures.length})
                    </p>
                    {enabledFeatures.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">
                        Selecione ao menos um módulo para ativar o plano.
                      </p>
                    ) : (
                      <ul className="space-y-1.5 text-xs">
                        {enabledFeatures.map((f) => (
                          <li key={f} className="flex items-center gap-2 text-[var(--text-primary)]">
                            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
                            {FEATURE_LABELS[f]}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {allowLocalDemo && confirmDowngrade && (
                    <div role="alert" className="space-y-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs">
                      <p className="flex items-center gap-1.5 font-semibold text-rose-700 dark:text-rose-300">
                        <CircleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                        Confirmar redução de módulos?
                      </p>
                      <p className="text-[var(--text-secondary)]">
                        Seus dados permanecem salvos, mas os módulos removidos ficarão ocultos até reativar.
                      </p>
                      <div className="flex gap-2">
                        <Button variant="danger" size="xs" onClick={() => void handleActivate(true)}>
                          Confirmar ativação
                        </Button>
                        <Button variant="outline" size="xs" onClick={() => setConfirmDowngrade(null)}>
                          Cancelar
                        </Button>
                      </div>
                    </div>
                  )}

                  {allowLocalDemo && activatedNotice && (
                    <div role="status" className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-200">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <div>
                        <p className="font-medium">{activatedNotice}</p>
                        <Link href="/home" className="mt-1 inline-flex items-center gap-1 font-semibold underline">
                          Ir para o painel <ArrowRight className="h-3 w-3" />
                        </Link>
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
                  {/* Recomendador automático de plano mais barato */}
                  {cheaperRecommendation && (
                    <div
                      role="status"
                      className="space-y-2.5 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs"
                    >
                      <div className="flex items-start gap-2.5">
                        <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                          <PiggyBank className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0 space-y-1">
                          <p className="font-semibold text-emerald-900 dark:text-emerald-100">
                            Sai mais barato no plano {cheaperRecommendation.planName}
                          </p>
                          <p className="leading-relaxed text-emerald-800/90 dark:text-emerald-200/90">
                            Economize{' '}
                            <strong className="font-mono font-semibold">
                              {cycle === 'annual'
                                ? `${formatBRL(cheaperRecommendation.savingsPerYearBrl)}/ano`
                                : `${formatBRL(cheaperRecommendation.savingsPerMonthBrl)}/mês`}
                            </strong>
                            {cycle === 'annual' && (
                              <>
                                {' '}
                                (
                                <span className="font-mono">
                                  {formatBRL(cheaperRecommendation.savingsPerMonthBrl)}/mês
                                </span>
                                )
                              </>
                            )}{' '}
                            mantendo os mesmos módulos
                            {draft.addOns.aiCopilot ? ' e o add-on IA' : ''}.
                          </p>
                          {cheaperRecommendation.extraFeaturesIncluded.length > 0 && (
                            <p className="text-[11px] text-emerald-800/80 dark:text-emerald-200/80">
                              Inclui também{' '}
                              {cheaperRecommendation.extraFeaturesIncluded
                                .map((f) => FEATURE_LABELS[f])
                                .join(' e ')}{' '}
                              sem custo extra.
                            </p>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSelectTier(cheaperRecommendation.recommendedTier)}
                        className="inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-emerald-600/35 bg-emerald-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-500 dark:border-emerald-400/30 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                      >
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Trocar para {cheaperRecommendation.planName}</span>
                      </button>
                    </div>
                  )}

                  {checkoutNotice && (
                    <div
                      role={checkoutNotice.tone === 'error' ? 'alert' : 'status'}
                      className={cn(
                        'flex items-start gap-2 rounded-xl border p-3 text-xs leading-relaxed',
                        checkoutNotice.tone === 'info'
                          ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-900 dark:text-cyan-100'
                          : 'border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200',
                      )}
                    >
                      {checkoutNotice.tone === 'info' ? (
                        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      )}
                      <div className="space-y-1">
                        <p>{checkoutNotice.message}</p>
                        {checkoutNotice.tone === 'info' && (
                          <Link
                            href="/settings/plan"
                            className="inline-flex items-center gap-1 font-semibold underline underline-offset-2"
                          >
                            Resgatar código Beta em Configurações
                            <ArrowRight className="h-3 w-3" aria-hidden="true" />
                          </Link>
                        )}
                      </div>
                    </div>
                  )}

                  <Button
                    variant="primary"
                    size="md"
                    className="w-full"
                    disabled={enabledFeatures.length === 0 || isStartingCheckout}
                    onClick={() => void handleActivate(false)}
                  >
                    {isStartingCheckout ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Iniciando checkout…</span>
                      </>
                    ) : (
                      <>
                        <span>
                          {allowLocalDemo ? 'Ativar plano neste navegador' : 'Testar 14 dias grátis'}
                        </span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </>
                    )}
                  </Button>

                  <p className="text-center text-[11px] text-[var(--text-muted)]">
                    {allowLocalDemo
                      ? 'Modo local de demonstração ativo neste ambiente.'
                      : '14 dias grátis · cobrança só no 15º dia. Cancele antes sem pagar nada.'}
                  </p>
                </div>
              </aside>
            </div>
            )}

            {/* Tabela Comparação entre planos */}
            <PlanComparisonTable
              selectedTier={draft.planTier}
              customFeatures={activeCustomFeatures}
              includeAiAddon={draft.addOns.aiCopilot}
            />
          </>
        )}
      </div>
    </LandingMotionProvider>
  );
}
