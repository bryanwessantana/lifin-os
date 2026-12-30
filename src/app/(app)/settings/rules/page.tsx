'use client';

import { Activity, RotateCcw, SlidersHorizontal, Wallet } from 'lucide-react';
import { PaymentMethodsAndTemplates } from '@/components/settings/PaymentMethodsAndTemplates';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import type { BudgetRulePreset } from '@/types/performance';

const WEIGHT_PRESETS = [
  { label: '50% / 50%', weekly: 50, daily: 50 },
  { label: '60% / 40%', weekly: 60, daily: 40 },
  { label: '70% / 30%', weekly: 70, daily: 30 },
  { label: '40% / 60%', weekly: 40, daily: 60 },
];

const BUDGET_PRESETS: Array<{
  id: BudgetRulePreset;
  label: string;
  needs: number;
  wants: number;
  goals: number;
}> = [
  { id: '50-30-20', label: '50 / 30 / 20', needs: 50, wants: 30, goals: 20 },
  { id: '60-20-20', label: '60 / 20 / 20', needs: 60, wants: 20, goals: 20 },
  { id: '70-20-10', label: '70 / 20 / 10', needs: 70, wants: 20, goals: 10 },
  { id: 'custom', label: 'Personalizada', needs: 50, wants: 30, goals: 20 },
];

