'use client';

import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  EyeOff,
  Flame,
  ReceiptText,
  RotateCcw,
  SlidersHorizontal,
  Target,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { CoachInsightsCard } from '@/components/CoachInsightsCard';
import { QuickOnboardingCard } from '@/components/dashboard/QuickOnboardingCard';
import { MonthSelector } from '@/components/finance/MonthSelector';
import { OverviewMetricsPanel } from '@/components/metrics/RouteMetrics';
import { UpgradeNotice } from '@/components/plans/FeatureGate';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageContainer } from '@/components/ui/PageContainer';
import { OverviewPageSkeleton } from '@/components/ui/PageSkeletons';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/Table';
import { useLifeOs } from '@/context/LifeOsContext';
import {
  calculateAnnualEvolution,
  calculateBudgetHealth,
  calculateCategoryAllocation,
  calculateConsolidatedFinancialGoals,
  calculateMonthComparison,
  calculatePaymentMethodBreakdown,
  calculatePeriodAdherenceSnapshots,
  calculatePerformanceGoalPercent,
  getPreviousMonthKey,
} from '@/lib/calculations';
import { cn } from '@/lib/cn';
import { generateCoachInsights } from '@/lib/coachInsights';
import { getTodayInTimezone } from '@/lib/dateUtils';
import { calculateDueAlerts } from '@/lib/dueAlerts';
import { formatBRL, formatDateBR, formatPercent } from '@/lib/format';
import { formatPaymentMethodDisplay } from '@/lib/paymentMethods';
import { calculateRoutineRouteMetrics } from '@/lib/metrics';
import { getMonthRecord, parseMonthKey } from '@/lib/months';
import { calculateRoutineConsistencyStreak } from '@/lib/routineHistory';
import { DEFAULT_CATEGORY_COLORS } from '@/types/dashboard';
import { CustomizeDashboardDrawer } from './CustomizeDashboardDrawer';
import {
  AnnualEvolutionWidget,
  BudgetHealthWidget,
  CategoryAllocationWidget,
  PaymentMethodsWidget,
} from './DashboardWidgets';

interface RecentTransactionRow {
  id: string;
  kind: 'INCOME' | 'EXPENSE';
  description: string;
  category: string;
  date: string;
  paymentMethod: string;
  status: 'PAGO' | 'PENDENTE';
  amount: number;
}

