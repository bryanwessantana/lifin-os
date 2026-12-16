'use client';

import { Check, CircleAlert, ExternalLink, FlaskConical, Gem, Info, Minus, RotateCcw, Sliders, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Switch } from '@/components/ui/Switch';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import { formatBRL, formatDateTimeBR } from '@/lib/format';
import {
  ADD_ONS,
  ALL_FEATURES,
  DEFAULT_PLAN_SUBSCRIPTION,
  FEATURE_DEPENDENCIES,
  FEATURE_LABELS,
  FEATURE_PRICES_BRL,
  PLAN_ORDER,
  PLANS,
  calculateSubscriptionPriceBrl,
  describeSubscription,
  getEntitlements,
  getLostFeatures,
  toggleCustomFeatureWithDependencies,
  type FeatureId,
  type PlanSubscription,
} from '@/lib/plans';

export default function ConfiguracoesPlanoPage() {
  const { planSubscription, updatePlanSubscription, accountProfile } = useLifeOs();
  // Troca que remove features aguarda confirmação explícita
  const [pending, setPending] = useState<PlanSubscription | null>(null);
  const [dependencyNotice, setDependencyNotice] = useState<string | null>(null);

  const request = (next: PlanSubscription) => {
    if (getLostFeatures(planSubscription, next).length > 0) setPending(next);
    else {
      setPending(null);
      updatePlanSubscription(next);
    }
  };

  const lost = pending ? getLostFeatures(planSubscription, pending) : [];
  const ai = ADD_ONS.aiCopilot;
  const currentTotalPrice = calculateSubscriptionPriceBrl(planSubscription);
  const customModules = ALL_FEATURES.filter((f) => f !== 'aiAssistant');
  const activeCustomFeatures =
    planSubscription.planTier === 'custom'
      ? (planSubscription.customFeatures ?? [])
      : PLANS[planSubscription.planTier].features;

  const handleToggleCustomModule = (feature: FeatureId, checked: boolean) => {
    const res = toggleCustomFeatureWithDependencies(
      activeCustomFeatures,
      feature,
      checked,
    );
    setDependencyNotice(res.message);
    request({
      ...planSubscription,
      planTier: 'custom',
      customFeatures: res.features,
    });
  };

  return (
    <div className="space-y-5 animate-fade-in">
      <Card>
        <CardHeader
          icon={<Gem />}
          title="Plano & Recursos"
          description="Escolha os módulos ativos. A navegação, os widgets, a busca (⌘K), a captura rápida e o assistente seguem o plano selecionado."
          actions={
            <>
              <Badge tone="emerald" className="font-mono">
                {formatBRL(currentTotalPrice)}/mês
              </Badge>
              <Badge tone="violet">{describeSubscription(planSubscription)}</Badge>
              <Link
                href="/planos"
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-medium text-cyan-700 transition-colors hover:border-cyan-500/40 dark:text-cyan-300"
              >
                Vitrine /planos <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </Link>
              <Button
                variant="ghost"
                size="xs"
                onClick={() => request(DEFAULT_PLAN_SUBSCRIPTION)}
                icon={<RotateCcw className="h-3 w-3" />}
              >
                Padrão
              </Button>
            </>
          }
        />
        <CardContent className="space-y-4">
          <p className="flex items-start gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
            <FlaskConical className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            Modo de teste: o plano fica salvo só neste navegador e pode ser trocado à vontade, sem cobrança. Seus dados nunca são apagados ao reduzir o plano — apenas ficam ocultos.
          </p>

          <div role="radiogroup" aria-label="Plano" className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            {PLAN_ORDER.map((id) => {
              const plan = PLANS[id];
              const active = planSubscription.planTier === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    setDependencyNotice(null);
                    request({ ...planSubscription, planTier: id });
                  }}
                  className={cn(
                    'flex flex-col gap-2 rounded-2xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/60',
                    active
                      ? 'border-cyan-500/60 bg-cyan-500/5 ring-1 ring-cyan-500/30'
                      : 'border-[var(--border-subtle)] hover:border-cyan-500/40 hover:bg-[var(--bg-elevated)]',
                  )}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">{plan.name}</span>
                    {active && <Badge tone="cyan"><Check /> Ativo</Badge>}
                  </span>
                  <span className="font-mono text-lg font-bold text-[var(--text-primary)]">
                    {formatBRL(plan.priceMonthlyBrl)}
                    <span className="text-xs font-normal text-[var(--text-muted)]">/mês</span>
                  </span>
                  <span className="text-xs leading-relaxed text-[var(--text-secondary)]">{plan.description}</span>
                  <span className="mt-auto flex flex-wrap gap-1 pt-1">
                    {plan.features.map((f) => (
                      <Badge key={f} tone="neutral">{FEATURE_LABELS[f]}</Badge>
                    ))}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              role="radio"
              aria-checked={planSubscription.planTier === 'custom'}
              onClick={() =>
                request({
                  ...planSubscription,
                  planTier: 'custom',
                  customFeatures:
                    planSubscription.planTier === 'custom'
                      ? (planSubscription.customFeatures ?? [])
                      : activeCustomFeatures,
                })
              }
              className={cn(
                'flex flex-col gap-2 rounded-2xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/60',
                planSubscription.planTier === 'custom'
                  ? 'border-cyan-500/60 bg-cyan-500/5 ring-1 ring-cyan-500/30'
                  : 'border-[var(--border-subtle)] hover:border-cyan-500/40 hover:bg-[var(--bg-elevated)]',
              )}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                  <Sliders className="h-3.5 w-3.5 text-cyan-500" aria-hidden="true" />
                  {PLANS.custom.name}
                </span>
                {planSubscription.planTier === 'custom' && (
                  <Badge tone="cyan"><Check /> Ativo</Badge>
                )}
              </span>
              <span className="font-mono text-lg font-bold text-[var(--text-primary)]">
                {formatBRL(
                  calculateSubscriptionPriceBrl({
                    ...planSubscription,
                    planTier: 'custom',
                    customFeatures: activeCustomFeatures,
                    addOns: { aiCopilot: false },
                  }),
                )}
                <span className="text-xs font-normal text-[var(--text-muted)]">/mês</span>
              </span>
              <span className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {PLANS.custom.description}
              </span>
              <span className="mt-auto text-[11px] font-medium text-cyan-600 dark:text-cyan-400">
                Monte os módulos abaixo ↓
              </span>
            </button>
          </div>

          {/* Construtor de Plano Personalizado */}
          <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Construtor de Plano Personalizado
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Selecione módulos individualmente. Dependências obrigatórias são ajustadas automaticamente.
                </p>
              </div>
              <span className="font-mono text-sm font-bold text-cyan-700 dark:text-cyan-300">
                Total estimado: {formatBRL(currentTotalPrice)}/mês
              </span>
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

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {customModules.map((feature) => {
                const enabled = activeCustomFeatures.includes(feature);
                const deps = FEATURE_DEPENDENCIES[feature] ?? [];
                return (
                  <label
                    key={feature}
                    className={cn(
                      'flex cursor-pointer items-start justify-between gap-3 rounded-xl border p-3 transition-colors',
                      enabled
                        ? 'border-cyan-500/40 bg-[var(--bg-surface)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/50',
                    )}
                  >
                    <div className="min-w-0">
                      <span className="block text-xs font-semibold text-[var(--text-primary)]">
                        {FEATURE_LABELS[feature]}
                      </span>
                      <span className="block font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                        + {formatBRL(FEATURE_PRICES_BRL[feature])}/mês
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
                      className="mt-0.5 h-4 w-4 rounded border-slate-500 text-cyan-500"
                    />
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border border-violet-500/30 bg-violet-500/5 p-4 sm:flex-row sm:items-center">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 ring-1 ring-violet-500/25 dark:text-violet-300">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Add-on {ai.name}
                </p>
                <Badge tone="violet" className="font-mono">
                  + {formatBRL(ai.priceMonthlyBrl)}/mês
                </Badge>
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{ai.description}</p>
            </div>
            <Switch
              checked={planSubscription.addOns.aiCopilot}
              onCheckedChange={(on) => request({ ...planSubscription, addOns: { ...planSubscription.addOns, aiCopilot: on } })}
              label={`Ativar ${ai.name}`}
            />
          </div>

          {pending && lost.length > 0 && (
            <div role="alert" className="space-y-3 rounded-2xl border border-rose-500/30 bg-rose-500/5 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <CircleAlert className="h-4 w-4 text-rose-500" aria-hidden="true" />
                Mudar para {describeSubscription(pending)}?
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Deixam de aparecer: <strong>{lost.map((f) => FEATURE_LABELS[f]).join(', ')}</strong>. Os dados continuam salvos e voltam ao reativar.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    updatePlanSubscription(pending);
                    setPending(null);
                  }}
                >
                  Confirmar troca
                </Button>
                <Button variant="outline" size="sm" onClick={() => setPending(null)}>
                  Cancelar
                </Button>
              </div>
            </div>
          )}

          {planSubscription.updatedAt && (
            <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
              Última troca: {formatDateTimeBR(planSubscription.updatedAt, accountProfile.timezone)}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader title="O que cada plano libera" description="Regras centralizadas em src/lib/plans.ts (entitlements)." />
        <CardContent className="overflow-x-auto p-0 sm:p-0">
          <table className="w-full min-w-[520px] text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                <th scope="col" className="px-4 py-2.5 font-semibold sm:px-5">Recurso</th>
                {PLAN_ORDER.map((id) => (
                  <th key={id} scope="col" className={cn('px-3 py-2.5 text-center font-semibold', planSubscription.planTier === id && 'text-cyan-700 dark:text-cyan-300')}>
                    {PLANS[id].shortName}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ALL_FEATURES.map((feature) => (
                <tr key={feature} className="border-b border-[var(--border-subtle)] last:border-0">
                  <th scope="row" className="px-4 py-2.5 font-medium text-[var(--text-primary)] sm:px-5">
                    {FEATURE_LABELS[feature]}
                    {feature === 'aiAssistant' && <span className="ml-1 text-[var(--text-muted)]">(add-on)</span>}
                  </th>
                  {PLAN_ORDER.map((id) => {
                    const ok = getEntitlements({ planTier: id, addOns: { aiCopilot: true }, simulated: true }).can(feature);
                    return (
                      <td key={id} className="px-3 py-2.5 text-center">
                        {ok ? (
                          <Check className="mx-auto h-4 w-4 text-emerald-500" aria-label="Incluído" />
                        ) : (
                          <Minus className="mx-auto h-4 w-4 text-[var(--text-muted)]" aria-label="Não incluído" />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
