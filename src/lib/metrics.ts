import {
  calculateDailyHabitPercent,
  calculateGoalProgress,
  calculateMonthlySummary,
  calculatePerformanceGoalPercent,
  calculateWeeklyTasksPercent,
} from './calculations';
import { compareMonthKeys, shiftMonthKey } from './months';
import type {
  FinanceYearData,
  FinancialGoal,
  MonthKey,
  MonthlyFinanceRecord,
} from '../types/finance';
import {
  DAYS_OF_WEEK,
  type RoutineCategoryId,
  type RoutineWeekData,
} from '../types/routine';

const round1 = (v: number) => Math.round((v + Number.EPSILON) * 10) / 10;
const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
const pct = (part: number, whole: number) => (whole > 0 ? round1((part / whole) * 100) : 0);

/**
 * Converte valores não negativos em percentuais inteiros que somam exatamente 100%
 * quando há total positivo, ajustando o resíduo de arredondamento na maior fatia.
 */
export function roundPercentagesTo100(values: number[]): number[] {
  const safe = values.map((v) => Math.max(0, v));
  const total = safe.reduce((sum, v) => sum + v, 0);
  if (total <= 0) {
    return safe.map(() => 0);
  }

  const rounded = safe.map((v) => Math.round((v / total) * 100));
  const diff = 100 - rounded.reduce((sum, p) => sum + p, 0);

  if (diff !== 0) {
    let targetIdx = -1;
    let maxVal = -1;
    for (let i = 0; i < safe.length; i++) {
      if (safe[i] > 0 && safe[i] > maxVal) {
        maxVal = safe[i];
        targetIdx = i;
      }
    }
    if (targetIdx >= 0) {
      rounded[targetIdx] = Math.max(0, rounded[targetIdx] + diff);
    }
  }

  return rounded;
}

/* -------------------------------------------------------------------------- */
/* Financeiro                                                                 */
/* -------------------------------------------------------------------------- */

export interface FinanceRouteMetrics {
  savingsRate: number; // % da renda que sobra
  surplus: number;
  fixedAmount: number;
  variableAmount: number;
  goalsAmount: number;
  fixedPercent: number;
  variablePercent: number;
  goalsPercent: number;
  fixedRoundedPercent: number;
  variableRoundedPercent: number;
  goalsRoundedPercent: number;
  paidAmount: number;
  pendingAmount: number;
  paidPercent: number;
  pendingCount: number;
  totalExpenses: number;
  totalIncomes: number;
}

export function calculateFinanceRouteMetrics(
  record: MonthlyFinanceRecord,
): FinanceRouteMetrics {
  const summary = calculateMonthlySummary(record);
  let fixedAmount = 0;
  let variableAmount = 0;
  let goalsAmount = 0;
  let pendingCount = 0;

  for (const exp of record.expenses) {
    const value = Math.max(0, exp.amount);
    if (exp.goalId || exp.category === 'Reserva / Metas') goalsAmount += value;
    else if (exp.isFixed) fixedAmount += value;
    else variableAmount += value;
    if (exp.status === 'PENDENTE') pendingCount += 1;
  }

  const total = summary.totalExpenses;
  const [fixedRoundedPercent, variableRoundedPercent, goalsRoundedPercent] =
    roundPercentagesTo100([fixedAmount, variableAmount, goalsAmount]);

  return {
    savingsRate: summary.totalIncomes > 0 ? round1((summary.surplus / summary.totalIncomes) * 100) : 0,
    surplus: summary.surplus,
    fixedAmount: round2(fixedAmount),
    variableAmount: round2(variableAmount),
    goalsAmount: round2(goalsAmount),
    fixedPercent: pct(fixedAmount, total),
    variablePercent: pct(variableAmount, total),
    goalsPercent: pct(goalsAmount, total),
    fixedRoundedPercent,
    variableRoundedPercent,
    goalsRoundedPercent,
    paidAmount: summary.paidExpenses,
    pendingAmount: summary.pendingExpenses,
    paidPercent: pct(summary.paidExpenses, total),
    pendingCount,
    totalExpenses: total,
    totalIncomes: summary.totalIncomes,
  };
}

