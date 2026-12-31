'use client';

import { MonthSelector } from '@/components/finance/MonthSelector';
import { PerformanceMetricsPanel } from '@/components/metrics/RouteMetrics';
import { VisualRoadmap } from '@/components/routine/VisualRoadmap';
import { Card, CardContent } from '@/components/ui/Card';
import { PageContainer } from '@/components/ui/PageContainer';
import { PerformancePageSkeleton } from '@/components/ui/PageSkeletons';
import { useLifeOs } from '@/context/LifeOsContext';
import {
  calculateConsolidatedFinancialGoals,
  calculatePeriodAdherenceSnapshots,
} from '@/lib/calculations';
import { getMonthRecord } from '@/lib/months';
import { ConsolidatedGoalsTable } from './ConsolidatedGoalsTable';
import { PerformanceGoalsSection } from './PerformanceGoalsSection';
import { RoutineAdherenceCard } from './RoutineAdherenceCard';

export function PerformanceDashboard() {
  const {
    isHydrated,
    financeData,
    routineData,
    performancePrefs,
    selectedMonthKey,
    updatePerformancePrefs,
    toggleRoadmapMilestone,
    addRoadmapPhase,
    editRoadmapPhase,
    deleteRoadmapPhase,
    addRoadmapMilestone,
    editRoadmapMilestone,
    reorderRoadmapMilestone,
    deleteRoadmapMilestone,
    addRoadmapSubMilestone,
    toggleRoadmapSubMilestone,
    deleteRoadmapSubMilestone,
  } = useLifeOs();

  if (!isHydrated) {
    return <PerformancePageSkeleton />;
  }

  const currentRecord = getMonthRecord(financeData, selectedMonthKey);

  const adherence = calculatePeriodAdherenceSnapshots(
    routineData,
    {
      weekly: performancePrefs.weeklyWeight,
      daily: performancePrefs.dailyWeight,
    },
    { referenceDate: selectedMonthKey },
  );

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
        showEmptyHint={false}
      />

      {/* Evolução histórica e ritmo financeiro rumo às metas (sem duplicar KPIs de /routine) */}
      <PerformanceMetricsPanel />

      {/* Comparativo de aderência da rotina com ajuste de pesos W/D */}
      <RoutineAdherenceCard
        snapshots={adherence}
        completedWeeklyCount={completedWeeklyCount}
        totalWeeklyCount={routineData.weeklyTasks.length}
        habitsCount={routineData.dailyTasks.length}
        prefs={performancePrefs}
        onUpdatePrefs={updatePerformancePrefs}
      />

      {/* Comparativo de metas financeiras: alcançado vs. faltante / superado */}
      <ConsolidatedGoalsTable
        summary={consolidatedGoals}
        monthlySavingsTarget={performancePrefs.monthlySavingsTarget}
        onChangeMonthlySavingsTarget={(val) =>
          updatePerformancePrefs({ monthlySavingsTarget: val })
        }
      />

      <PerformanceGoalsSection />

      {/* Roadmap Visual Interativo */}
      <Card>
        <CardContent className="p-5 sm:p-6">
          <VisualRoadmap
            roadmap={routineData.roadmap}
            onToggleMilestone={toggleRoadmapMilestone}
            onAddPhase={addRoadmapPhase}
            onEditPhase={editRoadmapPhase}
            onDeletePhase={deleteRoadmapPhase}
            onAddMilestone={addRoadmapMilestone}
            onEditMilestone={editRoadmapMilestone}
            onReorderMilestone={reorderRoadmapMilestone}
            onDeleteMilestone={deleteRoadmapMilestone}
            onAddSubMilestone={addRoadmapSubMilestone}
            onToggleSubMilestone={toggleRoadmapSubMilestone}
            onDeleteSubMilestone={deleteRoadmapSubMilestone}
          />
        </CardContent>
      </Card>
    </PageContainer>
  );
}
