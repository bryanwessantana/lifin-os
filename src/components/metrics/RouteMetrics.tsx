'use client';

import {
  Activity,
  CalendarClock,
  CalendarRange,
  CheckCircle2,
  Clock,
  Database,
  Flame,
  Gauge,
  Hourglass,
  Layers,
  PiggyBank,
  PlugZap,
  Receipt,
  Rocket,
  ShieldCheck,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { MetricsPanel, StatTile } from '@/components/ui/StatTile';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import type { SafeIntegrationConnectionDto } from '@/lib/server/integrationsHelper';
import {
  calculateConsolidatedFinancialGoals,
  calculateGoalsMonthAndTotal,
  calculateMonthComparison,
  calculatePaymentMethodBreakdown,
  calculatePeriodAdherenceSnapshots,
  getPreviousMonthKey,
} from '@/lib/calculations';
import {
  formatBRL,
  formatDateTimeBR,
  formatNumberBR,
  formatPercent,
  formatSignedBRL,
} from '@/lib/format';
import {
  calculateFinanceRouteMetrics,
  calculatePerformanceRouteMetrics,
  calculateRoutineRouteMetrics,
  estimateStorageUsage,
  formatBytes,
} from '@/lib/metrics';
import { compareMonthKeys, getMonthDataStatus, getMonthLabel, getMonthRecord } from '@/lib/months';
import { calculateRoutineConsistencyStreak } from '@/lib/routineHistory';
import { AUTH_PROVIDERS } from '@/lib/authProviders';
import { INTEGRATIONS } from '@/lib/oauth';
import { readLocalStorageEntries } from '@/lib/storage';
import { useClientValue } from '@/lib/useClientValue';
import { getWorkspaceCopy } from '@/lib/workspaceLabels';
import type { MonthKey } from '@/types/finance';

/* ------------------------------- Visão Geral ------------------------------- */

export function OverviewMetricsPanel() {
  const {
    financeData,
    routineData,
    selectedMonthKey,
    performancePrefs,
    entitlements,
    accountProfile,
  } = useLifeOs();
  const isEn = accountProfile.language === 'en';
  const showFinance = entitlements.can('finance');
  const showRoutine = entitlements.can('routine');
  const showGoals = showFinance && entitlements.can('goals');
  const record = getMonthRecord(financeData, selectedMonthKey);
  const prevKey = getPreviousMonthKey(selectedMonthKey);
  const previousRecord = financeData.months[prevKey] ?? null;
  const comparison = calculateMonthComparison(record, previousRecord);
  const fin = calculateFinanceRouteMetrics(record);
  const goalsSummary = calculateGoalsMonthAndTotal(financeData.goals, selectedMonthKey);
  const adherence = calculatePeriodAdherenceSnapshots(routineData, {
    weekly: performancePrefs.weeklyWeight,
    daily: performancePrefs.dailyWeight,
  });
  const goals = calculateConsolidatedFinancialGoals(
    financeData.goals,
    record,
    performancePrefs.monthlySavingsTarget,
  );
  const plannedAhead = (Object.keys(financeData.months) as MonthKey[]).filter(
    (k) => compareMonthKeys(k, selectedMonthKey) > 0 && getMonthDataStatus(financeData, k) !== 'empty',
  ).length;

  if (!showFinance) {
    return (
      <MetricsPanel title={isEn ? 'Month overview' : 'Panorama do mês'} icon={<Gauge />}>
        {showRoutine && (
          <StatTile
            featured
            label={isEn ? 'Routine index' : 'Índice da rotina'}
            icon={<Activity />}
            tone={adherence.combinedIndex >= performancePrefs.consistencyTargetPercent ? 'emerald' : 'cyan'}
            value={formatPercent(adherence.combinedIndex)}
            progress={adherence.combinedIndex}
            hint={
              isEn
                ? `Consistency target ${performancePrefs.consistencyTargetPercent}%`
                : `Meta de constância ${performancePrefs.consistencyTargetPercent}%`
            }
          />
        )}
      </MetricsPanel>
    );
  }

  return (
    <section
      aria-label={isEn ? 'Month overview' : 'Panorama do mês'}
      className="space-y-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="flex items-center gap-2">
          <Gauge className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {isEn ? 'Month overview' : 'Panorama do mês'}
          </h2>
        </div>
      </div>

      {/* Bento Row 1: 1 Featured Highlight Card + 4 Neutral Summary Cards */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <StatTile
          featured
          className="lg:col-span-5"
          label={isEn ? 'Monthly surplus' : 'Sobra do mês'}
          icon={<PiggyBank />}
          tone={fin.savingsRate >= 20 ? 'emerald' : fin.savingsRate >= 0 ? 'amber' : 'rose'}
          value={formatBRL(fin.surplus)}
          progress={Math.max(0, fin.savingsRate)}
          hint={
            comparison.previous ? (
              <>
                {isEn ? 'Savings rate' : 'Taxa de poupança'} {formatPercent(fin.savingsRate)} ·{' '}
                <span
                  className={
                    comparison.surplusDiff >= 0 ? 'font-medium text-emerald-400' : 'font-medium text-rose-400'
                  }
                >
                  {formatSignedBRL(comparison.surplusDiff)}
                  {comparison.surplusDiffPercent !== null
                    ? ` (${comparison.surplusDiffPercent >= 0 ? '+' : ''}${formatPercent(comparison.surplusDiffPercent)})`
                    : ''}{' '}
                  {isEn ? 'vs. prev. mo.' : 'vs. mês ant.'}
                </span>
              </>
            ) : isEn ? (
              `Savings rate ${formatPercent(fin.savingsRate)} · ${formatPercent(fin.paidPercent)} paid`
            ) : (
              `Taxa de poupança de ${formatPercent(fin.savingsRate)} · ${formatPercent(fin.paidPercent)} pago`
            )
          }
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
          <StatTile
            label={isEn ? 'Monthly income' : 'Entradas do mês'}
            icon={<TrendingUp />}
            tone="emerald"
            value={formatBRL(fin.totalIncomes)}
            hint={
              comparison.previous ? (
                <span
                  className={
                    comparison.incomesDiff >= 0
                      ? 'font-medium text-emerald-600 dark:text-emerald-400'
                      : 'font-medium text-amber-600 dark:text-amber-400'
                  }
                >
                  {formatSignedBRL(comparison.incomesDiff)}{' '}
                  {isEn ? 'vs. prev. mo.' : 'vs. mês ant.'}
                </span>
              ) : isEn ? (
                'First month in series'
              ) : (
                'Primeiro mês da série'
              )
            }
          />

          <StatTile
            label={isEn ? 'Monthly expenses' : 'Saídas do mês'}
            icon={<Wallet />}
            tone="rose"
            value={formatBRL(fin.totalExpenses)}
            hint={
              comparison.previous ? (
                <span
                  className={
                    comparison.expensesDiff <= 0
                      ? 'font-medium text-emerald-600 dark:text-emerald-400'
                      : 'font-medium text-rose-600 dark:text-rose-400'
                  }
                >
                  {formatSignedBRL(comparison.expensesDiff)}{' '}
                  {isEn ? 'vs. prev. mo.' : 'vs. mês ant.'}
                </span>
              ) : isEn ? (
                `Unplanned: ${formatBRL(comparison.current.unplannedExpenses)}`
              ) : (
                `Não plan.: ${formatBRL(comparison.current.unplannedExpenses)}`
              )
            }
          />

          <StatTile
            label={isEn ? 'Pending bills' : 'Contas pendentes'}
            icon={<Receipt />}
            tone={fin.pendingCount > 0 ? 'amber' : 'emerald'}
            value={formatBRL(fin.pendingAmount)}
            progress={fin.paidPercent}
            hint={
              isEn
                ? `${fin.pendingCount} ${fin.pendingCount === 1 ? 'bill' : 'bills'} open · ${formatPercent(fin.paidPercent)} paid`
                : `${fin.pendingCount} ${fin.pendingCount === 1 ? 'conta' : 'contas'} em aberto · ${formatPercent(fin.paidPercent)} pago`
            }
          />

          {showRoutine ? (
            <StatTile
              label={isEn ? 'Routine index' : 'Índice da rotina'}
              icon={<Activity />}
              tone={
                adherence.combinedIndex >= performancePrefs.consistencyTargetPercent
                  ? 'emerald'
                  : 'cyan'
              }
              value={formatPercent(adherence.combinedIndex)}
              progress={adherence.combinedIndex}
              hint={
                isEn
                  ? `Consistency target ${performancePrefs.consistencyTargetPercent}%`
                  : `Meta de constância ${performancePrefs.consistencyTargetPercent}%`
              }
            />
          ) : showGoals ? (
            <StatTile
              label={isEn ? 'Accumulated in goals' : 'Acumulado em metas'}
              icon={<Target />}
              tone="cyan"
              value={formatBRL(goals.totalAchieved)}
              hint={
                isEn
                  ? `This month: ${formatSignedBRL(goalsSummary.reservedInMonth)} · Target: ${formatBRL(goals.totalPlanned)}`
                  : `No mês: ${formatSignedBRL(goalsSummary.reservedInMonth)} · Alvo: ${formatBRL(goals.totalPlanned)}`
              }
            />
          ) : (
            <StatTile
              label={isEn ? 'Paid this month' : 'Pago no mês'}
              icon={<CheckCircle2 />}
              tone="cyan"
              value={formatPercent(fin.paidPercent)}
              progress={fin.paidPercent}
              hint={
                isEn
                  ? `${formatBRL(fin.paidAmount)} of ${formatBRL(fin.totalExpenses)}`
                  : `${formatBRL(fin.paidAmount)} de ${formatBRL(fin.totalExpenses)}`
              }
            />
          )}
        </div>
      </div>

      {/* Secondary Bento Row */}
      <div className="grid grid-cols-2 gap-3 sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none">
        {showRoutine && showGoals && (
          <StatTile
            compact
            label={isEn ? 'Accumulated in goals' : 'Acumulado em metas'}
            icon={<PiggyBank />}
            tone="cyan"
            value={formatBRL(goals.totalAchieved)}
            hint={
              <>
                {isEn ? 'This month:' : 'No mês:'}{' '}
                <span
                  className={
                    goalsSummary.reservedInMonth >= 0
                      ? 'font-medium text-emerald-600 dark:text-emerald-400'
                      : 'font-medium text-amber-600 dark:text-amber-400'
                  }
                >
                  {formatSignedBRL(goalsSummary.reservedInMonth)}
                </span>{' '}
                · {isEn ? 'Target:' : 'Alvo:'} {formatBRL(goals.totalPlanned)}
              </>
            }
          />
        )}

        {showGoals && (
          <StatTile
            compact
            label={isEn ? 'Goals reached' : 'Metas atingidas'}
            icon={<Target />}
            tone="violet"
            value={`${goals.metCount}/${goals.goalRows.length}`}
            progress={goals.overallPercent}
            hint={
              isEn
                ? `${formatPercent(goals.overallPercent)} of target`
                : `${formatPercent(goals.overallPercent)} do planejado`
            }
          />
        )}

        <StatTile
          compact
          className="last:odd:col-span-2 sm:last:odd:col-span-1"
          label={isEn ? 'Months ahead' : 'Meses à frente'}
          icon={<CalendarRange />}
          tone="neutral"
          value={plannedAhead}
          hint={
            plannedAhead > 0
              ? isEn
                ? 'Planned after this month'
                : 'Planejados após este mês'
              : isEn
                ? 'No future months planned'
                : 'Nenhum mês futuro planejado'
          }
        />
      </div>
    </section>
  );
}

/* -------------------------------- Financeiro ------------------------------- */

export function FinanceMetricsPanel() {
  const { financeData, selectedMonthKey } = useLifeOs();
  const record = getMonthRecord(financeData, selectedMonthKey);
  const prevKey = getPreviousMonthKey(selectedMonthKey);
  const previousRecord = financeData.months[prevKey] ?? null;
  const comparison = calculateMonthComparison(record, previousRecord);
  const m = calculateFinanceRouteMetrics(record);
  const paymentSlices = calculatePaymentMethodBreakdown(record.expenses);

  return (
    <section aria-label="Métricas financeiras" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wallet className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Métricas financeiras
          </h2>
        </div>
      </div>

      {/* Linha Principal: 4 KPIs essenciais (Sobra líquida em destaque) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          featured
          label="Sobra líquida"
          icon={<PiggyBank />}
          tone={m.surplus >= 0 ? 'emerald' : 'rose'}
          value={formatBRL(m.surplus)}
          hint={
            comparison.previous ? (
              <span
                className={
                  comparison.surplusDiff >= 0
                    ? 'font-medium text-emerald-400'
                    : 'font-medium text-rose-400'
                }
              >
                {formatSignedBRL(comparison.surplusDiff)}
                {comparison.surplusDiffPercent !== null
                  ? ` (${comparison.surplusDiffPercent >= 0 ? '+' : ''}${formatPercent(comparison.surplusDiffPercent)})`
                  : ''}{' '}
                vs. mês ant.
              </span>
            ) : m.surplus >= 0 ? (
              'Saldo positivo · 1º mês'
            ) : (
              'Déficit · 1º mês'
            )
          }
        />

        <StatTile
          label="Entradas do mês"
          icon={<TrendingUp />}
          tone="emerald"
          value={formatBRL(m.totalIncomes)}
          hint={
            comparison.previous ? (
              <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                <span>Recebido: {formatBRL(comparison.current.paidIncomes)}</span>
                <span
                  className={
                    comparison.incomesDiff >= 0
                      ? 'font-medium text-emerald-600 dark:text-emerald-400'
                      : 'font-medium text-amber-600 dark:text-amber-400'
                  }
                >
                  {formatSignedBRL(comparison.incomesDiff)} vs. mês ant.
                </span>
              </span>
            ) : (
              `Recebido: ${formatBRL(comparison.current.paidIncomes)}`
            )
          }
        />

        <StatTile
          label="Saídas do mês"
          icon={<Wallet />}
          tone="rose"
          value={formatBRL(m.totalExpenses)}
          hint={
            comparison.previous ? (
              <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                <span>Não plan.: {formatBRL(comparison.current.unplannedExpenses)}</span>
                <span
                  className={
                    comparison.expensesDiff <= 0
                      ? 'font-medium text-emerald-600 dark:text-emerald-400'
                      : 'font-medium text-rose-600 dark:text-rose-400'
                  }
                >
                  {formatSignedBRL(comparison.expensesDiff)} vs. mês ant.
                </span>
              </span>
            ) : (
              `Não plan.: ${formatBRL(comparison.current.unplannedExpenses)}`
            )
          }
        />

        <StatTile
          label="Taxa de poupança"
          icon={<PiggyBank />}
          tone={m.savingsRate >= 20 ? 'emerald' : m.savingsRate >= 0 ? 'amber' : 'rose'}
          value={formatPercent(m.savingsRate)}
          progress={Math.max(0, m.savingsRate)}
          hint={`Pago: ${formatPercent(m.paidPercent)} das saídas`}
        />
      </div>

      {/* Faixa secundária compacta: indicadores complementares + meios de pagamento */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] sm:px-5 sm:py-4">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <div className="min-w-0 space-y-1.5">
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
              <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Fixos · Var. · Metas</span>
            </span>
            <p className="font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
              {m.fixedRoundedPercent}% · {m.variableRoundedPercent}% · {m.goalsRoundedPercent}%
            </p>
            <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]" aria-hidden="true">
              <div className="bg-cyan-500" style={{ width: `${Math.max(0, m.fixedRoundedPercent)}%` }} />
              <div className="bg-amber-500" style={{ width: `${Math.max(0, m.variableRoundedPercent)}%` }} />
              <div className="bg-violet-500" style={{ width: `${Math.max(0, m.goalsRoundedPercent)}%` }} />
            </div>
          </div>

          <div className="min-w-0 space-y-1">
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Pago vs. pendente</span>
            </span>
            <p className="font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
              {formatPercent(m.paidPercent)}
            </p>
            <p className="truncate text-[11px] text-[var(--text-muted)] tabular-nums">
              {formatBRL(m.paidAmount)} pagos
            </p>
          </div>

          <div className="min-w-0 space-y-1">
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
              <Receipt className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Pendências</span>
            </span>
            <p
              className={
                m.pendingCount > 0
                  ? 'font-mono text-sm font-semibold text-amber-600 dark:text-amber-400 tabular-nums'
                  : 'font-mono text-sm font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums'
              }
            >
              {m.pendingCount > 0 ? `${m.pendingCount} (${formatBRL(m.pendingAmount)})` : 'Tudo quitado'}
            </p>
            <p className="truncate text-[11px] text-[var(--text-muted)]">
              {m.pendingCount > 0 ? 'Em aberto no mês' : 'Sem contas pendentes'}
            </p>
          </div>

          <div className="min-w-0 space-y-1">
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
              <CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Custos fixos</span>
            </span>
            <p className="font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
              {formatBRL(m.fixedAmount)}
            </p>
            <p className="truncate text-[11px] text-[var(--text-muted)]">Recorrentes do mês</p>
          </div>

          <div className="min-w-0 space-y-1">
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
              <Target className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Destinado a metas</span>
            </span>
            <p className="font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
              {formatBRL(m.goalsAmount)}
            </p>
            <p className="truncate text-[11px] text-[var(--text-muted)]">Aportes e reservas</p>
          </div>
        </div>

        <div className="mt-4 border-t border-[var(--border-subtle)] pt-3.5">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Meios de pagamento
            </p>
            <span className="text-[11px] text-[var(--text-muted)]">% das saídas</span>
          </div>
          <div className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2 xl:grid-cols-4">
            {paymentSlices.map((slice) => (
              <div key={slice.id} className="min-w-0">
                <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                  <span className="flex min-w-0 items-center gap-1.5 text-[var(--text-secondary)]">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: slice.color }}
                    />
                    <span className="truncate">{slice.label}</span>
                  </span>
                  <span className="shrink-0 font-mono font-medium text-[var(--text-primary)] tabular-nums">
                    {formatBRL(slice.amount)}{' '}
                    <span className="text-[10px] text-[var(--text-muted)]">
                      ({Math.round(slice.percent)}%)
                    </span>
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.min(100, slice.percent)}%`,
                      backgroundColor: slice.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* --------------------------------- Rotina ---------------------------------- */

export function RoutineMetricsPanel() {
  const { routineData, weekStartDate, performancePrefs } = useLifeOs();
  const m = calculateRoutineRouteMetrics(routineData);
  const adherence = calculatePeriodAdherenceSnapshots(routineData, {
    weekly: performancePrefs.weeklyWeight,
    daily: performancePrefs.dailyWeight,
  });
  const streak = calculateRoutineConsistencyStreak(routineData, weekStartDate);
  const completedWeeklyCount = routineData.weeklyTasks.filter((t) => t.isCompleted).length;
  const totalWeeklyCount = routineData.weeklyTasks.length;
  const perfMetrics = calculatePerformanceRouteMetrics(
    { year: 2026, months: {}, goals: [], fixedBills: [] },
    routineData,
    '2026-01',
  );
  const top = m.hoursByCategory.slice(0, 5);

  return (
    <div className="space-y-3">
      <MetricsPanel title="Métricas da rotina" description={routineData.weekLabel} icon={<Activity />}>
        <StatTile label="Aderência diária" icon={<CheckCircle2 />} tone="emerald" value={formatPercent(m.dailyAdherence)} progress={m.dailyAdherence} hint="Média de dias marcados nos hábitos" />
        <StatTile label="Aderência semanal" icon={<CalendarRange />} tone="cyan" value={formatPercent(m.weeklyAdherence)} progress={m.weeklyAdherence} hint="Progresso das tarefas da semana" />
        <StatTile
          label="Índice combinado"
          icon={<Gauge />}
          tone={adherence.combinedIndex >= performancePrefs.consistencyTargetPercent ? 'emerald' : 'cyan'}
          value={formatPercent(adherence.combinedIndex)}
          progress={adherence.combinedIndex}
          hint={`Meta de constância ${performancePrefs.consistencyTargetPercent}%`}
        />
        <StatTile
          label="Consistência"
          icon={<ShieldCheck />}
          tone="violet"
          value={`${m.habitsOnTarget}/${m.habitsTotal}`}
          progress={m.consistencyPercent}
          hint={
            streak.totalRecordedWeeks > 1
              ? `${streak.consecutiveWeeks} sem. seguidas ≥60% (${streak.totalRecordedWeeks} no histórico)`
              : 'Hábitos que bateram a meta semanal'
          }
        />
        <StatTile label="Melhor sequência" icon={<Flame />} tone="amber" value={`${m.bestStreak} ${m.bestStreak === 1 ? 'dia' : 'dias'}`} hint="Dias seguidos de um mesmo hábito" />
        <StatTile label="Dias ativos" icon={<CalendarClock />} tone="neutral" value={`${m.activeDays}/7`} progress={(m.activeDays / 7) * 100} hint="Dias com ao menos um hábito" />
        <StatTile
          label="Tarefas concluídas"
          icon={<Target />}
          tone="emerald"
          value={`${completedWeeklyCount}/${totalWeeklyCount}`}
          progress={totalWeeklyCount > 0 ? (completedWeeklyCount / totalWeeklyCount) * 100 : 0}
          hint="Tarefas semanais finalizadas"
        />
        <StatTile label="Horas alocadas" icon={<Clock />} tone="cyan" value={`${formatNumberBR(m.totalHours)} h`} hint={top[0] ? `Mais tempo: ${top[0].label}` : 'Nenhum bloco na grade'} />
        <StatTile
          label="Metas de performance"
          icon={<Rocket />}
          tone="violet"
          value={formatPercent(perfMetrics.performanceGoalsAvg)}
          progress={perfMetrics.performanceGoalsAvg}
          hint={`${routineData.performanceGoals.length} ${routineData.performanceGoals.length === 1 ? 'meta acompanhada' : 'metas acompanhadas'}`}
        />
      </MetricsPanel>

      {top.length > 0 && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 sm:p-4">
          <p className="mb-3 text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">Horas por bloco / categoria</p>
          <div className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {top.map((cat) => (
              <div key={cat.id} className="min-w-0">
                <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                  <span className="flex min-w-0 items-center gap-1.5 text-[var(--text-secondary)]">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: cat.color }} />
                    <span className="truncate">{cat.label}</span>
                  </span>
                  <span className="shrink-0 font-medium text-[var(--text-primary)] tabular-nums">
                    {formatNumberBR(cat.hours)} h · {Math.round(cat.percent)}%
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div className="h-full rounded-full" style={{ width: `${cat.percent}%`, backgroundColor: cat.color }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------- Performance ------------------------------- */

export function PerformanceMetricsPanel() {
  const {
    financeData,
    routineData,
    selectedMonthKey,
    performancePrefs,
    activeWorkspace,
    accountProfile,
  } = useLifeOs();
  const wsCopy = getWorkspaceCopy(activeWorkspace.type, accountProfile.language);
  const m = calculatePerformanceRouteMetrics(financeData, routineData, selectedMonthKey);
  const adherence = calculatePeriodAdherenceSnapshots(
    routineData,
    {
      weekly: performancePrefs.weeklyWeight,
      daily: performancePrefs.dailyWeight,
    },
    { referenceDate: selectedMonthKey },
  );
  const series = adherence.quarterlySeries;
  const first = series[0]?.percent ?? 0;
  const last = series.at(-1)?.percent ?? 0;
  const trend = series.length > 1 ? last - first : last;
  const hasMultipleQuarters = series.length > 1;

  return (
    <section aria-label="Evolução e ritmo rumo às metas" className="space-y-4">
      <div className="flex items-center gap-2">
        <Rocket className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          {wsCopy.performancePanelTitle}
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          featured
          label="Velocidade mensal"
          icon={<TrendingUp />}
          tone="emerald"
          value={formatBRL(m.totalMonthlyVelocity)}
          hint="Aporte líquido médio/mês (6 meses)"
        />

        <StatTile
          label="Gap restante"
          icon={<Hourglass />}
          tone="amber"
          value={formatBRL(m.totalRemaining)}
          hint={`${financeData.goals.length} ${financeData.goals.length === 1 ? 'meta financeira' : 'metas financeiras'}`}
        />

        <StatTile
          label="Projeção de conclusão"
          icon={<CalendarRange />}
          tone="violet"
          value={
            <span className="text-lg sm:text-xl">
              {m.projectedCompletion
                ? getMonthLabel(m.projectedCompletion)
                : financeData.goals.length === 0
                  ? '—'
                  : 'Sem ritmo'}
            </span>
          }
          hint={
            m.projectedCompletion
              ? 'Todas as metas no ritmo atual'
              : financeData.goals.length === 0
                ? 'Cadastre metas em Reservas & Metas'
                : 'Alguma meta sem aportes recentes'
          }
        />

        <div className="flex min-w-0 flex-col justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-[var(--text-muted)]">
              Evolução da consistência (Q1–Q4)
            </span>
            <span
              className={`font-mono text-xs font-semibold tabular-nums ${
                hasMultipleQuarters
                  ? trend >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                  : 'text-cyan-600 dark:text-cyan-400'
              }`}
            >
              {hasMultipleQuarters
                ? `${trend >= 0 ? '+' : ''}${trend.toFixed(1).replace('.', ',')} pp`
                : `${last.toFixed(1).replace('.', ',')}%`}
            </span>
          </div>

          <div
            className="grid h-16 items-end gap-2"
            style={{ gridTemplateColumns: `repeat(${series.length}, minmax(0, 1fr))` }}
            role="img"
            aria-label={`Consistência por trimestre: ${series.map((p) => `${p.label} ${p.percent}%`).join(', ')}`}
          >
            {series.map((p) => (
              <div key={p.label} className="flex flex-col items-center gap-1">
                <span className="font-mono text-[9px] tabular-nums text-[var(--text-muted)]">
                  {Math.round(p.percent)}%
                </span>
                <div
                  className={cn(
                    'w-full max-w-[48px] rounded-t-md transition-all',
                    p.percent > 0 ? 'bg-cyan-500/85' : 'bg-[var(--bg-subtle)]',
                  )}
                  style={{ height: `${Math.max(4, (p.percent / 100) * 34)}px` }}
                  title={`${p.label}: ${p.percent}%`}
                />
                <span className="text-[10px] font-semibold text-[var(--text-muted)]">
                  {p.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------ Configurações ------------------------------ */

export function SettingsMetricsPanel() {
  const pathname = usePathname();
  const { isHydrated, isCloudSession, authSession, integrationsDraft, financeData, accountProfile } =
    useLifeOs();
  const [cloudIntegrations, setCloudIntegrations] = useState<
    SafeIntegrationConnectionDto[] | null
  >(null);

  useEffect(() => {
    if (!isHydrated || !isCloudSession) return;
    let cancelled = false;

    const load = () => {
      void fetch('/api/integrations', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((payload: { connections?: SafeIntegrationConnectionDto[] } | null) => {
          if (!cancelled && payload?.connections) {
            setCloudIntegrations(payload.connections);
          }
        })
        .catch(() => {
          // Mantém último estado conhecido em caso de falha transitória
        });
    };

    load();
    const onUpdated = () => load();
    window.addEventListener('lifin:integrations-updated', onUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener('lifin:integrations-updated', onUpdated);
    };
  }, [isCloudSession, isHydrated, pathname]);

  // Relido a cada render (o painel re-renderiza quando algo persistido muda)
  const usageKey = useClientValue(() => {
    const u = estimateStorageUsage(readLocalStorageEntries());
    return `${u.bytes}:${u.keys}`;
  }, '0:0');
  const usage = useMemo(() => {
    const [bytes, keys] = usageKey.split(':').map(Number);
    const base = estimateStorageUsage([]);
    return { ...base, bytes, keys, percent: Math.round((bytes / base.quotaBytes) * 1000) / 10 };
  }, [usageKey]);

  const { connected, partial } = useMemo(() => {
    if (isCloudSession) {
      if (!cloudIntegrations) {
        return { connected: 0, partial: 0 };
      }
      const validIds = new Set(INTEGRATIONS.map((i) => i.id));
      const relevant = cloudIntegrations.filter((c) => validIds.has(c.integrationId));
      return {
        connected: relevant.filter((c) => c.status === 'connected').length,
        partial: relevant.filter(
          (c) => c.status === 'partial' || c.status === 'awaiting_callback',
        ).length,
      };
    }
    const localConnections = Object.values(integrationsDraft.connections);
    return {
      connected: localConnections.filter((c) => c.status === 'connected').length,
      partial: localConnections.filter(
        (c) => c.status === 'partial' || c.status === 'awaiting_callback',
      ).length,
    };
  }, [cloudIntegrations, integrationsDraft, isCloudSession]);
  const monthsWithData = (Object.keys(financeData.months) as MonthKey[]).filter(
    (k) => getMonthDataStatus(financeData, k) !== 'empty',
  ).length;

  const sessionLabel = authSession.isAuthenticated
    ? authSession.mode === 'demo'
      ? 'Local / demo'
      : authSession.simulated === false
        ? `${AUTH_PROVIDERS[authSession.provider ?? 'google'].name} · Neon Sync`
        : AUTH_PROVIDERS[authSession.provider ?? 'google'].name
    : 'Encerrada';
  const lastLogin = authSession.lastLoginAt
    ? formatDateTimeBR(authSession.lastLoginAt, accountProfile.timezone)
    : null;

  return (
    <section aria-label="Status do sistema" className="space-y-3">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Status do sistema
        </h2>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Sessão"
          icon={<ShieldCheck />}
          tone={authSession.isAuthenticated ? 'emerald' : 'rose'}
          value={sessionLabel}
          hint={lastLogin ? `Último acesso ${lastLogin}` : authSession.email || 'Sem login registrado'}
        />
        <StatTile
          label="Armazenamento local"
          icon={<Database />}
          tone={usage.percent > 80 ? 'rose' : usage.percent > 50 ? 'amber' : 'cyan'}
          value={formatBytes(usage.bytes)}
          progress={Math.max(usage.percent, usage.bytes > 0 ? 1 : 0)}
          hint={`${usage.keys} chaves · ${formatPercent(usage.percent)} de ~5 MB`}
        />
        <StatTile
          label="Integrações"
          icon={<PlugZap />}
          tone={connected > 0 ? 'emerald' : 'neutral'}
          value={`${connected}/${INTEGRATIONS.length}`}
          progress={(connected / INTEGRATIONS.length) * 100}
          hint={
            partial > 0
              ? `${partial} com permissões pendentes`
              : connected > 0
                ? isCloudSession
                  ? 'Conectadas na nuvem (Neon)'
                  : 'Conectadas via OAuth (simulado)'
                : 'Nenhuma conectada'
          }
        />
        <StatTile
          label="Meses alocados"
          icon={<CalendarRange />}
          tone="violet"
          value={monthsWithData}
          hint="Com lançamentos ou planejados"
        />
      </div>
    </section>
  );
}