/* -------------------------------------------------------------------------- */
/* Rotina                                                                     */
/* -------------------------------------------------------------------------- */

export interface CategoryHours {
  id: RoutineCategoryId;
  label: string;
  color: string;
  hours: number;
  percent: number;
}

export interface RoutineRouteMetrics {
  dailyAdherence: number; // média de dias marcados / 7
  weeklyAdherence: number; // % das weekly tasks
  habitsOnTarget: number; // hábitos que atingiram a meta de dias
  habitsTotal: number;
  consistencyPercent: number; // % de hábitos dentro da meta
  bestStreak: number; // maior sequência consecutiva de dias (qualquer hábito)
  activeDays: number; // dias da semana com ao menos 1 hábito marcado
  totalHours: number;
  hoursByCategory: CategoryHours[];
}

export function calculateRoutineRouteMetrics(data: RoutineWeekData): RoutineRouteMetrics {
  const habits = data.dailyTasks;
  const dailyAdherence =
    habits.length > 0
      ? round1(habits.reduce((s, h) => s + calculateDailyHabitPercent(h), 0) / habits.length)
      : 0;

  let habitsOnTarget = 0;
  let bestStreak = 0;
  for (const habit of habits) {
    const checked = DAYS_OF_WEEK.filter((d) => habit.days[d]).length;
    if (checked >= Math.max(1, habit.targetDaysPerWeek)) habitsOnTarget += 1;
    let run = 0;
    for (const day of DAYS_OF_WEEK) {
      run = habit.days[day] ? run + 1 : 0;
      bestStreak = Math.max(bestStreak, run);
    }
  }

  const activeDays = DAYS_OF_WEEK.filter((d) => habits.some((h) => h.days[d])).length;

  const hoursMap = new Map<RoutineCategoryId, number>();
  for (const block of data.blocks) {
    hoursMap.set(block.category, (hoursMap.get(block.category) ?? 0) + block.durationSlots * 0.5);
  }
  const totalHours = round1([...hoursMap.values()].reduce((a, b) => a + b, 0));
  const hoursByCategory: CategoryHours[] = [...hoursMap.entries()]
    .map(([id, hours]) => ({
      id,
      label: data.categories[id]?.label ?? id,
      color: data.categories[id]?.color ?? '#64748b',
      hours: round1(hours),
      percent: pct(hours, totalHours),
    }))
    .sort((a, b) => b.hours - a.hours);

  return {
    dailyAdherence,
    weeklyAdherence: calculateWeeklyTasksPercent(data.weeklyTasks),
    habitsOnTarget,
    habitsTotal: habits.length,
    consistencyPercent: pct(habitsOnTarget, habits.length),
    bestStreak,
    activeDays,
    totalHours,
    hoursByCategory,
  };
}

/* -------------------------------------------------------------------------- */
/* Performance                                                                */
/* -------------------------------------------------------------------------- */

export interface GoalVelocity {
  goalId: string;
  name: string;
  remaining: number;
  monthlyVelocity: number; // média líquida por mês com movimentação (últimos 6 meses)
  monthsToTarget: number | null; // null = sem velocidade positiva
  projectedMonthKey: MonthKey | null;
  isGoalMet: boolean;
  onTrackForDeadline: boolean | null;
}

