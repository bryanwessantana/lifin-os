'use client';

import { Sparkles } from 'lucide-react';
import { MonthSelector } from '@/components/finance/MonthSelector';
import { PerformanceMetricsPanel } from '@/components/metrics/RouteMetrics';
import { PageContainer } from '@/components/ui/PageContainer';
import { PerformancePageSkeleton } from '@/components/ui/PageSkeletons';
import { useLifeOs } from '@/context/LifeOsContext';
import {
  calculateConsolidatedFinancialGoals,
  calculateMonthlySummary,
  calculatePeriodAdherenceSnapshots,
} from '@/lib/calculations';
import { formatBRL, formatPercent } from '@/lib/format';
import { getMonthRecord } from '@/lib/months';
import { ConsolidatedGoalsTable } from './ConsolidatedGoalsTable';
import { RoutineAdherenceCard } from './RoutineAdherenceCard';

export function PerformanceDashboard() {
  const {
    isHydrated,
    financeData,
    routineData,
    performancePrefs,
    selectedMonthKey,
    updatePerformancePrefs,
    resetFinance,
    resetPerformance,
  } = useLifeOs();

  if (!isHydrated) {
    return <PerformancePageSkeleton />;
  }

  const handleResetAll = () => {
    resetFinance();
    resetPerformance();
  };

  const currentRecord = getMonthRecord(financeData, selectedMonthKey);
  const monthSummary = calculateMonthlySummary(currentRecord);

  const adherence = calculatePeriodAdherenceSnapshots(routineData, {
    weekly: performancePrefs.weeklyWeight,
    daily: performancePrefs.dailyWeight,
  });

  const consolidatedGoals = calculateConsolidatedFinancialGoals(
    financeData.goals,
    currentRecord,
    performancePrefs.monthlySavingsTarget,
  );

  const completedWeeklyCount = routineData.weeklyTasks.filter(
    (t) => t.isCompleted,
  ).length;

  return (
    <PageContainer>
      <MonthSelector
        onResetData={handleResetAll}
        title={`Performance · ${currentRecord.label}`}
        showEmptyHint={false}
      />

      <PerformanceMetricsPanel />

      {/* Síntese Executiva enxuta (sem duplicar KPIs) */}
      <section className="flex items-start gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5 shadow-xs sm:px-5">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
        <p className="text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
          <strong className="text-[var(--text-primary)]">Resumo do Período:</strong>{' '}
          Rotina ({routineData.weekLabel}) em{' '}
          <strong className="font-mono text-cyan-600 dark:text-cyan-400">
            {formatPercent(adherence.combinedIndex)}
          </strong>{' '}
          (meta {performancePrefs.consistencyTargetPercent}%) · Sobra de{' '}
          {currentRecord.label} em{' '}
          <strong
            className={`font-mono ${
              monthSummary.surplus >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatBRL(monthSummary.surplus)}
          </strong>{' '}
          ·{' '}
          <strong className="font-mono text-[var(--text-primary)]">
            {consolidatedGoals.metCount}/{consolidatedGoals.rows.length}
          </strong>{' '}
          metas atingidas.
        </p>
      </section>

      <RoutineAdherenceCard
        snapshots={adherence}
        completedWeeklyCount={completedWeeklyCount}
        totalWeeklyCount={routineData.weeklyTasks.length}
        habitsCount={routineData.dailyTasks.length}
        prefs={performancePrefs}
        onUpdatePrefs={updatePerformancePrefs}
      />

      <ConsolidatedGoalsTable
        summary={consolidatedGoals}
        monthlySavingsTarget={performancePrefs.monthlySavingsTarget}
        onChangeMonthlySavingsTarget={(val) =>
          updatePerformancePrefs({ monthlySavingsTarget: val })
        }
      />
    </PageContainer>
  );
}