export default function ConfiguracoesRegrasPage() {
  const { accountProfile, performancePrefs, updatePerformancePrefs, resetPerformance } =
    useLifeOs();

  const lang = accountProfile.language;
  const savingsRateTarget = performancePrefs.savingsRateTargetPercent ?? 20;
  const variableCap = performancePrefs.variableSpendingCap ?? 0;
  const rulePreset = performancePrefs.budgetRulePreset ?? '50-30-20';
  const needsPct = performancePrefs.budgetNeedsPercent ?? 50;
  const wantsPct = performancePrefs.budgetWantsPercent ?? 30;
  const goalsPct = performancePrefs.budgetGoalsPercent ?? 20;
  const budgetSum = needsPct + wantsPct + goalsPct;
  const dueAlertDays = performancePrefs.dueAlertDays ?? 3;
  const billingCycleDay = performancePrefs.billingCycleDay ?? 1;

  const selectBudgetPreset = (preset: (typeof BUDGET_PRESETS)[number]) => {
    if (preset.id === 'custom') {
      updatePerformancePrefs({ budgetRulePreset: 'custom' });
      return;
    }
    updatePerformancePrefs({
      budgetRulePreset: preset.id,
      budgetNeedsPercent: preset.needs,
      budgetWantsPercent: preset.wants,
      budgetGoalsPercent: preset.goals,
    });
  };

  return (
    <div className="space-y-[var(--space-stack)] animate-fade-in">
      {/* Regras Financeiras */}
      <Card>
        <CardHeader
          icon={<Wallet />}
          title="Regras financeiras & orçamento"
          description="Metas de poupança, teto de gastos variáveis, regra de alocação e ciclo de vencimentos."
          actions={
            <Button
              variant="outline"
              size="sm"
              onClick={resetPerformance}
              icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              {t(lang, 'common.restoreDefaults')}
            </Button>
          }
        />

        <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
          {/* Meta de sobra mensal */}
          <div className="grid grid-cols-1 gap-2 px-[var(--space-card)] py-5 sm:grid-cols-[minmax(0,260px)_1fr] sm:items-center sm:gap-6">
            <div>
              <label
                htmlFor="rule-savings"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                Meta de sobra mensal (R$)
              </label>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Saldo livre mínimo esperado no fim do mês (0 = não definido).
              </p>
            </div>
            <div className="max-w-xs">
              <Input
                id="rule-savings"
                type="number"
                min={0}
                step={50}
                value={performancePrefs.monthlySavingsTarget}
                onChange={(e) =>
                  updatePerformancePrefs({
                    monthlySavingsTarget: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="font-mono"
              />
            </div>
          </div>

          {/* Meta de taxa de poupança */}
          <div className="grid grid-cols-1 gap-2 px-[var(--space-card)] py-5 sm:grid-cols-[minmax(0,260px)_1fr] sm:items-center sm:gap-6">
            <div>
              <label
                htmlFor="rule-savings-rate"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                Meta de taxa de poupança (%)
              </label>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Percentual ideal das entradas destinado a sobra e reservas (ex.: 20%).
              </p>
            </div>
            <div className="max-w-xs">
              <Input
                id="rule-savings-rate"
                type="number"
                min={0}
                max={100}
                value={savingsRateTarget}
                onChange={(e) =>
                  updatePerformancePrefs({
                    savingsRateTargetPercent: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                  })
                }
                className="font-mono"
              />
            </div>
          </div>

          {/* Teto de gastos variáveis */}
          <div className="grid grid-cols-1 gap-2 px-[var(--space-card)] py-5 sm:grid-cols-[minmax(0,260px)_1fr] sm:items-center sm:gap-6">
            <div>
              <label
                htmlFor="rule-variable-cap"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                Teto de gastos variáveis (R$)
              </label>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Limite mensal para despesas não fixas (lazer, alimentação fora, compras). Use 0 para sem limite.
              </p>
            </div>
            <div className="max-w-xs">
              <Input
                id="rule-variable-cap"
                type="number"
                min={0}
                step={50}
                value={variableCap}
                onChange={(e) =>
                  updatePerformancePrefs({
                    variableSpendingCap: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="font-mono"
              />
            </div>
          </div>

          {/* Regra de distribuição de orçamento */}
          <div className="grid grid-cols-1 gap-3 px-[var(--space-card)] py-5 sm:grid-cols-[minmax(0,260px)_1fr] sm:items-start sm:gap-6">
            <div>
              <div className="flex items-center gap-2">
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  Distribuição de orçamento
                </p>
                <Badge tone={budgetSum === 100 ? 'emerald' : 'amber'} className="font-mono">
                  {budgetSum}%
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Referência entre essenciais/fixos, estilo de vida/variáveis e metas/reservas.
              </p>
            </div>

            <div className="max-w-xl space-y-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {BUDGET_PRESETS.map((preset) => {
                  const active = rulePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => selectBudgetPreset(preset)}
                      className={cn(
                        'flex h-9 cursor-pointer items-center justify-center rounded-xl border px-2.5 text-xs font-medium transition-colors',
                        active
                          ? 'border-[#111827] bg-[#111827] text-white dark:border-cyan-500 dark:bg-cyan-500 dark:text-slate-950'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="rule-budget-needs"
                    className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]"
                  >
                    Fixos / Essenciais (%)
                  </label>
                  <Input
                    id="rule-budget-needs"
                    inputSize="sm"
                    type="number"
                    min={0}
                    max={100}
                    value={needsPct}
                    onChange={(e) =>
                      updatePerformancePrefs({
                        budgetRulePreset: 'custom',
                        budgetNeedsPercent: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                      })
                    }
                    className="font-mono"
                  />
                </div>
                <div>
                  <label
                    htmlFor="rule-budget-wants"
                    className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]"
                  >
                    Variáveis / Lazer (%)
                  </label>
                  <Input
                    id="rule-budget-wants"
                    inputSize="sm"
                    type="number"
                    min={0}
                    max={100}
                    value={wantsPct}
                    onChange={(e) =>
                      updatePerformancePrefs({
                        budgetRulePreset: 'custom',
                        budgetWantsPercent: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                      })
                    }
                    className="font-mono"
                  />
                </div>
                <div>
                  <label
                    htmlFor="rule-budget-goals"
                    className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]"
                  >
                    Metas / Reservas (%)
                  </label>
                  <Input
                    id="rule-budget-goals"
                    inputSize="sm"
                    type="number"
                    min={0}
                    max={100}
                    value={goalsPct}
                    onChange={(e) =>
                      updatePerformancePrefs({
                        budgetRulePreset: 'custom',
                        budgetGoalsPercent: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                      })
                    }
                    className="font-mono"
                  />
                </div>
              </div>

              <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div className="bg-cyan-500 transition-all" style={{ width: `${Math.min(100, needsPct)}%` }} />
                <div className="bg-amber-500 transition-all" style={{ width: `${Math.min(100, wantsPct)}%` }} />
                <div className="bg-violet-500 transition-all" style={{ width: `${Math.min(100, goalsPct)}%` }} />
              </div>
              {budgetSum !== 100 && (
                <p className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                  A soma atual está em {budgetSum}%. Ajuste para totalizar 100%.
                </p>
              )}
            </div>
          </div>

          {/* Alerta de vencimentos */}
          <div className="grid grid-cols-1 gap-2 px-[var(--space-card)] py-5 sm:grid-cols-[minmax(0,260px)_1fr] sm:items-center sm:gap-6">
            <div>
              <label
                htmlFor="rule-due-days"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                Alerta de vencimentos (dias)
              </label>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Quantos dias antes do vencimento exibir aviso na Visão Geral e em Financeiro (1 a 30).
              </p>
            </div>
            <div className="max-w-xs">
              <Input
                id="rule-due-days"
                type="number"
                min={1}
                max={30}
                value={dueAlertDays}
                onChange={(e) =>
                  updatePerformancePrefs({
                    dueAlertDays: Math.min(30, Math.max(1, Number(e.target.value) || 3)),
                  })
                }
                className="font-mono"
              />
            </div>
          </div>

          {/* Virada do ciclo financeiro */}
          <div className="grid grid-cols-1 gap-2 px-[var(--space-card)] py-5 sm:grid-cols-[minmax(0,260px)_1fr] sm:items-center sm:gap-6">
            <div>
              <label
                htmlFor="rule-cycle-day"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                Virada do ciclo financeiro (dia do mês)
              </label>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Dia de recebimento do salário ou fechamento da fatura principal (1 a 31).
              </p>
            </div>
            <div className="max-w-xs">
              <Input
                id="rule-cycle-day"
                type="number"
                min={1}
                max={31}
                value={billingCycleDay}
                onChange={(e) =>
                  updatePerformancePrefs({
                    billingCycleDay: Math.min(31, Math.max(1, Number(e.target.value) || 1)),
                  })
                }
                className="font-mono"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Regras de Rotina & Performance */}
      <Card>
        <CardHeader
          icon={<Activity />}
          title="Regras de rotina & aderência"
          description="Parâmetros usados no Índice Combinado, Coach local e acompanhamento semanal."
          actions={<SlidersHorizontal className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />}
        />

        <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
          {/* Meta de constância */}
          <div className="grid grid-cols-1 gap-2 px-[var(--space-card)] py-5 sm:grid-cols-[minmax(0,260px)_1fr] sm:items-center sm:gap-6">
            <div>
              <label
                htmlFor="rule-consistency"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                Meta de constância semanal (%)
              </label>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Percentual mínimo esperado para considerar a semana dentro da meta (10% a 100%).
              </p>
            </div>
            <div className="max-w-xs">
              <Input
                id="rule-consistency"
                type="number"
                min={10}
                max={100}
                value={performancePrefs.consistencyTargetPercent}
                onChange={(e) =>
                  updatePerformancePrefs({
                    consistencyTargetPercent: Math.min(
                      100,
                      Math.max(10, Number(e.target.value) || 85),
                    ),
                  })
                }
                className="font-mono"
              />
            </div>
          </div>

          {/* Pesos W/D */}
          <div className="grid grid-cols-1 gap-3 px-[var(--space-card)] py-5 sm:grid-cols-[minmax(0,260px)_1fr] sm:items-center sm:gap-6">
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Pesos do índice combinado (W / D)
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Equilíbrio entre Tarefas Semanais (Weekly) e Hábitos Diários (Daily).
              </p>
            </div>
            <div className="grid max-w-md grid-cols-2 gap-2 sm:grid-cols-4">
              {WEIGHT_PRESETS.map((preset) => {
                const active =
                  performancePrefs.weeklyWeight === preset.weekly &&
                  performancePrefs.dailyWeight === preset.daily;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      updatePerformancePrefs({
                        weeklyWeight: preset.weekly,
                        dailyWeight: preset.daily,
                      })
                    }
                    className={cn(
                      'flex h-10 cursor-pointer items-center justify-center rounded-xl border px-2.5 font-mono text-xs font-medium transition-colors',
                      active
                        ? 'border-[#111827] bg-[#111827] text-white dark:border-cyan-500 dark:bg-cyan-500 dark:text-slate-950'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      <PaymentMethodsAndTemplates />
    </div>
  );
}
