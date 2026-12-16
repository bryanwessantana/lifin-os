'use client';

import {
  ArrowRight,
  Check,
  CheckCircle2,
  CircleAlert,
  FlaskConical,
  Info,
  ShieldCheck,
  Sliders,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Switch } from '@/components/ui/Switch';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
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
  getEntitlements,
  getLostFeatures,
  toggleCustomFeatureWithDependencies,
  type BillingCycle,
  type FeatureId,
  type PlanSubscription,
} from '@/lib/plans';

export function PlansShowcase() {
  const { planSubscription, updatePlanSubscription } = useLifeOs();

  const [draft, setDraft] = useState<PlanSubscription>(() => ({
    ...planSubscription,
    billingCycle: planSubscription.billingCycle ?? 'monthly',
  }));
  const [dependencyNotice, setDependencyNotice] = useState<string | null>(null);
  const [activatedNotice, setActivatedNotice] = useState<string | null>(null);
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

  const handleActivate = (force = false) => {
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
    <div className="space-y-8">
      {/* Cabeçalho + Alternador Mensal / Anual */}
      <div className="flex flex-col items-center gap-4 text-center">
        <Badge tone="cyan">Planos Modulares LiFin OS</Badge>
        <h1 className="max-w-2xl text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl">
          Escolha o plano ideal para suas finanças, rotina e metas
        </h1>
        <p className="max-w-xl text-sm text-[var(--text-secondary)]">
          Comece com módulos prontos ou monte um plano personalizado pagando apenas pelo que usar. Ativação local imediata sem cartão nesta fase.
        </p>

        <div
          role="group"
          aria-label="Periodicidade de cobrança"
          className="inline-flex items-center gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 shadow-xs"
        >
          <button
            type="button"
            onClick={() => setDraft((prev) => ({ ...prev, billingCycle: 'monthly' }))}
            className={cn(
              'rounded-xl px-4 py-2 text-xs font-semibold transition-colors',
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
              'inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-colors',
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
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleSelectTier(id)}
              className={cn(
                'relative flex flex-col gap-3 rounded-2xl border p-5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
                selected
                  ? 'border-cyan-500 bg-cyan-500/5 ring-1 ring-cyan-500/40 shadow-md'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-cyan-500/40',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-base font-semibold text-[var(--text-primary)]">
                  {plan.name}
                </span>
                {isPopular && !selected && <Badge tone="emerald">Mais completo</Badge>}
                {selected && (
                  <Badge tone="cyan">
                    <Check /> Selecionado
                  </Badge>
                )}
              </div>

              <div>
                <div className="flex items-baseline gap-1">
                  <span className="font-mono text-2xl font-bold text-[var(--text-primary)]">
                    {formatBRL(price.monthlyEquivalentBrl)}
                  </span>
                  <span className="text-xs text-[var(--text-muted)]">/mês</span>
                </div>
                {cycle === 'annual' && (
                  <p className="mt-0.5 font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                    {formatBRL(price.annualTotalBrl)}/ano (20% off)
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
            'relative flex flex-col gap-3 rounded-2xl border p-5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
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

          <p className="mt-auto border-t border-[var(--border-subtle)] pt-3 text-xs font-medium text-cyan-700 dark:text-cyan-300">
            Configure os módulos no construtor abaixo ↓
          </p>
        </button>
      </div>

      {/* Construtor + Add-on + Resumo de Assinatura */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 lg:col-span-2">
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
        <aside className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-sm">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Resumo da Assinatura
              </h2>
              <Badge tone="amber">
                <FlaskConical /> Local / Demo
              </Badge>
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
                  Total anual estimado: {formatBRL(billing.annualTotalBrl)}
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

            {confirmDowngrade && (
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

            {activatedNotice && (
              <div role="status" className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-200">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-medium">{activatedNotice}</p>
                  <Link href="/" className="mt-1 inline-flex items-center gap-1 font-semibold underline">
                    Ir para o painel <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
            <Button
              variant="primary"
              size="md"
              className="w-full"
              disabled={enabledFeatures.length === 0}
              onClick={() => handleActivate(false)}
            >
              Ativar plano neste navegador
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
            <p className="text-center text-[11px] text-[var(--text-muted)]">
              Pronto para conectar checkout real na v2.0. Atualmente sem cobrança.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
