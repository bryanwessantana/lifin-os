'use client';

import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  EyeOff,
  Flame,
  RotateCcw,
  SlidersHorizontal,
  Target,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { CoachInsightsCard } from '@/components/CoachInsightsCard';
import { MonthSelector } from '@/components/finance/MonthSelector';
import { OverviewMetricsPanel } from '@/components/metrics/RouteMetrics';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { UpgradeNotice } from '@/components/plans/FeatureGate';
import { PageContainer } from '@/components/ui/PageContainer';
import { useLifeOs } from '@/context/LifeOsContext';
import {
  calculateAnnualEvolution,
  calculateBudgetHealth,
  calculateCategoryAllocation,
  calculateConsolidatedFinancialGoals,
  calculateGoalsMonthAndTotal,
  calculateMonthComparison,
  calculatePaymentMethodBreakdown,
  calculatePeriodAdherenceSnapshots,
  calculatePerformanceGoalPercent,
  getPreviousMonthKey,
} from '@/lib/calculations';
import { generateCoachInsights } from '@/lib/coachInsights';
import { getTodayInTimezone } from '@/lib/dateUtils';
import { calculateDueAlerts } from '@/lib/dueAlerts';
import { formatBRL, formatPercent } from '@/lib/format';
import { calculateRoutineRouteMetrics } from '@/lib/metrics';
import { getMonthRecord, parseMonthKey } from '@/lib/months';
import { calculateRoutineConsistencyStreak } from '@/lib/routineHistory';
import { CustomizeDashboardDrawer } from './CustomizeDashboardDrawer';
import {
  AnnualEvolutionWidget,
  BudgetHealthWidget,
  CategoryAllocationWidget,
  KpiComparisonWidget,
  PaymentMethodsWidget,
} from './DashboardWidgets';

