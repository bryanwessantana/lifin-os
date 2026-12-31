import {
  calculateCombinedWeeklyIndex,
  calculateDailyTasksWeeklyAverage,
  calculateWeeklyTasksPercent,
  rolloverUncompletedWeeklyTasks,
} from '@/lib/calculations';
import {
  DAYS_OF_WEEK,
  type DailyHabit,
  type RoutineWeekData,
  type RoutineWeekSnapshot,
  type WeeklyTask,
} from '@/types/routine';

function formatWeekLabelFromIso(weekStartDate: string): string {
  const parts = weekStartDate.split('-');
  if (parts.length !== 3) return `Semana de ${weekStartDate}`;
  return `Semana de ${parts[2]}/${parts[1]}/${parts[0]}`;
}

function resetDailyHabitMarks(habits: DailyHabit[]): DailyHabit[] {
  return habits.map((habit) => ({
    ...habit,
    days: DAYS_OF_WEEK.reduce(
      (acc, day) => {
        acc[day] = false;
        return acc;
      },
      {} as DailyHabit['days'],
    ),
  }));
}

/**
 * Cria um snapshot consolidado da semana atual da rotina.
 */
export function buildRoutineWeekSnapshot(
  routineData: RoutineWeekData,
  weekStartDate: string,
  weights: { weekly: number; daily: number } = { weekly: 50, daily: 50 },
  updatedAt = new Date(0).toISOString(),
): RoutineWeekSnapshot {
  const weeklyPercent = calculateWeeklyTasksPercent(routineData.weeklyTasks);
  const dailyPercent = calculateDailyTasksWeeklyAverage(routineData.dailyTasks);
  const combinedIndex = calculateCombinedWeeklyIndex(
    weeklyPercent,
    dailyPercent,
    weights,
  );

  return {
    weekStartDate,
    weekLabel: routineData.weekLabel || formatWeekLabelFromIso(weekStartDate),
    weeklyTasks: routineData.weeklyTasks.map((t) => ({ ...t })),
    dailyTasks: routineData.dailyTasks.map((h) => ({
      ...h,
      days: { ...h.days },
    })),
    blocks: routineData.blocks.map((b) => ({ ...b })),
    weeklyPercent,
    dailyPercent,
    combinedIndex,
    updatedAt,
  };
}

/**
 * Persiste o snapshot da semana informada em `routineData.weekHistory`.
 */
export function upsertWeekSnapshot(
  routineData: RoutineWeekData,
  weekStartDate: string,
  weights: { weekly: number; daily: number } = { weekly: 50, daily: 50 },
): RoutineWeekData {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStartDate)) return routineData;
  const snapshot = buildRoutineWeekSnapshot(
    routineData,
    weekStartDate,
    weights,
    `${weekStartDate}T12:00:00.000Z`,
  );
  return {
    ...routineData,
    weekHistory: {
      ...(routineData.weekHistory ?? {}),
      [weekStartDate]: snapshot,
    },
  };
}

function mergeTasks(base: WeeklyTask[], extra: WeeklyTask[]): WeeklyTask[] {
  const isSame = (a: WeeklyTask, b: WeeklyTask) =>
    a.id === b.id || (a.title === b.title && a.category === b.category);
  return [...base, ...extra.filter((task) => !base.some((t) => isSame(t, task)))].map((t) => ({
    ...t,
  }));
}

/**
 * Move uma tarefa da semana aberta para outra semana, sem sair da atual.
 * Se a semana de destino ainda não foi aberta, hábitos e grade só são definidos ao abri-la.
 */
export function moveWeeklyTaskToWeek(
  routineData: RoutineWeekData,
  taskId: string,
  toWeekStartDate: string,
): RoutineWeekData {
  const task = routineData.weeklyTasks.find((t) => t.id === taskId);
  if (!task) return routineData;

  const target = routineData.weekHistory?.[toWeekStartDate];
  const weeklyTasks = [...(target?.weeklyTasks ?? []).filter((t) => t.id !== taskId), { ...task }];
  const snapshot: RoutineWeekSnapshot =
    target && !target.tasksOnly
      ? buildRoutineWeekSnapshot(
          {
            ...routineData,
            weekLabel: target.weekLabel,
            weeklyTasks,
            dailyTasks: target.dailyTasks,
            blocks: target.blocks,
          },
          toWeekStartDate,
          undefined,
          target.updatedAt,
        )
      : {
          weekStartDate: toWeekStartDate,
          weekLabel: formatWeekLabelFromIso(toWeekStartDate),
          weeklyTasks,
          dailyTasks: [],
          blocks: [],
          weeklyPercent: 0,
          dailyPercent: 0,
          combinedIndex: 0,
          updatedAt: `${toWeekStartDate}T12:00:00.000Z`,
          tasksOnly: true,
        };

  return {
    ...routineData,
    weeklyTasks: routineData.weeklyTasks.filter((t) => t.id !== taskId),
    weekHistory: { ...(routineData.weekHistory ?? {}), [toWeekStartDate]: snapshot },
  };
}

