'use client';

import { CalendarClock, Dumbbell, Flag, ListChecks } from 'lucide-react';
import Link from 'next/link';
import { PageContainer } from '@/components/ui/PageContainer';
import { RoutinePageSkeleton } from '@/components/ui/PageSkeletons';
import { useLifeOs } from '@/context/LifeOsContext';
import { calculateWeeklyRoutineMetrics } from '@/lib/calculations';
import { cn } from '@/lib/cn';
import { getDailyCategories } from '@/lib/routineCategories';
import { getWorkspaceCopy } from '@/lib/workspaceLabels';
import { DailyHabitsSection } from './DailyHabitsSection';
import { DatedMilestonesSection } from './DatedMilestonesSection';
import { PlansAndGoalsSection } from './PlansAndGoalsSection';
import { RoutineSummaryHeader, RoutineWeekControls } from './RoutineSummaryHeader';
import { WeeklyScheduleGrid } from './WeeklyScheduleGrid';
import { WeeklyTasksSection } from './WeeklyTasksSection';

export type RoutineView = 'focus' | 'schedule' | 'milestones' | 'plans';

const ROUTINE_TABS: Array<{
  id: RoutineView;
  href: string;
  label: string;
  icon: typeof ListChecks;
}> = [
  { id: 'focus', href: '/routine', label: 'Foco Semanal', icon: ListChecks },
  { id: 'schedule', href: '/routine/schedule', label: 'Grade Horária', icon: CalendarClock },
  { id: 'milestones', href: '/routine/milestones', label: 'Marcos & Prazos', icon: Flag },
  { id: 'plans', href: '/routine/plans', label: 'Treinos & Estudos', icon: Dumbbell },
];

export function RoutineDashboard({ view = 'focus' }: { view?: RoutineView }) {
  const {
    isHydrated,
    routineData,
    performancePrefs,
    accountProfile,
    activeWorkspace,
    weekStartDate,
    setWeekStartDate,
    addWeeklyTask,
    toggleWeeklyTaskComplete,
    updateWeeklyTaskCount,
    editWeeklyTask,
    deleteWeeklyTask,
    rolloverWeeklyTasks,
    moveWeeklyTaskToNextWeek,
    toggleHabitDay,
    addHabit,
    deleteHabit,
    saveScheduleBlock,
    deleteScheduleBlock,
    saveDatedMilestone,
    deleteDatedMilestone,
    updateRoutineCategory,
    togglePlanItem,
    updatePerformanceGoal,
    toggleRoadmapMilestone,
    resetRoutine,
  } = useLifeOs();

  if (!isHydrated) {
    return <RoutinePageSkeleton />;
  }

  const wsCopy = getWorkspaceCopy(activeWorkspace.type, accountProfile.language);
  const metrics = calculateWeeklyRoutineMetrics(
    routineData.weeklyTasks,
    routineData.dailyTasks,
    {
      weekly: performancePrefs.weeklyWeight,
      daily: performancePrefs.dailyWeight,
    },
  );

  return (
    <PageContainer>
      {/* Barra unificada: Abas (3 colunas no mobile sem corte) à esquerda | Intervalo Seg–Dom clicável + Restaurar à direita */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 shadow-[var(--shadow-card)] lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-2">
          <nav
            aria-label={accountProfile.language === 'en' ? 'Routine sections' : 'Seções da Rotina'}
            className="grid w-full grid-cols-4 gap-1 sm:flex sm:w-auto sm:items-center"
          >
            {ROUTINE_TABS.map((tab) => {
              const active = view === tab.id;
              const Icon = tab.icon;
              const isEn = accountProfile.language === 'en';
              const shortLabel =
                tab.id === 'focus'
                  ? isEn
                    ? 'Focus'
                    : 'Foco'
                  : tab.id === 'schedule'
                    ? isEn
                      ? 'Grid'
                      : 'Grade'
                    : tab.id === 'milestones'
                      ? isEn
                        ? 'Dates'
                        : 'Marcos'
                      : isEn
                        ? 'Plans'
                        : 'Treinos';
              return (
                <Link
                  key={tab.id}
                  href={tab.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'inline-flex min-h-[38px] min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2 py-2 text-xs font-semibold transition-colors sm:justify-start sm:gap-2 sm:px-3 sm:py-1.5 sm:text-sm',
                    active
                      ? 'bg-[#111827] text-white shadow-xs dark:bg-[var(--bg-subtle)] dark:text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {/* No celular, quatro abas só cabem sem corte usando apenas o texto */}
                  <Icon className="hidden h-4 w-4 shrink-0 sm:block" aria-hidden="true" />
                  <span className="truncate sm:hidden">{shortLabel}</span>
                  <span className="hidden truncate sm:inline">{wsCopy.routineTabs[tab.id]}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Marcos têm data própria: a semana selecionada não se aplica a eles */}
        {view !== 'milestones' && (
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-2 lg:border-t-0 lg:pt-0">
            <RoutineWeekControls
              weekStartDate={weekStartDate}
              onChangeWeekStartDate={setWeekStartDate}
              onResetRoutine={resetRoutine}
            />
          </div>
        )}
      </div>

      <RoutineSummaryHeader
        metrics={metrics}
        completedWeeklyTasks={routineData.weeklyTasks.filter((t) => t.isCompleted).length}
        totalWeeklyTasks={routineData.weeklyTasks.length}
        totalHabits={routineData.dailyTasks.length}
        showKpis={view === 'focus'}
      />

      {view === 'focus' && (
        <>
          <WeeklyTasksSection
            tasks={routineData.weeklyTasks}
            categories={routineData.categories}
            onAddTask={addWeeklyTask}
            onToggleComplete={toggleWeeklyTaskComplete}
            onUpdateCount={updateWeeklyTaskCount}
            onEditTask={editWeeklyTask}
            onDeleteTask={deleteWeeklyTask}
            onMoveToNextWeek={moveWeeklyTaskToNextWeek}
            onRolloverUncompleted={rolloverWeeklyTasks}
          />

          <DailyHabitsSection
            habits={routineData.dailyTasks}
            categories={getDailyCategories(routineData)}
            onToggleHabitDay={toggleHabitDay}
            onAddHabit={addHabit}
            onDeleteHabit={deleteHabit}
          />
        </>
      )}

      {view === 'schedule' && (
        <WeeklyScheduleGrid
          blocks={routineData.blocks}
          categories={routineData.categories}
          onSaveBlock={saveScheduleBlock}
          onDeleteBlock={deleteScheduleBlock}
          onUpdateCategory={updateRoutineCategory}
        />
      )}

      {view === 'milestones' && (
        <DatedMilestonesSection
          milestones={routineData.datedMilestones ?? []}
          categories={routineData.categories}
          onSave={saveDatedMilestone}
          onDelete={deleteDatedMilestone}
        />
      )}

      {view === 'plans' && (
        <PlansAndGoalsSection
          plans={routineData.trainingAndStudyPlans}
          performanceGoals={routineData.performanceGoals}
          roadmap={routineData.roadmap}
          onTogglePlanItem={togglePlanItem}
          onUpdatePerformanceGoal={updatePerformanceGoal}
          onToggleRoadmapMilestone={toggleRoadmapMilestone}
        />
      )}
    </PageContainer>
  );
}
