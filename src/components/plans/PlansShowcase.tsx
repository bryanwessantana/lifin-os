'use client';

import {
  ArrowDown,
  ArrowRight,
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
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Switch } from '@/components/ui/Switch';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import { isLocalDemoAllowed } from '@/lib/demoMode';
import { formatBRL } from '@/lib/format';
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
  const allowLocalDemo = isLocalDemoAllowed();
  const { isCloudSession, planSubscription, updatePlanSubscription } = useLifeOs();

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

  const handleActivate = async (force = false) => {
    setCheckoutNotice(null);

    if (!allowLocalDemo) {
      if (!isCloudSession) {
        router.push('/login?next=%2Fplanos');
        return;
      }

      setIsStartingCheckout(true);
      try {
        const res = await fetch('/api/stripe/checkout', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            planId: draft.planTier,
            billingCycle: cycle,
            includeAiAddon: draft.addOns.aiCopilot,
            ...(draft.planTier === 'custom'
              ? { customFeatures: activeCustomFeatures }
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
          router.push('/login?next=%2Fplanos');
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

    const lost = getLostFeatures(planSubscription, draft);
    if (!force && lost.length > 0) {
      setConfirmDowngrade(draft);
      return;
    }
    setConfirmDowngrade(null);
    updatePlanSubscription(draft);
    setActivatedNotice(
      `Plano "${describeSubscription(draft)}" (${cycle === 'annual' ? 'Anual' : 'Mensal'}) ativado localmente neste navegador.`,
    );
  };

  const ai = ADD_ONS.aiCopilot;

  return (
    <div className="min-w-0 space-y-8 pb-6">
      {/* Cabeçalho + Alternador Mensal / Anual */}
      <div className="flex flex-col items-center gap-4 text-center">
        <Badge tone="cyan">Planos Modulares LiFin OS</Badge>
        <h1 className="max-w-2xl text-[1.75rem] leading-[1.15] font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl">
          Escolha o plano ideal para suas finanças, rotina e metas
        </h1>
        <p className="max-w-xl text-sm text-[var(--text-secondary)]">
          {allowLocalDemo
            ? 'Comece com módulos prontos ou monte um plano personalizado pagando apenas pelo que usar. Ativação local imediata sem cartão nesta fase.'
            : 'Comece com módulos prontos ou monte um plano personalizado pagando apenas pelo que usar. 14 dias grátis — cobrança só no 15º dia se não cancelar antes.'}
        </p>

        <div
          role="group"
          aria-label="Periodicidade de cobrança"
          className="inline-flex max-w-full items-center gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 shadow-xs"
        >
          <button
            type="button"
            onClick={() => setDraft((prev) => ({ ...prev, billingCycle: 'monthly' }))}
            className={cn(
              'min-h-[38px] cursor-pointer whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition-colors',
              cycle === 'monthly'
                ? 'bg-cyan-500 text-slate-950'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            Mensal
          </button>
          <button
            type="button"
            onClick={() => setDraft((prev) => ({ ...prev, billingCycle: 'annual' }))}
            className={cn(
              'inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition-colors',
              cycle === 'annual'
                ? 'bg-cyan-500 text-slate-950'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            Anual
            <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
              −20%
            </span>
          </button>
        </div>
      </div>

      {/* Cards de Planos */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {PLAN_ORDER.map((id) => {
          const plan = PLANS[id];
          const selected = draft.planTier === id;
          const isPopular = id === 'full';
          const price = calculateBillingPrice(plan.priceMonthlyBrl, cycle);
          const annualSavings =
            Math.round((plan.priceMonthlyBrl * 12 - price.annualTotalBrl) * 100) / 100;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleSelectTier(id)}
              className={cn(
                'relative flex cursor-pointer flex-col gap-3 rounded-2xl border p-5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
                selected
                  ? 'border-cyan-500 bg-cyan-500/5 ring-1 ring-cyan-500/40 shadow-md'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-cyan-500/40',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-base font-semibold text-[var(--text-primary)]">
                  {plan.name}
                </span>
                {isPopular && !selected && <Badge tone="emerald">Mais popular</Badge>}
                {selected && (
                  <Badge tone="cyan">
                    <Check /> Selecionado
                  </Badge>
                )}
              </div>

              <div>
                <div className="flex flex-wrap items-baseline gap-1.5">
                  {cycle === 'annual' && (
                    <span className="font-mono text-xs text-[var(--text-muted)] line-through">
                      {formatBRL(plan.priceMonthlyBrl)}
                    </span>
                  )}
                  <span className="font-mono text-2xl font-bold text-[var(--text-primary)]">
                    {formatBRL(price.monthlyEquivalentBrl)}
                  </span>
                  <span className="text-xs text-[var(--text-muted)]">/mês</span>
                </div>
                {cycle === 'annual' ? (
                  <p className="mt-0.5 font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                    {formatBRL(price.annualTotalBrl)}/ano · economize {formatBRL(annualSavings)}
                  </p>
                ) : (
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    14 dias grátis · cobrança só no 15º dia
                  </p>
                )}
              </div>

              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {plan.description}
              </p>

              <ul className="mt-auto space-y-1.5 border-t border-[var(--border-subtle)] pt-3 text-xs">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-center gap-2 text-[var(--text-primary)]">
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
                    {FEATURE_LABELS[f]}
                  </li>
                ))}
              </ul>
            </button>
          );
        })}

        {/* Plano Personalizado */}
        <button
          type="button"
          onClick={() => handleSelectTier('custom')}
          className={cn(
            'relative flex cursor-pointer flex-col gap-3 rounded-2xl border p-5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
            draft.planTier === 'custom'
              ? 'border-cyan-500 bg-cyan-500/5 ring-1 ring-cyan-500/40 shadow-md'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-cyan-500/40',
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-base font-semibold text-[var(--text-primary)]">
              <Sliders className="h-4 w-4 text-cyan-500" aria-hidden="true" />
              {PLANS.custom.name}
            </span>
            {draft.planTier === 'custom' && (
              <Badge tone="cyan">
                <Check /> Selecionado
              </Badge>
            )}
          </div>

          <div>
            <div className="flex items-baseline gap-1">
              <span className="font-mono text-2xl font-bold text-[var(--text-primary)]">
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
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              Calculado pelos módulos escolhidos
            </p>
          </div>

          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            {PLANS.custom.description}
          </p>

          <p className="mt-auto inline-flex items-center gap-1.5 border-t border-[var(--border-subtle)] pt-3 text-xs font-medium text-cyan-700 dark:text-cyan-300">
            <span>Configure os módulos no construtor abaixo</span>
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          </p>
        </button>
      </div>

      {/* Construtor + Add-on + Resumo de Assinatura */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 lg:gap-6">
        <div className="min-w-0 space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 lg:col-span-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Construtor de Plano Personalizado &amp; Add-on
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Ao selecionar um módulo dependente (como Metas financeiras), o módulo base (Finanças) é ativado automaticamente.
            </p>
          </div>

          {dependencyNotice && (
            <p
              role="status"
              className="flex items-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-800 dark:text-cyan-200"
            >
              <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{dependencyNotice}</span>
            </p>
          )}

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {customModules.map((feature) => {
              const enabled = activeCustomFeatures.includes(feature);
              const deps = FEATURE_DEPENDENCIES[feature] ?? [];
              const unitPrice = calculateBillingPrice(FEATURE_PRICES_BRL[feature], cycle);
              return (
                <label
                  key={feature}
                  className={cn(
                    'flex cursor-pointer items-start justify-between gap-3 rounded-xl border p-3.5 transition-colors',
                    enabled
                      ? 'border-cyan-500/50 bg-cyan-500/5'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60',
                  )}
                >
                  <div className="min-w-0">
                    <span className="block text-xs font-semibold text-[var(--text-primary)]">
                      {FEATURE_LABELS[feature]}
                    </span>
                    <span className="block font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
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

          <div className="flex flex-col gap-3 rounded-xl border border-violet-500/30 bg-violet-500/5 p-4 sm:flex-row sm:items-center">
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
              <p className="text-xs text-[var(--text-secondary)]">{ai.description}</p>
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
        <aside className="flex min-w-0 flex-col justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-sm sm:p-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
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

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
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
                  <Button variant="danger" size="xs" onClick={() => handleActivate(true)}>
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
                className="space-y-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs"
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
                          (<span className="font-mono">{formatBRL(cheaperRecommendation.savingsPerMonthBrl)}/mês</span>)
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
                  className="inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-emerald-600/35 bg-emerald-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-500 dark:border-emerald-400/30 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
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
    </div>
  );
}
