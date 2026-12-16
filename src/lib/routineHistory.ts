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

/**
 * Troca da semana `fromWeekStartDate` para `toWeekStartDate`:
 * - Salva a semana atual no histórico antes de sair.
 * - Se `toWeekStartDate` já existir no histórico, restaura seus dados.
 * - Caso contrário, se `rollover === true`, aplica rollover nas tarefas e zera os checkmarks diários.
 */
export function switchRoutineWeek(
  routineData: RoutineWeekData,
  fromWeekStartDate: string,
  toWeekStartDate: string,
  options?: { rollover?: boolean; weights?: { weekly: number; daily: number } },
): RoutineWeekData {
  const weights = options?.weights ?? { weekly: 50, daily: 50 };
  const withSavedFrom = upsertWeekSnapshot(routineData, fromWeekStartDate, weights);
  if (fromWeekStartDate === toWeekStartDate) {
    return withSavedFrom;
  }

  const existingTarget = withSavedFrom.weekHistory?.[toWeekStartDate];
  if (existingTarget) {
    return {
      ...withSavedFrom,
      weekLabel: existingTarget.weekLabel,
      weeklyTasks: existingTarget.weeklyTasks.map((t) => ({ ...t })),
      dailyTasks: existingTarget.dailyTasks.map((h) => ({
        ...h,
        days: { ...h.days },
      })),
      blocks: existingTarget.blocks.map((b) => ({ ...b })),
    };
  }

  const nextLabel = formatWeekLabelFromIso(toWeekStartDate);
  if (options?.rollover) {
    const nextRoutine: RoutineWeekData = {
      ...withSavedFrom,
      weekLabel: nextLabel,
      weeklyTasks: rolloverUncompletedWeeklyTasks(withSavedFrom.weeklyTasks),
      dailyTasks: resetDailyHabitMarks(withSavedFrom.dailyTasks),
    };
    return upsertWeekSnapshot(nextRoutine, toWeekStartDate, weights);
  }

  const nextRoutine: RoutineWeekData = {
    ...withSavedFrom,
    weekLabel: nextLabel,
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
  const snapshots = getSortedWeekSnapshots(routineData, currentWeekStartDate);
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