/**
 * Troca da semana `fromWeekStartDate` para `toWeekStartDate`:
 * - Salva a semana atual no histórico antes de sair.
 * - Se `toWeekStartDate` já existir no histórico, restaura seus dados. No rollover, as tarefas
 *   em aberto que ainda não estiverem lá são acrescentadas.
 * - Caso contrário, se `rollover === true`, aplica rollover nas tarefas e zera os checkmarks diários.
 */
export function switchRoutineWeek(
  routineData: RoutineWeekData,
  fromWeekStartDate: string,
  toWeekStartDate: string,
  options?: {
    rollover?: boolean;
    weights?: { weekly: number; daily: number };
    /** Gera novos ids para as tarefas levadas no rollover (as originais seguem na semana anterior). */
    makeTaskId?: () => string;
  },
): RoutineWeekData {
  const weights = options?.weights ?? { weekly: 50, daily: 50 };
  const withSavedFrom = upsertWeekSnapshot(routineData, fromWeekStartDate, weights);
  if (fromWeekStartDate === toWeekStartDate) {
    return withSavedFrom;
  }

  const carriedTasks = options?.rollover
    ? rolloverUncompletedWeeklyTasks(withSavedFrom.weeklyTasks).map((t) =>
        options.makeTaskId ? { ...t, id: options.makeTaskId() } : t,
      )
    : [];

  const existingTarget = withSavedFrom.weekHistory?.[toWeekStartDate];
  if (existingTarget && !existingTarget.tasksOnly) {
    const restored: RoutineWeekData = {
      ...withSavedFrom,
      weekLabel: existingTarget.weekLabel,
      weeklyTasks: mergeTasks(existingTarget.weeklyTasks, carriedTasks),
      dailyTasks: existingTarget.dailyTasks.map((h) => ({
        ...h,
        days: { ...h.days },
      })),
      blocks: existingTarget.blocks.map((b) => ({ ...b })),
    };
    return options?.rollover ? upsertWeekSnapshot(restored, toWeekStartDate, weights) : restored;
  }

  const movedTasks = existingTarget?.weeklyTasks ?? [];
  const nextLabel = formatWeekLabelFromIso(toWeekStartDate);
  if (options?.rollover) {
    const nextRoutine: RoutineWeekData = {
      ...withSavedFrom,
      weekLabel: nextLabel,
      weeklyTasks: mergeTasks(movedTasks, carriedTasks),
      dailyTasks: resetDailyHabitMarks(withSavedFrom.dailyTasks),
    };
    return upsertWeekSnapshot(nextRoutine, toWeekStartDate, weights);
  }

  const nextRoutine: RoutineWeekData = {
    ...withSavedFrom,
    weekLabel: nextLabel,
    weeklyTasks: mergeTasks(movedTasks, withSavedFrom.weeklyTasks),
  };
  return upsertWeekSnapshot(nextRoutine, toWeekStartDate, weights);
}

/**
 * Retorna os snapshots ordenados cronologicamente (incluindo a semana atual).
 */
export function getSortedWeekSnapshots(
  routineData: RoutineWeekData,
  currentWeekStartDate?: string,
): RoutineWeekSnapshot[] {
  const map: Record<string, RoutineWeekSnapshot> = {
    ...(routineData.weekHistory ?? {}),
  };
  if (currentWeekStartDate && /^\d{4}-\d{2}-\d{2}$/.test(currentWeekStartDate)) {
    map[currentWeekStartDate] = buildRoutineWeekSnapshot(
      routineData,
      currentWeekStartDate,
    );
  }
  return Object.values(map).sort((a, b) =>
    a.weekStartDate.localeCompare(b.weekStartDate),
  );
}

/**
 * Calcula quantas semanas consecutivas recentes atingiram o limiar mínimo de aderência,
 * com fallback para a contagem de dias da semana atual quando houver apenas 1 semana.
 */
export function calculateRoutineConsistencyStreak(
  routineData: RoutineWeekData,
  currentWeekStartDate?: string,
  minWeekPercent = 60,
): { consecutiveWeeks: number; totalRecordedWeeks: number } {
  // Semanas futuras (com tarefas já movidas para elas) não interrompem a sequência
  const snapshots = getSortedWeekSnapshots(routineData, currentWeekStartDate).filter(
    (s) => !s.tasksOnly && (!currentWeekStartDate || s.weekStartDate <= currentWeekStartDate),
  );
  let consecutiveWeeks = 0;
  for (let i = snapshots.length - 1; i >= 0; i--) {
    if (snapshots[i].combinedIndex >= minWeekPercent) {
      consecutiveWeeks += 1;
    } else {
      break;
    }
  }
  return {
    consecutiveWeeks,
    totalRecordedWeeks: snapshots.length,
  };
}