export function ConfigurableDashboard() {
  const {
    financeData,
    routineData,
    selectedMonthKey,
    setSelectedMonthKey,
    dashboardConfig,
    performancePrefs,
    updatePerformancePrefs,
    toggleDashboardWidget,
    changeDashboardChartType,
    resetDashboard,
    entitlements,
    weekStartDate,
    accountProfile,
    isHydrated,
  } = useLifeOs();
  const hasFinance = entitlements.can('finance');

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  if (!isHydrated) {
    return <OverviewPageSkeleton />;
  }

  const currentRecord = getMonthRecord(financeData, selectedMonthKey);
  const selectedYear = parseMonthKey(selectedMonthKey).year;
  const prevKey = getPreviousMonthKey(selectedMonthKey);
  const previousRecord = financeData.months[prevKey] ?? null;

  const comparison = calculateMonthComparison(currentRecord, previousRecord);
  const budgetHealth = calculateBudgetHealth(comparison.current);
  const paymentSlices = calculatePaymentMethodBreakdown(currentRecord.expenses);
  const categoryAllocation = calculateCategoryAllocation(currentRecord.expenses).map((item) => ({
    ...item,
    color:
      dashboardConfig.categoryColors?.[item.category] ??
      DEFAULT_CATEGORY_COLORS[item.category] ??
      item.color,
  }));
  const annualEvolution = calculateAnnualEvolution(financeData, selectedYear);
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
    : {
        budgetHealth: false,
        paymentMethods: false,
        categoryAllocation: false,
        annualEvolution: false,
      };
  const anyWidgetVisible =
    dashboardConfig.widgets.budgetHealth ||
    dashboardConfig.widgets.paymentMethods ||
    dashboardConfig.widgets.categoryAllocation ||
    dashboardConfig.widgets.annualEvolution;

  const alertWindowDays = performancePrefs.dueAlertDays ?? 3;
  const dueAlerts =
    hasFinance && isHydrated
      ? calculateDueAlerts(
          currentRecord.expenses,
          getTodayInTimezone(accountProfile.timezone),
          alertWindowDays,
        )
      : null;

  const routineMetrics = calculateRoutineRouteMetrics(routineData);
  const routineStreak = calculateRoutineConsistencyStreak(routineData, weekStartDate);

  const recentTransactions: RecentTransactionRow[] = [
    ...currentRecord.incomes.map((item) => ({
      id: `inc-${item.id}`,
      kind: 'INCOME' as const,
      description: item.description,
      category: item.category,
      date: item.date,
      paymentMethod: formatPaymentMethodDisplay(item.paymentMethod, item.notes),
      status: item.status,
      amount: item.amount,
    })),
    ...currentRecord.expenses.map((item) => ({
      id: `exp-${item.id}`,
      kind: 'EXPENSE' as const,
      description: item.description,
      category: item.category,
      date: item.dueDate,
      paymentMethod: formatPaymentMethodDisplay(item.paymentMethod, item.notes),
      status: item.status,
      amount: item.amount,
    })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);

  const showPrimaryChartRow = widgets.annualEvolution || widgets.budgetHealth;
  const showSecondaryChartRow = widgets.paymentMethods || widgets.categoryAllocation;

  const totalMonthTransactions =
    currentRecord.incomes.length + currentRecord.expenses.length;
  const hasFirstFinanceEntry =
    currentRecord.incomes.length > 0 || currentRecord.expenses.some((e) => e.isFixed);
  const hasWeeklyTemplateOrTasks = routineData.weeklyTasks.length > 0;
  const allOnboardingDone =
    performancePrefs.monthlySavingsTarget > 0 &&
    hasFirstFinanceEntry &&
    hasWeeklyTemplateOrTasks;
  const showOnboardingCard =
    !performancePrefs.onboardingDismissed &&
    !allOnboardingDone &&
    (totalMonthTransactions <= 3 || !hasFirstFinanceEntry || !hasWeeklyTemplateOrTasks);

  const isEn = accountProfile.language === 'en';

  return (
    <PageContainer>
      <MonthSelector
        showEmptyHint={false}
        actions={
          <Button
            variant="secondary"
            size="sm"
            className="w-full justify-center sm:w-auto"
            onClick={() => setIsDrawerOpen(true)}
            icon={<SlidersHorizontal className="h-3.5 w-3.5" />}
          >
            {isEn ? 'Customize' : 'Personalizar'}
          </Button>
        }
      />

      {showOnboardingCard && (
        <QuickOnboardingCard
          monthlySavingsTarget={performancePrefs.monthlySavingsTarget}
          hasFirstFinanceEntry={hasFirstFinanceEntry}
          hasWeeklyTemplateOrTasks={routineData.weeklyTasks.length > 0}
          onSetMonthlySavingsTarget={(val) =>
            updatePerformancePrefs({ monthlySavingsTarget: val })
          }
          onDismiss={() => updatePerformancePrefs({ onboardingDismissed: true })}
        />
      )}

      <OverviewMetricsPanel />

      {dueAlerts && (dueAlerts.overdue.length > 0 || dueAlerts.dueSoon.length > 0) && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/8 px-5 py-3.5 text-xs"
        >
          <div className="flex flex-wrap items-center gap-4">
            {dueAlerts.overdue.length > 0 && (
              <span className="inline-flex items-center gap-1.5 font-medium text-rose-700 dark:text-rose-300">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {dueAlerts.overdue.length}{' '}
                {dueAlerts.overdue.length === 1 ? 'conta vencida' : 'contas vencidas'} (
                {formatBRL(dueAlerts.overdueTotal)})
              </span>
            )}
            {dueAlerts.dueSoon.length > 0 && (
              <span className="inline-flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-300">
                <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                {dueAlerts.dueSoon.length}{' '}
                {dueAlerts.dueSoon.length === 1
                  ? `conta vence em até ${alertWindowDays} dias`
                  : `contas vencem em até ${alertWindowDays} dias`}{' '}
                ({formatBRL(dueAlerts.dueSoonTotal)})
              </span>
            )}
          </div>
          <Link
            href="/finances"
            className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)] hover:underline"
          >
            Ver em Financeiro
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      )}

      {!hasFinance && (
        <section className="space-y-5">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-muted)]">
                  Aderência da Semana
                </span>
                <CheckCircle2
                  className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {formatPercent(adherence.combinedIndex)}
              </p>
              <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                Hábitos {formatPercent(adherence.dailyPercent)} · Tarefas{' '}
                {formatPercent(adherence.weeklyPercent)} (meta{' '}
                {performancePrefs.consistencyTargetPercent}%)
              </p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-muted)]">
                  Sequência &amp; Constância
                </span>
                <Flame
                  className="h-4 w-4 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {routineMetrics.bestStreak}{' '}
                {routineMetrics.bestStreak === 1 ? 'dia' : 'dias'}
              </p>
              <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                {routineStreak.consecutiveWeeks} sem. seguidas ≥60% ·{' '}
                {routineMetrics.habitsOnTarget}/{routineMetrics.habitsTotal} hábitos no alvo
              </p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-muted)]">
                  Metas de Performance
                </span>
                <Target
                  className="h-4 w-4 text-cyan-600 dark:text-cyan-400"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {routineData.performanceGoals.length} ativas
              </p>
              <div className="mt-2 flex flex-wrap gap-3 text-xs font-medium">
                <Link
                  href="/routine"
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
            <Card>
              <CardHeader title="Progresso das Metas de Performance" />
              <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {routineData.performanceGoals.slice(0, 6).map((goal) => {
                  const pct = calculatePerformanceGoalPercent(
                    goal.currentValue,
                    goal.targetValue,
                  );
                  return (
                    <div key={goal.id} className="rounded-xl bg-[var(--bg-elevated)] p-4 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold text-[var(--text-primary)]">
                          {goal.title}
                        </span>
                        <span className="shrink-0 font-mono font-semibold text-cyan-700 dark:text-cyan-400">
                          {formatPercent(pct)}
                        </span>
                      </div>
                      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                        <div
                          className="h-full rounded-full bg-cyan-500"
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                      <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                        {goal.currentValue} / {goal.targetValue} {goal.unit}
                      </p>
                    </div>
                  );
                })}
              </CardContent>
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
                <Button
                  variant="primary"
                  onClick={() => setIsDrawerOpen(true)}
                  icon={<SlidersHorizontal className="h-4 w-4" />}
                >
                  Personalizar
                </Button>
                <Button
                  variant="outline"
                  onClick={resetDashboard}
                  icon={<RotateCcw className="h-4 w-4" />}
                >
                  Restaurar padrão
                </Button>
              </div>
            }
          />
        </Card>
      )}

      {/* Bento Row 2: Gráfico de barras anual + Saúde do orçamento */}
      {showPrimaryChartRow && (
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6">
          {widgets.annualEvolution && (
            <AnnualEvolutionWidget
              className={widgets.budgetHealth ? 'lg:col-span-7' : 'lg:col-span-12'}
              year={selectedYear}
              points={annualEvolution}
              selectedMonthKey={selectedMonthKey}
              chartType={dashboardConfig.chartTypes.annualEvolution}
              seriesColors={dashboardConfig.seriesColors}
              onChangeChartType={(next) =>
                changeDashboardChartType('annualEvolution', next)
              }
              onSelectMonth={setSelectedMonthKey}
            />
          )}

          {widgets.budgetHealth && (
            <BudgetHealthWidget
              className={widgets.annualEvolution ? 'lg:col-span-5' : 'lg:col-span-12'}
              health={budgetHealth}
              chartType={dashboardConfig.chartTypes.budgetHealth}
              seriesColors={dashboardConfig.seriesColors}
              onChangeChartType={(next) =>
                changeDashboardChartType('budgetHealth', next)
              }
            />
          )}
        </section>
      )}

      {/* Bento Row 3: Meios de pagamento + Alocação por categorias */}
      {showSecondaryChartRow && (
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6">
          {widgets.paymentMethods && (
            <PaymentMethodsWidget
              className={widgets.categoryAllocation ? 'lg:col-span-5' : 'lg:col-span-12'}
              slices={paymentSlices}
              totalExpenses={comparison.current.totalExpenses}
              chartType={dashboardConfig.chartTypes.paymentMethods}
              onChangeChartType={(next) =>
                changeDashboardChartType('paymentMethods', next)
              }
            />
          )}

          {widgets.categoryAllocation && (
            <CategoryAllocationWidget
              className={widgets.paymentMethods ? 'lg:col-span-7' : 'lg:col-span-12'}
              categories={categoryAllocation}
              totalExpenses={comparison.current.totalExpenses}
              chartType={dashboardConfig.chartTypes.categoryAllocation}
              onChangeChartType={(next) =>
                changeDashboardChartType('categoryAllocation', next)
              }
            />
          )}
        </section>
      )}

      {/* Bento Row 4: Lançamentos recentes (Tabela limpa) */}
      {hasFinance && (
        <Card>
          <CardHeader
            icon={<ReceiptText />}
            title={isEn ? 'Recent transactions' : 'Lançamentos recentes'}
            description={
              isEn
                ? 'Latest financial entries recorded in this period'
                : 'Últimas movimentações registradas no período'
            }
            actions={
              <Link
                href="/finances"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                {isEn ? 'View all' : 'Ver todos'}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            }
          />
          {recentTransactions.length === 0 ? (
            <CardContent>
              <EmptyState
                compact
                icon={<ReceiptText />}
                title={
                  isEn
                    ? 'No transactions recorded this month'
                    : 'Nenhum lançamento registrado neste mês'
                }
                description={
                  isEn
                    ? 'Use Quick Add or open Finance to add income and expenses.'
                    : 'Use o botão + Rápido ou acesse Financeiro para adicionar entradas e despesas.'
                }
              />
            </CardContent>
          ) : (
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>{isEn ? 'Description' : 'Descrição'}</TableHead>
                    <TableHead className="hidden sm:table-cell">
                      {isEn ? 'Payment' : 'Pagamento'}
                    </TableHead>
                    <TableHead className="hidden md:table-cell">
                      {isEn ? 'Date' : 'Data'}
                    </TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">{isEn ? 'Amount' : 'Valor'}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentTransactions.map((tx) => {
                    const isIncome = tx.kind === 'INCOME';
                    return (
                      <TableRow key={tx.id}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <span
                              className={cn(
                                'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl',
                                isIncome
                                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]',
                              )}
                            >
                              {isIncome ? (
                                <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
                              ) : (
                                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                                {tx.description}
                              </p>
                              <p className="truncate text-xs text-[var(--text-muted)]">
                                {tx.category}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="hidden text-xs text-[var(--text-secondary)] sm:table-cell">
                          {tx.paymentMethod}
                        </TableCell>
                        <TableCell className="hidden font-mono text-xs text-[var(--text-muted)] md:table-cell">
                          {formatDateBR(tx.date)}
                        </TableCell>
                        <TableCell>
                          <Badge tone={tx.status === 'PAGO' ? 'emerald' : 'amber'}>
                            {tx.status === 'PAGO'
                              ? isIncome
                                ? 'Recebido'
                                : 'Pago'
                              : 'Pendente'}
                          </Badge>
                        </TableCell>
                        <TableCell
                          className={cn(
                            'text-right font-mono text-sm font-medium whitespace-nowrap',
                            isIncome
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-[var(--text-primary)]',
                          )}
                        >
                          {isIncome ? '+' : '-'} {formatBRL(tx.amount)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          )}
        </Card>
      )}

      <CoachInsightsCard insights={coachInsights} />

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