export function ConfigurableDashboard() {
  const {
    financeData,
    routineData,
    selectedMonthKey,
    setSelectedMonthKey,
    dashboardConfig,
    performancePrefs,
    toggleDashboardWidget,
    changeDashboardChartType,
    resetDashboard,
    resetFinance,
    entitlements,
    weekStartDate,
    accountProfile,
    isHydrated,
  } = useLifeOs();
  const hasFinance = entitlements.can('finance');

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const currentRecord = getMonthRecord(financeData, selectedMonthKey);
  const selectedYear = parseMonthKey(selectedMonthKey).year;
  const prevKey = getPreviousMonthKey(selectedMonthKey);
  const previousRecord = financeData.months[prevKey] ?? null;

  const comparison = calculateMonthComparison(currentRecord, previousRecord);
  const budgetHealth = calculateBudgetHealth(comparison.current);
  const paymentSlices = calculatePaymentMethodBreakdown(currentRecord.expenses);
  const categoryAllocation = calculateCategoryAllocation(currentRecord.expenses);
  const annualEvolution = calculateAnnualEvolution(financeData, selectedYear);
  const goalsSummary = calculateGoalsMonthAndTotal(
    financeData.goals,
    selectedMonthKey,
  );
  const consolidatedGoals = calculateConsolidatedFinancialGoals(
    financeData.goals,
    currentRecord,
    performancePrefs.monthlySavingsTarget,
  );
  const adherence = calculatePeriodAdherenceSnapshots(routineData, {
    weekly: performancePrefs.weeklyWeight,
    daily: performancePrefs.dailyWeight,
  });

  const coachInsights = generateCoachInsights({
    monthLabel: currentRecord.label,
    comparison,
    consolidatedGoals,
    adherence,
    consistencyTarget: performancePrefs.consistencyTargetPercent,
  });

  // Todos os widgets do painel são financeiros: fora do plano, viram um aviso de upgrade
  const widgets = hasFinance
    ? dashboardConfig.widgets
    : { kpis: false, budgetHealth: false, paymentMethods: false, categoryAllocation: false, annualEvolution: false };
  const anyWidgetVisible = Object.values(dashboardConfig.widgets).some(Boolean);

  const dueAlerts =
    hasFinance && isHydrated
      ? calculateDueAlerts(
          currentRecord.expenses,
          getTodayInTimezone(accountProfile.timezone),
          3,
        )
      : null;

  const routineMetrics = calculateRoutineRouteMetrics(routineData);
  const routineStreak = calculateRoutineConsistencyStreak(
    routineData,
    weekStartDate,
  );

  return (
    <PageContainer>
      <MonthSelector
        onResetData={resetFinance}
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setIsDrawerOpen(true)}
            icon={<SlidersHorizontal className="h-4 w-4" />}
          >
            <span className="hidden sm:inline">Personalizar</span>
          </Button>
        }
      />

      <OverviewMetricsPanel />

      {dueAlerts &&
        (dueAlerts.overdue.length > 0 || dueAlerts.dueSoon.length > 0) && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs"
          >
            <div className="flex flex-wrap items-center gap-3">
              {dueAlerts.overdue.length > 0 && (
                <span className="inline-flex items-center gap-1.5 font-semibold text-rose-700 dark:text-rose-300">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {dueAlerts.overdue.length}{' '}
                  {dueAlerts.overdue.length === 1 ? 'conta vencida' : 'contas vencidas'} (
                  {formatBRL(dueAlerts.overdueTotal)})
                </span>
              )}
              {dueAlerts.dueSoon.length > 0 && (
                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300">
                  <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {dueAlerts.dueSoon.length}{' '}
                  {dueAlerts.dueSoon.length === 1
                    ? 'conta vence em até 3 dias'
                    : 'contas vencem em até 3 dias'}{' '}
                  ({formatBRL(dueAlerts.dueSoonTotal)})
                </span>
              )}
            </div>
            <Link
              href="/financeiro"
              className="font-semibold text-cyan-700 hover:underline dark:text-cyan-300"
            >
              Ver em Financeiro →
            </Link>
          </div>
        )}

      {!hasFinance && (
        <section className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Card className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Aderência da Semana
                </span>
                <CheckCircle2
                  className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                {formatPercent(adherence.combinedIndex)}
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Hábitos {formatPercent(adherence.dailyPercent)} · Tarefas{' '}
                {formatPercent(adherence.weeklyPercent)} (meta{' '}
                {performancePrefs.consistencyTargetPercent}%)
              </p>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Sequência &amp; Constância
                </span>
                <Flame
                  className="h-4 w-4 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                {routineMetrics.bestStreak}{' '}
                {routineMetrics.bestStreak === 1 ? 'dia' : 'dias'}
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {routineStreak.consecutiveWeeks} sem. seguidas ≥60% ·{' '}
                {routineMetrics.habitsOnTarget}/{routineMetrics.habitsTotal}{' '}
                hábitos no alvo
              </p>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Metas de Performance
                </span>
                <Target
                  className="h-4 w-4 text-cyan-600 dark:text-cyan-400"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                {routineData.performanceGoals.length} ativas
              </p>
              <div className="mt-2 flex flex-wrap gap-3 text-xs font-semibold">
                <Link
                  href="/rotina"
                  className="text-emerald-600 hover:underline dark:text-emerald-400"
                >
                  Abrir Rotina →
                </Link>
                <Link
                  href="/performance"
                  className="text-cyan-600 hover:underline dark:text-cyan-400"
                >
                  Ver Performance →
                </Link>
              </div>
            </Card>
          </div>

          {routineData.performanceGoals.length > 0 && (
            <Card className="p-4">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Progresso das Metas de Performance
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {routineData.performanceGoals.slice(0, 6).map((goal) => {
                  const pct = calculatePerformanceGoalPercent(
                    goal.currentValue,
                    goal.targetValue,
                  );
                  return (
                    <div
                      key={goal.id}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold text-[var(--text-primary)]">
                          {goal.title}
                        </span>
                        <span className="shrink-0 font-mono font-semibold text-cyan-600 dark:text-cyan-400">
                          {formatPercent(pct)}
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                        <div
                          className="h-full rounded-full bg-cyan-500"
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                      <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
                        {goal.currentValue} / {goal.targetValue} {goal.unit}
                      </p>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          <UpgradeNotice feature="finance" compact />
        </section>
      )}

      {hasFinance && !anyWidgetVisible && (
        <Card>
          <EmptyState
            icon={<EyeOff />}
            title="Todos os widgets estão ocultos"
            description="Escolha o que mostrar no painel ou volte ao layout padrão."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="primary" onClick={() => setIsDrawerOpen(true)} icon={<SlidersHorizontal className="h-4 w-4" />}>
                  Personalizar
                </Button>
                <Button variant="outline" onClick={resetDashboard} icon={<RotateCcw className="h-4 w-4" />}>
                  Restaurar padrão
                </Button>
              </div>
            }
          />
        </Card>
      )}

      {widgets.kpis && (
        <KpiComparisonWidget
          comparison={comparison}
          goalsSummary={goalsSummary}
          paymentSlices={paymentSlices}
        />
      )}

      <CoachInsightsCard insights={coachInsights} />

      {(widgets.budgetHealth ||
        widgets.paymentMethods) && (
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:gap-6">
          {widgets.budgetHealth && (
            <BudgetHealthWidget
              health={budgetHealth}
              chartType={dashboardConfig.chartTypes.budgetHealth}
              onChangeChartType={(next) =>
                changeDashboardChartType('budgetHealth', next)
              }
            />
          )}

          {widgets.paymentMethods && (
            <PaymentMethodsWidget
              slices={paymentSlices}
              totalExpenses={comparison.current.totalExpenses}
              chartType={dashboardConfig.chartTypes.paymentMethods}
              onChangeChartType={(next) =>
                changeDashboardChartType('paymentMethods', next)
              }
            />
          )}
        </section>
      )}

      {widgets.categoryAllocation && (
        <CategoryAllocationWidget
          categories={categoryAllocation}
          totalExpenses={comparison.current.totalExpenses}
          chartType={dashboardConfig.chartTypes.categoryAllocation}
          onChangeChartType={(next) =>
            changeDashboardChartType('categoryAllocation', next)
          }
        />
      )}

      {widgets.annualEvolution && (
        <AnnualEvolutionWidget
          year={selectedYear}
          points={annualEvolution}
          selectedMonthKey={selectedMonthKey}
          chartType={dashboardConfig.chartTypes.annualEvolution}
          onChangeChartType={(next) =>
            changeDashboardChartType('annualEvolution', next)
          }
          onSelectMonth={setSelectedMonthKey}
        />
      )}

      <CustomizeDashboardDrawer
        isOpen={isDrawerOpen}
        config={dashboardConfig}
        onClose={() => setIsDrawerOpen(false)}
        onToggleWidget={toggleDashboardWidget}
        onChangeChartType={changeDashboardChartType}
        onResetLayout={resetDashboard}
      />
    </PageContainer>
  );
}