export function calculateGoalVelocity(
  goal: FinancialGoal,
  referenceKey: MonthKey,
  windowMonths = 6,
): GoalVelocity {
  const progress = calculateGoalProgress(goal);
  const windowStart = shiftMonthKey(referenceKey, -(windowMonths - 1));
  let net = 0;
  for (const mov of goal.movements) {
    if (
      compareMonthKeys(mov.monthKey, windowStart) >= 0 &&
      compareMonthKeys(mov.monthKey, referenceKey) <= 0
    ) {
      net += mov.type === 'APORTE' ? mov.amount : -mov.amount;
    }
  }
  const monthlyVelocity = round2(net / windowMonths);
  const monthsToTarget = progress.isGoalMet
    ? 0
    : monthlyVelocity > 0
      ? Math.ceil(progress.remaining / monthlyVelocity)
      : null;
  const projectedMonthKey =
    monthsToTarget === null ? null : shiftMonthKey(referenceKey, monthsToTarget);

  return {
    goalId: goal.id,
    name: goal.name,
    remaining: progress.remaining,
    monthlyVelocity,
    monthsToTarget,
    projectedMonthKey,
    isGoalMet: progress.isGoalMet,
    onTrackForDeadline:
      goal.deadlineMonth && projectedMonthKey
        ? compareMonthKeys(projectedMonthKey, goal.deadlineMonth) <= 0
        : goal.deadlineMonth
          ? progress.isGoalMet
          : null,
  };
}

export interface PerformanceRouteMetrics {
  totalMonthlyVelocity: number;
  totalRemaining: number;
  goalsOnTrack: number;
  goalsWithDeadline: number;
  projectedCompletion: MonthKey | null; // quando todas as metas com velocidade fecham
  performanceGoalsAvg: number;
  lateGoals: number;
  velocities: GoalVelocity[];
}

export function calculatePerformanceRouteMetrics(
  finance: FinanceYearData,
  routine: RoutineWeekData,
  referenceKey: MonthKey,
): PerformanceRouteMetrics {
  const velocities = finance.goals.map((g) => calculateGoalVelocity(g, referenceKey));
  const withDeadline = velocities.filter((v) => v.onTrackForDeadline !== null);
  const projections = velocities
    .filter((v) => !v.isGoalMet)
    .map((v) => v.projectedMonthKey);
  const projectedCompletion =
    projections.length === 0 || projections.some((p) => p === null)
      ? null
      : (projections as MonthKey[]).sort(compareMonthKeys).at(-1) ?? null;

  const perfPercents = routine.performanceGoals.map((g) =>
    calculatePerformanceGoalPercent(g.currentValue, g.targetValue),
  );

  return {
    totalMonthlyVelocity: round2(velocities.reduce((s, v) => s + Math.max(0, v.monthlyVelocity), 0)),
    totalRemaining: round2(velocities.reduce((s, v) => s + v.remaining, 0)),
    goalsOnTrack: withDeadline.filter((v) => v.onTrackForDeadline).length,
    goalsWithDeadline: withDeadline.length,
    projectedCompletion,
    performanceGoalsAvg:
      perfPercents.length > 0 ? round1(perfPercents.reduce((a, b) => a + b, 0) / perfPercents.length) : 0,
    lateGoals: routine.performanceGoals.filter((g) => g.status === 'ATRASADA').length,
    velocities,
  };
}

/* -------------------------------------------------------------------------- */
/* Armazenamento local                                                        */
/* -------------------------------------------------------------------------- */

export interface StorageUsage {
  bytes: number;
  keys: number;
  quotaBytes: number;
  percent: number;
}

/** Estima o uso do localStorage (UTF-16 → 2 bytes por caractere) para chaves do app. */
export function estimateStorageUsage(
  entries: Array<[string, string]>,
  prefix = 'lifin-os:',
  quotaBytes = 5 * 1024 * 1024,
): StorageUsage {
  let bytes = 0;
  let keys = 0;
  for (const [key, value] of entries) {
    if (!key.startsWith(prefix)) continue;
    keys += 1;
    bytes += (key.length + value.length) * 2;
  }
  return { bytes, keys, quotaBytes, percent: pct(bytes, quotaBytes) };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2).replace('.', ',')} MB`;
}
