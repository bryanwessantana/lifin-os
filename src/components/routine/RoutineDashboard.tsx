'use client';

import { BookmarkPlus, Check, LayoutTemplate, X } from 'lucide-react';
import { useState } from 'react';
import { RoutineMetricsPanel } from '@/components/metrics/RouteMetrics';
import { Button } from '@/components/ui/Button';
import { PageContainer } from '@/components/ui/PageContainer';
import { useLifeOs } from '@/context/LifeOsContext';
import { calculateWeeklyRoutineMetrics } from '@/lib/calculations';
import { DailyHabitsSection } from './DailyHabitsSection';
import { PlansAndGoalsSection } from './PlansAndGoalsSection';
import { RoutineSummaryHeader } from './RoutineSummaryHeader';
import { WeeklyScheduleGrid } from './WeeklyScheduleGrid';
import { WeeklyTasksSection } from './WeeklyTasksSection';

export function RoutineDashboard() {
  const {
    routineData,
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

  const metrics = calculateWeeklyRoutineMetrics(
    routineData.weeklyTasks,
    routineData.dailyTasks,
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
      <section className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
            <LayoutTemplate className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            Template de semana
          </span>
          <select
            aria-label="Selecionar template de semana"
            value={selectedTemplateId}
            onChange={(e) => setSelectedTemplateId(e.target.value)}
            className="h-8 min-w-0 max-w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
          >
            {weekTemplates.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.name}
              </option>
            ))}
          </select>
          <Button variant="secondary" size="sm" onClick={() => applyWeekTemplate(selectedTemplateId)} icon={<Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}>
            Aplicar na semana
          </Button>
        </div>

        {isSavingTemplate ? (
          <form onSubmit={handleSaveTemplate} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              required
              autoFocus
              value={newTemplateName}
              onChange={(e) => setNewTemplateName(e.target.value)}
              placeholder="Nome do template…"
              className="h-8 min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none sm:w-48 sm:flex-none"
            />
            <Button type="submit" variant="success" size="sm" icon={<Check className="h-4 w-4" />}>
              Salvar
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="Cancelar" onClick={() => setIsSavingTemplate(false)} icon={<X className="h-4 w-4" />} />
          </form>
        ) : (
          <Button variant="outline" size="sm" onClick={() => setIsSavingTemplate(true)} icon={<BookmarkPlus className="h-4 w-4" />}>
            Salvar semana como template
          </Button>
        )}
      </section>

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
