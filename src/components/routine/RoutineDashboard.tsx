'use client';

import { BookmarkPlus, Check, LayoutTemplate, X } from 'lucide-react';
import { useState } from 'react';
import { RoutineMetricsPanel } from '@/components/metrics/RouteMetrics';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { PageContainer } from '@/components/ui/PageContainer';
import { RoutinePageSkeleton } from '@/components/ui/PageSkeletons';
import { Select } from '@/components/ui/Select';
import { useLifeOs } from '@/context/LifeOsContext';
import { calculateWeeklyRoutineMetrics } from '@/lib/calculations';
import { DailyHabitsSection } from './DailyHabitsSection';
import { PlansAndGoalsSection } from './PlansAndGoalsSection';
import { RoutineSummaryHeader } from './RoutineSummaryHeader';
import { WeeklyScheduleGrid } from './WeeklyScheduleGrid';
import { WeeklyTasksSection } from './WeeklyTasksSection';

export function RoutineDashboard() {
  const {
    isHydrated,
    routineData,
    performancePrefs,
    weekStartDate,
    setWeekStartDate,
    weekTemplates,
    addWeeklyTask,
    toggleWeeklyTaskComplete,
    updateWeeklyTaskCount,
    editWeeklyTask,
    deleteWeeklyTask,
    rolloverWeeklyTasks,
    toggleHabitDay,
    addHabit,
    deleteHabit,
    saveScheduleBlock,
    deleteScheduleBlock,
    updateRoutineCategory,
    togglePlanItem,
    updatePerformanceGoal,
    toggleRoadmapMilestone,
    applyWeekTemplate,
    saveCurrentWeekAsTemplate,
    resetRoutine,
  } = useLifeOs();

  const [selectedTemplateId, setSelectedTemplateId] = useState(
    weekTemplates[0]?.id ?? '',
  );
  const [newTemplateName, setNewTemplateName] = useState('');
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);

  if (!isHydrated) {
    return <RoutinePageSkeleton />;
  }

  const metrics = calculateWeeklyRoutineMetrics(
    routineData.weeklyTasks,
    routineData.dailyTasks,
    {
      weekly: performancePrefs.weeklyWeight,
      daily: performancePrefs.dailyWeight,
    },
  );

  const handleSaveTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTemplateName.trim()) return;
    saveCurrentWeekAsTemplate(newTemplateName);
    setNewTemplateName('');
    setIsSavingTemplate(false);
  };

  return (
    <PageContainer>
      <RoutineSummaryHeader
        weekLabel={routineData.weekLabel}
        weekStartDate={weekStartDate}
        metrics={metrics}
        onChangeWeekStartDate={setWeekStartDate}
        onResetRoutine={resetRoutine}
      />

      <RoutineMetricsPanel />

      {/* Barra de Templates de Semana */}
      <Card className="flex flex-col gap-3 px-4 py-3.5 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
            <LayoutTemplate className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            Template de semana
          </span>
          <div className="w-full sm:w-52">
            <Select
              aria-label="Selecionar template de semana"
              selectSize="sm"
              value={selectedTemplateId}
              onChange={(e) => setSelectedTemplateId(e.target.value)}
            >
              {weekTemplates.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.name}
                </option>
              ))}
            </Select>
          </div>
          <Button
            variant="secondary"
            size="sm"
            className="w-full sm:w-auto"
            onClick={() => applyWeekTemplate(selectedTemplateId)}
            icon={<Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />}
          >
            Aplicar na semana
          </Button>
        </div>

        {isSavingTemplate ? (
          <form onSubmit={handleSaveTemplate} className="flex flex-wrap items-center gap-2">
            <Input
              inputSize="sm"
              type="text"
              required
              autoFocus
              value={newTemplateName}
              onChange={(e) => setNewTemplateName(e.target.value)}
              placeholder="Nome do template…"
              className="w-full sm:w-48"
            />
            <Button type="submit" variant="success" size="sm" icon={<Check className="h-3.5 w-3.5" />}>
              Salvar
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Cancelar"
              onClick={() => setIsSavingTemplate(false)}
              icon={<X className="h-3.5 w-3.5" />}
            />
          </form>
        ) : (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsSavingTemplate(true)}
            icon={<BookmarkPlus className="h-3.5 w-3.5" />}
          >
            Salvar semana como template
          </Button>
        )}
      </Card>

      <WeeklyTasksSection
        tasks={routineData.weeklyTasks}
        categories={routineData.categories}
        onAddTask={addWeeklyTask}
        onToggleComplete={toggleWeeklyTaskComplete}
        onUpdateCount={updateWeeklyTaskCount}
        onEditTask={editWeeklyTask}
        onDeleteTask={deleteWeeklyTask}
        onRolloverUncompleted={rolloverWeeklyTasks}
      />

      <DailyHabitsSection
        habits={routineData.dailyTasks}
        categories={routineData.categories}
        onToggleHabitDay={toggleHabitDay}
        onAddHabit={addHabit}
        onDeleteHabit={deleteHabit}
      />

      <WeeklyScheduleGrid
        blocks={routineData.blocks}
        categories={routineData.categories}
        onSaveBlock={saveScheduleBlock}
        onDeleteBlock={deleteScheduleBlock}
        onUpdateCategory={updateRoutineCategory}
      />

      <PlansAndGoalsSection
        plans={routineData.trainingAndStudyPlans}
        performanceGoals={routineData.performanceGoals}
        roadmap={routineData.roadmap}
        onTogglePlanItem={togglePlanItem}
        onUpdatePerformanceGoal={updatePerformanceGoal}
        onToggleRoadmapMilestone={toggleRoadmapMilestone}
      />
    </PageContainer>
  );
}
