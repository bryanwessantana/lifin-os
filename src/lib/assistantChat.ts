import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
  ROUTINE_CATEGORIES,
} from '@/lib/assistantActions';
import { dayOfWeekFromIso } from '@/lib/assistantEngine';
import {
  calculateGoalProgress,
  calculatePeriodAdherenceSnapshots,
} from '@/lib/calculations';
import { isValidIsoDate } from '@/lib/dateUtils';
import { daysBetween, getMilestoneStatus, isMilestoneClosed, sortMilestones } from '@/lib/datedMilestones';
import {
  extractExplicitDates,
  mentionsRecurrence,
  toDateRange,
} from '@/lib/explicitDates';
import { getActiveForecast, isForecastFlag, type ForecastFlag } from '@/lib/forecast';
import { formatBRL, formatDateBR, formatPercent } from '@/lib/format';
import { createLocalId } from '@/lib/ids';
import { calculateFinanceRouteMetrics } from '@/lib/metrics';
import {
  buildPeriodSummary,
  extractMonthPeriod,
  formatMonthPeriod,
  type MonthPeriod,
  type PeriodSummary,
} from '@/lib/monthPeriods';
import { getMonthRecord } from '@/lib/months';
import { parseQuickAddInput } from '@/lib/quickAddParser';
import {
  collectAmounts,
  describeProposalSummary,
  describeUnconverted,
  dropWrongTotals,
  expandOccurrences,
  findForeignAmounts,
  knownProposalAmounts,
  mentionsBrlAmount,
  mentionsMonthly,
  normalizeRepeatUntil,
  parseMoney,
  shouldShowSummary,
  splitConsolidated,
  stripMonthlyMark,
  summarizeProposals,
  type UnconvertedItem,
} from '@/lib/transactionProposals';
import type {
  ExpenseCategory,
  FinanceYearData,
  IncomeCategory,
  MonthKey,
  PaymentMethod,
  TransactionStatus,
} from '@/types/finance';
import type { PerformancePreferences } from '@/types/performance';
import {
  DAYS_OF_WEEK,
  TIME_SLOTS_30MIN,
  type DayOfWeek,
  type GoalStatus,
  type MilestoneStatus,
  type PlanType,
  type RoutineCategoryId,
  type RoutineWeekData,
  type TaskPriority,
  type TimeSlot,
} from '@/types/routine';

/* -------------------------------------------------------------------------- */
/* Tipos do Chat Conversacional + Ações Estruturadas                          */
/* -------------------------------------------------------------------------- */

export type ChatRole = 'user' | 'assistant';

export interface ChatHistoryTurn {
  role: ChatRole;
  content: string;
}

export type AssistantChatAction =
  | {
      type: 'create_transaction';
      kind: 'INCOME' | 'EXPENSE';
      description: string;
      category: IncomeCategory | ExpenseCategory;
      amount: number;
      date: string;
      paymentMethod: PaymentMethod;
      status: TransactionStatus;
      isPlanned: boolean;
      isFixed: boolean;
      goalId?: string;
      /** Último mês (incluso) da repetição: gera um lançamento por mês a partir de `date`. */
      repeatUntil?: MonthKey;
      /** Valor ou data ainda não confirmados. */
      forecast?: ForecastFlag;
    }
  | {
      type: 'update_transaction';
      kind: 'INCOME' | 'EXPENSE';
      transactionId: string;
      description?: string;
      category?: IncomeCategory | ExpenseCategory;
      amount?: number;
      date?: string;
      status?: TransactionStatus;
      isPlanned?: boolean;
      isFixed?: boolean;
      /** `null` remove o marcador. */
      forecast?: ForecastFlag | null;
    }
  | {
      type: 'delete_transaction';
      kind: 'INCOME' | 'EXPENSE';
      transactionId: string;
      description?: string;
      amount?: number;
      date?: string;
      category?: string;
    }
  | {
      type: 'create_goal_movement';
      goalId: string;
      goalName?: string;
      monthKey: MonthKey;
      movementType: 'APORTE' | 'RESGATE' | 'PAGAMENTO';
      amount: number;
      description: string;
      paymentMethod: PaymentMethod;
    }
  | {
      type: 'create_weekly_task';
      title: string;
      category: RoutineCategoryId;
      targetCount: number;
      priority: TaskPriority;
      day?: DayOfWeek;
    }
  | {
      type: 'toggle_habit';
      habitId: string;
      habitTitle?: string;
      day: DayOfWeek;
    }
  | {
      type: 'create_schedule_block';
      day: DayOfWeek;
      startTime: TimeSlot;
      durationSlots: number;
      title: string;
      category: RoutineCategoryId;
      notes?: string;
    }
  | {
      type: 'create_dated_milestone';
      title: string;
      startDate: string; // YYYY-MM-DD
      endDate: string; // YYYY-MM-DD
      category: RoutineCategoryId;
      notes?: string;
    }
  | {
      type: 'update_performance_goal';
      goalId: string;
      title?: string;
      currentValue: number;
      status: GoalStatus;
    }
  | {
      type: 'toggle_plan_item';
      planId: string;
      itemId: string;
      planTitle?: string;
      itemName?: string;
      planType?: PlanType;
    }
  | {
      type: 'add_plan_item';
      planId?: string;
      planTitle?: string;
      planType: PlanType;
      name: string;
      details: string;
      completed?: boolean;
    }
  | {
      type: 'update_consistency_target';
      targetPercent: number;
    };

export type AssistantChatActionType = AssistantChatAction['type'];

export interface ProposedChatAction {
  id: string;
  title: string;
  rationale: string;
  impact?: 'alto' | 'medio' | 'baixo';
  action: AssistantChatAction;
}

export interface ParsedAssistantChatResponse {
  reply: string;
  actions: ProposedChatAction[];
  insights: string[];
  rejectedActions: number;
  /** Período citado pelo usuário; limita os totais exibidos na prévia. */
  period?: MonthPeriod;
  /** Itens citados que não viraram lançamento (já descritos em `reply`). */
  unconverted?: UnconvertedItem[];
}

export const CHAT_ACTION_LABELS: Record<AssistantChatActionType, string> = {
  create_transaction: 'Novo lançamento',
  update_transaction: 'Atualizar lançamento',
  delete_transaction: 'Excluir lançamento',
  create_goal_movement: 'Movimentar meta',
  create_weekly_task: 'Nova tarefa semanal',
  toggle_habit: 'Marcar hábito',
  create_schedule_block: 'Bloco recorrente na grade',
  create_dated_milestone: 'Marco com data',
  update_performance_goal: 'Atualizar meta de performance',
  toggle_plan_item: 'Concluir treino / estudo',
  add_plan_item: 'Registrar treino / estudo',
  update_consistency_target: 'Meta de constância',
};

export interface ChatContextSnapshot {
  today: string;
  todayDayOfWeek: DayOfWeek;
  selectedMonthKey: MonthKey;
  monthLabel: string;
  finance: {
    totalIncomes: number;
    totalExpenses: number;
    surplus: number;
    savingsRatePercent: number;
    pendingCount: number;
    pendingAmount: number;
    paidPercent: number;
    monthlySavingsTarget: number;
    recentTransactions: Array<{
      id: string;
      kind: 'INCOME' | 'EXPENSE';
      description: string;
      category: string;
      amount: number;
      date: string;
      paymentMethod: PaymentMethod;
      status: TransactionStatus;
      isFixed: boolean;
      forecast?: ForecastFlag;
    }>;
    /** Totais do período citado na mensagem, quando houver. */
    periodSummary?: PeriodSummary;
  };
  goals: Array<{
    id: string;
    name: string;
    category: string;
    accumulated: number;
    targetAmount: number;
    percentAchieved: number;
    remaining: number;
  }>;
  routine: {
    weekLabel: string;
    weeklyPercent: number;
    dailyPercent: number;
    combinedIndex: number;
    consistencyTargetPercent: number;
    weeklyTasks: Array<{
      id: string;
      title: string;
      category: RoutineCategoryId;
      completedCount: number;
      targetCount: number;
      isCompleted: boolean;
      priority: TaskPriority;
    }>;
    dailyHabits: Array<{
      id: string;
      title: string;
      category: RoutineCategoryId;
      targetDaysPerWeek: number;
      completedToday: boolean;
      completedDaysCount: number;
    }>;
    todayBlocks: Array<{
      id: string;
      day: DayOfWeek;
      startTime: TimeSlot;
      durationMinutes: number;
      title: string;
      category: RoutineCategoryId;
    }>;
    /** Eventos em andamento ou futuros, em ordem cronológica. */
    upcomingMilestones?: Array<{
      id: string;
      title: string;
      startDate: string;
      endDate: string;
      daysUntilStart: number;
      status: MilestoneStatus;
      category: RoutineCategoryId;
    }>;
    performanceGoals: Array<{
      id: string;
      title: string;
      currentValue: number;
      targetValue: number;
      unit: string;
      status: GoalStatus;
    }>;
    trainingAndStudyPlans?: Array<{
      id: string;
      title: string;
      type: PlanType;
      durationMinutes: number;
      items: Array<{
        id: string;
        name: string;
        details: string;
        completed: boolean;
      }>;
    }>;
  };
}

/* -------------------------------------------------------------------------- */
/* Builder de Contexto Compacto (Servidor Neon e Cliente Local/Demo)          */
/* -------------------------------------------------------------------------- */

export function buildCompactChatContext(params: {
  finance: FinanceYearData;
  routine: RoutineWeekData;
  performancePrefs: PerformancePreferences;
  selectedMonthKey: MonthKey;
  todayIso: string;
  /** Mensagem atual, usada para calcular os totais do período citado. */
  userMessage?: string;
}): ChatContextSnapshot {
  const { finance, routine, performancePrefs, selectedMonthKey, todayIso } = params;
  const period = extractMonthPeriod(params.userMessage ?? '', todayIso);
  const record = getMonthRecord(finance, selectedMonthKey);
  const fin = calculateFinanceRouteMetrics(record);
  const todayDow = dayOfWeekFromIso(todayIso);
  const adherence = calculatePeriodAdherenceSnapshots(routine, {
    weekly: performancePrefs.weeklyWeight,
    daily: performancePrefs.dailyWeight,
  });

  const unified = [
    ...record.incomes.map((inc) => ({
      id: inc.id,
      kind: 'INCOME' as const,
      description: inc.description,
      category: inc.category,
      amount: inc.amount,
      date: inc.date,
      paymentMethod: inc.paymentMethod,
      status: inc.status,
      isFixed: false,
      forecast: getActiveForecast(inc) ?? undefined,
    })),
    ...record.expenses.map((exp) => ({
      id: exp.id,
      kind: 'EXPENSE' as const,
      description: exp.description,
      category: exp.category,
      amount: exp.amount,
      date: exp.dueDate,
      paymentMethod: exp.paymentMethod,
      status: exp.status,
      isFixed: exp.isFixed,
      forecast: getActiveForecast(exp) ?? undefined,
    })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 15);

  const goals = finance.goals.slice(0, 12).map((g) => {
    const p = calculateGoalProgress(g);
    return {
      id: g.id,
      name: g.name,
      category: g.category,
      accumulated: p.accumulated,
      targetAmount: p.targetAmount,
      percentAchieved: p.percentAchieved,
      remaining: p.remaining,
    };
  });

  const weeklyTasks = routine.weeklyTasks.slice(0, 20).map((task) => ({
    id: task.id,
    title: task.title,
    category: task.category,
    completedCount: task.completedCount,
    targetCount: task.targetCount,
    isCompleted: task.isCompleted,
    priority: task.priority,
  }));

  const dailyHabits = routine.dailyTasks.slice(0, 20).map((h) => ({
    id: h.id,
    title: h.title,
    category: h.category,
    targetDaysPerWeek: h.targetDaysPerWeek,
    completedToday: Boolean(h.days[todayDow]),
    completedDaysCount: DAYS_OF_WEEK.filter((d) => h.days[d]).length,
  }));

  const todayBlocks = routine.blocks
    .filter((b) => b.day === todayDow)
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
    .slice(0, 16)
    .map((b) => ({
      id: b.id,
      day: b.day,
      startTime: b.startTime,
      durationMinutes: Math.max(1, b.durationSlots) * 30,
      title: b.title,
      category: b.category,
    }));

  const upcomingMilestones = sortMilestones(routine.datedMilestones ?? [])
    .filter((m) => !isMilestoneClosed(m, todayIso))
    .slice(0, 12)
    .map((m) => ({
      id: m.id,
      title: m.title,
      startDate: m.startDate,
      endDate: m.endDate,
      daysUntilStart: Math.max(0, daysBetween(todayIso, m.startDate)),
      status: getMilestoneStatus(m),
      category: m.category,
    }));

  const performanceGoals = routine.performanceGoals.slice(0, 12).map((pg) => ({
    id: pg.id,
    title: pg.title,
    currentValue: pg.currentValue,
    targetValue: pg.targetValue,
    unit: pg.unit,
    status: pg.status,
  }));

  const trainingAndStudyPlans = routine.trainingAndStudyPlans.slice(0, 8).map((plan) => ({
    id: plan.id,
    title: plan.title,
    type: plan.type,
    durationMinutes: plan.durationMinutes,
    items: plan.items.slice(0, 12).map((item) => ({
      id: item.id,
      name: item.name,
      details: item.details,
      completed: Boolean(item.completed),
    })),
  }));

  return {
    today: todayIso,
    todayDayOfWeek: todayDow,
    selectedMonthKey,
    monthLabel: record.label,
    finance: {
      totalIncomes: fin.totalIncomes,
      totalExpenses: fin.totalExpenses,
      surplus: fin.surplus,
      savingsRatePercent: fin.savingsRate,
      pendingCount: fin.pendingCount,
      pendingAmount: fin.pendingAmount,
      paidPercent: fin.paidPercent,
      monthlySavingsTarget: performancePrefs.monthlySavingsTarget,
      recentTransactions: unified,
      ...(period ? { periodSummary: buildPeriodSummary(finance, period) } : {}),
    },
    goals,
    routine: {
      weekLabel: routine.weekLabel,
      weeklyPercent: adherence.weeklyPercent,
      dailyPercent: adherence.dailyPercent,
      combinedIndex: adherence.combinedIndex,
      consistencyTargetPercent: performancePrefs.consistencyTargetPercent,
      weeklyTasks,
      dailyHabits,
      todayBlocks,
      upcomingMilestones,
      performanceGoals,
      trainingAndStudyPlans,
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Sanitização & Parsing Estrito da Resposta `{ reply, actions, insights }`   */
/* -------------------------------------------------------------------------- */

const MAX_AMOUNT = 10_000_000;
const PRIORITIES: readonly TaskPriority[] = ['ALTA', 'MEDIA', 'BAIXA'];
const GOAL_STATUSES: readonly GoalStatus[] = [
  'EM_ANDAMENTO',
  'CONCLUIDA',
  'ATRASADA',
  'PLANEJADA',
];
const PLAN_TYPES: readonly PlanType[] = ['ACADEMIA', 'ARTE_MARCIAL', 'ESTUDO'];
const MOVEMENT_TYPES = ['APORTE', 'RESGATE', 'PAGAMENTO'] as const;
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const MONTH_KEY_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

function cleanText(raw: unknown, max = 140): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, max);
}

function cleanAmount(raw: unknown): number | null {
  const n = typeof raw === 'number' ? raw : Number(String(raw ?? '').replace(',', '.'));
  if (!Number.isFinite(n) || n <= 0 || n > MAX_AMOUNT) return null;
  return Math.round(n * 100) / 100;
}

function pickOne<T extends string>(raw: unknown, allowed: readonly T[], fallback: T): T {
  return typeof raw === 'string' && (allowed as readonly string[]).includes(raw)
    ? (raw as T)
    : fallback;
}

function sanitizeChatAction(
  raw: unknown,
  fallbackMonthKey: MonthKey,
  fallbackDate: string,
): AssistantChatAction | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const type = r.type;

  if (type === 'create_transaction') {
    const kind = r.kind === 'INCOME' ? 'INCOME' : r.kind === 'EXPENSE' ? 'EXPENSE' : null;
    const description = cleanText(r.description, 120);
    const amount = cleanAmount(r.amount);
    if (!kind || !description || amount === null) return null;

    const category =
      kind === 'INCOME'
        ? pickOne(r.category, INCOME_CATEGORIES, 'Outros')
        : pickOne(r.category, EXPENSE_CATEGORIES, 'Outros');
    const paymentMethod = pickOne(r.paymentMethod, PAYMENT_METHODS, 'Pix');
    const date =
      typeof r.date === 'string' && isValidIsoDate(r.date) ? r.date : fallbackDate;
    const forecast = isForecastFlag(r.forecast) ? r.forecast : undefined;
    // Previsão nunca nasce paga; sem status informado, data futura fica pendente
    const status: TransactionStatus =
      forecast || r.status === 'PENDENTE' || (r.status !== 'PAGO' && date > fallbackDate)
        ? 'PENDENTE'
        : 'PAGO';
    const rawRepeat = typeof r.repeatUntil === 'string' ? r.repeatUntil.slice(0, 7) : '';
    const repeatUntil = MONTH_KEY_RE.test(rawRepeat)
      ? normalizeRepeatUntil(date, rawRepeat)
      : undefined;
    const goalId =
      typeof r.goalId === 'string' && SAFE_ID_RE.test(r.goalId) ? r.goalId : undefined;

    return {
      type: 'create_transaction',
      kind,
      description,
      category,
      amount,
      date,
      paymentMethod,
      status,
      isPlanned: r.isPlanned !== false,
      // Conta Fixa projeta meses sem data final; com fim definido, valem só os meses pedidos
      isFixed: kind === 'EXPENSE' && Boolean(r.isFixed) && !repeatUntil,
      ...(goalId ? { goalId } : {}),
      ...(repeatUntil ? { repeatUntil } : {}),
      ...(forecast ? { forecast } : {}),
    };
  }

  if (type === 'update_transaction') {
    const kind = r.kind === 'INCOME' ? 'INCOME' : r.kind === 'EXPENSE' ? 'EXPENSE' : null;
    const transactionId = typeof r.transactionId === 'string' ? r.transactionId.trim() : '';
    if (!kind || !SAFE_ID_RE.test(transactionId)) return null;

    const updates: Extract<AssistantChatAction, { type: 'update_transaction' }> = {
      type: 'update_transaction',
      kind,
      transactionId,
    };
    if (r.description !== undefined) {
      const desc = cleanText(r.description, 120);
      if (desc) updates.description = desc;
    }
    if (r.amount !== undefined) {
      const amt = cleanAmount(r.amount);
      if (amt !== null) updates.amount = amt;
    }
    if (typeof r.date === 'string' && isValidIsoDate(r.date)) {
      updates.date = r.date;
    }
    if (r.status === 'PAGO' || r.status === 'PENDENTE') {
      updates.status = r.status;
    }
    if (r.category !== undefined) {
      updates.category =
        kind === 'INCOME'
          ? pickOne(r.category, INCOME_CATEGORIES, 'Outros')
          : pickOne(r.category, EXPENSE_CATEGORIES, 'Outros');
    }
    if (typeof r.isPlanned === 'boolean') updates.isPlanned = r.isPlanned;
    if (typeof r.isFixed === 'boolean' && kind === 'EXPENSE') updates.isFixed = r.isFixed;
    if (isForecastFlag(r.forecast)) updates.forecast = r.forecast;
    else if (r.forecast === null || r.forecast === 'NENHUM') updates.forecast = null;

    const hasChange =
      updates.description !== undefined ||
      updates.amount !== undefined ||
      updates.date !== undefined ||
      updates.status !== undefined ||
      updates.category !== undefined ||
      updates.isPlanned !== undefined ||
      updates.isFixed !== undefined ||
      updates.forecast !== undefined;

    return hasChange ? updates : null;
  }

  if (type === 'delete_transaction') {
    const kind = r.kind === 'INCOME' ? 'INCOME' : r.kind === 'EXPENSE' ? 'EXPENSE' : null;
    const transactionId = typeof r.transactionId === 'string' ? r.transactionId.trim() : '';
    if (!kind || !SAFE_ID_RE.test(transactionId)) return null;
    const description = cleanText(r.description, 120) || undefined;
    const amount = r.amount !== undefined ? cleanAmount(r.amount) ?? undefined : undefined;
    const date = typeof r.date === 'string' && isValidIsoDate(r.date) ? r.date : undefined;
    const category = cleanText(r.category, 60) || undefined;
    return {
      type: 'delete_transaction',
      kind,
      transactionId,
      ...(description ? { description } : {}),
      ...(amount !== undefined ? { amount } : {}),
      ...(date ? { date } : {}),
      ...(category ? { category } : {}),
    };
  }

  if (type === 'create_goal_movement') {
    const goalId = typeof r.goalId === 'string' ? r.goalId.trim() : '';
    const amount = cleanAmount(r.amount);
    if (!SAFE_ID_RE.test(goalId) || amount === null) return null;

    const monthKey: MonthKey =
      typeof r.monthKey === 'string' && MONTH_KEY_RE.test(r.monthKey)
        ? (r.monthKey as MonthKey)
        : fallbackMonthKey;
    const movementType = pickOne(r.movementType, MOVEMENT_TYPES, 'APORTE');
    const paymentMethod = pickOne(r.paymentMethod, PAYMENT_METHODS, 'Cofrinho');
    const description = cleanText(r.description, 120) || 'Aporte via Copiloto IA';
    const goalName = cleanText(r.goalName, 80) || undefined;

    return {
      type: 'create_goal_movement',
      goalId,
      ...(goalName ? { goalName } : {}),
      monthKey,
      movementType,
      amount,
      description,
      paymentMethod,
    };
  }

  if (type === 'create_weekly_task') {
    const title = cleanText(r.title, 120);
    if (!title) return null;
    const category = pickOne(r.category, ROUTINE_CATEGORIES, 'PLANEJAMENTO');
    const priority = pickOne(r.priority, PRIORITIES, 'MEDIA');
    const targetCount = Math.min(21, Math.max(1, Math.round(Number(r.targetCount) || 1)));
    const day =
      typeof r.day === 'string' && (DAYS_OF_WEEK as readonly string[]).includes(r.day)
        ? (r.day as DayOfWeek)
        : undefined;

    return {
      type: 'create_weekly_task',
      title,
      category,
      targetCount,
      priority,
      ...(day ? { day } : {}),
    };
  }

  if (type === 'toggle_habit') {
    const habitId = typeof r.habitId === 'string' ? r.habitId.trim() : '';
    if (!SAFE_ID_RE.test(habitId)) return null;
    const day = pickOne(r.day, DAYS_OF_WEEK, dayOfWeekFromIso(fallbackDate));
    const habitTitle = cleanText(r.habitTitle, 100) || undefined;
    return {
      type: 'toggle_habit',
      habitId,
      ...(habitTitle ? { habitTitle } : {}),
      day,
    };
  }

  if (type === 'create_schedule_block') {
    const title = cleanText(r.title, 120);
    if (!title) return null;
    const day = pickOne(r.day, DAYS_OF_WEEK, dayOfWeekFromIso(fallbackDate));
    const startTime = pickOne(r.startTime, TIME_SLOTS_30MIN, '09:00');
    const durationSlots = Math.min(12, Math.max(1, Math.round(Number(r.durationSlots) || 2)));
    const category = pickOne(r.category, ROUTINE_CATEGORIES, 'TRABALHO');
    const notes = cleanText(r.notes, 180) || undefined;
    return {
      type: 'create_schedule_block',
      day,
      startTime,
      durationSlots,
      title,
      category,
      ...(notes ? { notes } : {}),
    };
  }

  if (type === 'create_dated_milestone') {
    const title = cleanText(r.title, 120);
    // Sem data válida não há fallback: um marco na data errada é pior do que nenhum
    if (!title || typeof r.startDate !== 'string' || !isValidIsoDate(r.startDate)) return null;
    const notes = cleanText(r.notes, 180) || undefined;
    return {
      type: 'create_dated_milestone',
      title,
      startDate: r.startDate,
      endDate:
        typeof r.endDate === 'string' && isValidIsoDate(r.endDate) && r.endDate >= r.startDate
          ? r.endDate
          : r.startDate,
      category: pickOne(r.category, ROUTINE_CATEGORIES, 'PLANEJAMENTO'),
      ...(notes ? { notes } : {}),
    };
  }

  if (type === 'update_performance_goal') {
    const goalId = typeof r.goalId === 'string' ? r.goalId.trim() : '';
    const currentValue = Number(r.currentValue);
    if (!SAFE_ID_RE.test(goalId) || !Number.isFinite(currentValue) || currentValue < 0) {
      return null;
    }
    const status = pickOne(r.status, GOAL_STATUSES, 'EM_ANDAMENTO');
    const title = cleanText(r.title, 100) || undefined;
    return {
      type: 'update_performance_goal',
      goalId,
      ...(title ? { title } : {}),
      currentValue: Math.round(currentValue * 100) / 100,
      status,
    };
  }

  if (type === 'toggle_plan_item') {
    const planId = typeof r.planId === 'string' ? r.planId.trim() : '';
    const itemId = typeof r.itemId === 'string' ? r.itemId.trim() : '';
    if (!SAFE_ID_RE.test(planId) || !SAFE_ID_RE.test(itemId)) return null;
    const planTitle = cleanText(r.planTitle, 100) || undefined;
    const itemName = cleanText(r.itemName, 120) || undefined;
    const planType =
      typeof r.planType === 'string' && (PLAN_TYPES as readonly string[]).includes(r.planType)
        ? (r.planType as PlanType)
        : undefined;
    return {
      type: 'toggle_plan_item',
      planId,
      itemId,
      ...(planTitle ? { planTitle } : {}),
      ...(itemName ? { itemName } : {}),
      ...(planType ? { planType } : {}),
    };
  }

  if (type === 'add_plan_item') {
    const name = cleanText(r.name, 120);
    if (!name) return null;
    const planType = pickOne(r.planType, PLAN_TYPES, 'ACADEMIA');
    const details = cleanText(r.details, 200) || 'Registrado via Copiloto IA';
    const planId =
      typeof r.planId === 'string' && SAFE_ID_RE.test(r.planId.trim())
        ? r.planId.trim()
        : undefined;
    const planTitle = cleanText(r.planTitle, 100) || undefined;
    const completed = r.completed === true;
    return {
      type: 'add_plan_item',
      ...(planId ? { planId } : {}),
      ...(planTitle ? { planTitle } : {}),
      planType,
      name,
      details,
      completed,
    };
  }

  if (type === 'update_consistency_target') {
    const rawTarget = Number(r.targetPercent);
    if (!Number.isFinite(rawTarget) || rawTarget < 10 || rawTarget > 100) return null;
    return {
      type: 'update_consistency_target',
      targetPercent: Math.round(rawTarget),
    };
  }

  return null;
}

/**
 * Impede que um evento com data específica vire bloco recorrente da grade, mesmo que o
 * modelo ignore a regra do prompt. A data vem da própria ação, do título ou da mensagem do
 * usuário. Retorna `null` quando há data, mas não dá para saber qual vale para o evento.
 */
function enforceDatedMilestone(
  block: Extract<AssistantChatAction, { type: 'create_schedule_block' }>,
  raw: Record<string, unknown>,
  userMessage: string,
  todayIso: string,
): AssistantChatAction | null {
  const isoOf = (value: unknown) =>
    typeof value === 'string' && isValidIsoDate(value) ? value : undefined;

  let range: { start: string; end: string } | undefined;
  const start = isoOf(raw.startDate) ?? isoOf(raw.date);
  if (start) {
    const end = isoOf(raw.endDate);
    range = { start, end: end && end >= start ? end : start };
  } else {
    const sources = [block.title];
    // "Toda terça a partir de 10/02" continua sendo um bloco recorrente
    if (!mentionsRecurrence(userMessage)) sources.push(block.notes ?? '', userMessage);
    for (const source of sources) {
      const found = extractExplicitDates(source, todayIso);
      if (found.dates.length === 0) continue;
      if (found.dates.length > 1 && !found.isRange) return null;
      range = toDateRange(found);
      break;
    }
  }
  if (!range) return block;

  // Preserva o horário só quando ele veio na proposta (não o padrão da sanitização)
  const time = raw.startTime === block.startTime ? `Horário: ${block.startTime}` : '';
  const notes = [time, block.notes].filter(Boolean).join(' · ');
  return {
    type: 'create_dated_milestone',
    title: block.title,
    startDate: range.start,
    endDate: range.end,
    category: block.category,
    ...(notes ? { notes } : {}),
  };
}

function formatDateRangeBR(start: string, end: string): string {
  return start === end ? formatDateBR(start) : `${formatDateBR(start)} a ${formatDateBR(end)}`;
}

export function defaultActionTitle(action: AssistantChatAction): string {
  switch (action.type) {
    case 'create_transaction':
      if (action.repeatUntil) {
        const count = expandOccurrences(action, action.date).length;
        const months = formatMonthPeriod({
          start: action.date.slice(0, 7) as MonthKey,
          end: action.repeatUntil,
        });
        return `${action.kind === 'INCOME' ? 'Entrada' : 'Gasto'} mensal: ${action.description} (${count}x ${formatBRL(action.amount)} · ${months})`;
      }
      return `${action.kind === 'INCOME' ? 'Entrada' : 'Gasto'}: ${action.description} (${formatBRL(action.amount)})`;
    case 'update_transaction':
      return `Atualizar lançamento ${action.description ?? action.transactionId}`;
    case 'delete_transaction':
      return `Excluir ${action.kind === 'INCOME' ? 'entrada' : 'despesa'}: ${action.description ?? action.transactionId}${action.amount !== undefined ? ` (${formatBRL(action.amount)})` : ''}`;
    case 'create_goal_movement':
      return `${action.movementType === 'APORTE' ? 'Aporte' : 'Movimentação'} de ${formatBRL(action.amount)}${action.goalName ? ` em ${action.goalName}` : ''}`;
    case 'create_weekly_task':
      return `Tarefa: ${action.title}`;
    case 'toggle_habit':
      return `Marcar hábito${action.habitTitle ? ` "${action.habitTitle}"` : ''} (${action.day})`;
    case 'create_schedule_block':
      return `Bloco: ${action.title} (${action.day} ${action.startTime})`;
    case 'create_dated_milestone':
      return `Marco: ${action.title} (${formatDateRangeBR(action.startDate, action.endDate)})`;
    case 'update_performance_goal':
      return `Atualizar meta${action.title ? ` "${action.title}"` : ''} para ${action.currentValue}`;
    case 'toggle_plan_item':
      return `${action.planType === 'ESTUDO' ? 'Concluir estudo' : 'Concluir treino'}${action.itemName ? `: ${action.itemName}` : ''}`;
    case 'add_plan_item':
      return `Registrar ${action.planType === 'ESTUDO' ? 'estudo' : 'treino'}: ${action.name}`;
    case 'update_consistency_target':
      return `Ajustar meta de constância para ${action.targetPercent}%`;
  }
}

function extractRawJson(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      try {
        return JSON.parse(fenced[1].trim());
      } catch {
        return { reply: trimmed, actions: [], insights: [] };
      }
    }
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {
        return { reply: trimmed, actions: [], insights: [] };
      }
    }
    return { reply: trimmed, actions: [], insights: [] };
  }
}

/**
 * Faz parsing estrito da resposta do chat `{ reply, actions, insights }`.
 * Aceita JSON puro, string JSON ou resposta com cercas markdown.
 */
export function parseAssistantChatResponse(
  raw: unknown,
  opts?: {
    selectedMonthKey?: MonthKey;
    todayIso?: string;
    /** Mensagem atual do usuário, usada para reconhecer datas específicas. */
    userMessage?: string;
    /** Contexto enviado ao modelo: totais que já existem nele não são tratados como erro. */
    context?: ChatContextSnapshot;
    makeId?: (prefix: string) => string;
  },
): ParsedAssistantChatResponse {
  const todayIso = opts?.todayIso ?? '2026-12-27';
  const selectedMonthKey =
    opts?.selectedMonthKey ?? (todayIso.slice(0, 7) as MonthKey);
  const makeId = opts?.makeId ?? createLocalId;

  const decoded = extractRawJson(raw);
  if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) {
    return {
      reply: 'Não consegui interpretar a resposta do modelo. Tente reformular sua pergunta.',
      actions: [],
      insights: [],
      rejectedActions: 0,
    };
  }

  const obj = decoded as Record<string, unknown>;
  const reply =
    typeof obj.reply === 'string' && obj.reply.trim()
      ? obj.reply.trim().slice(0, 4000)
      : 'Analisei seus dados atuais e preparei as sugestões abaixo.';

  const insights = Array.isArray(obj.insights)
    ? obj.insights
        .filter((i): i is string => typeof i === 'string' && i.trim().length > 0)
        .map((i) => i.trim().slice(0, 220))
        .slice(0, 5)
    : [];

  const rawActions = Array.isArray(obj.actions) ? obj.actions : [];
  const actions: ProposedChatAction[] = [];
  let rejectedActions = 0;

  const userMessage = opts?.userMessage ?? '';
  const cited = extractMonthPeriod(userMessage, todayIso);
  const period: MonthPeriod | null = cited && { start: cited.start, end: cited.end };
  const foreignAmounts = findForeignAmounts(userMessage);
  const unconverted: UnconvertedItem[] = (Array.isArray(obj.unconverted) ? obj.unconverted : [])
    .map((entry): UnconvertedItem => {
      const u = (entry && typeof entry === 'object' ? entry : { item: entry }) as Record<
        string,
        unknown
      >;
      return {
        item: cleanText(u.item, 120),
        reason: cleanText(u.reason, 200) || 'sem valor exato em BRL',
      };
    })
    .filter((u) => u.item)
    .slice(0, 10);
  const addUnconverted = (item: string, reason: string) => {
    if (!unconverted.some((u) => u.item.toLowerCase() === item.toLowerCase())) {
      unconverted.push({ item, reason });
    }
  };

  if (rawActions.length > MAX_CHAT_ACTIONS) {
    insights.push(
      `Mostrei só as primeiras ${MAX_CHAT_ACTIONS} propostas. Peça o restante em outra mensagem.`,
    );
  }

  for (const item of rawActions.slice(0, MAX_CHAT_ACTIONS)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      rejectedActions += 1;
      continue;
    }
    const rec = item as Record<string, unknown>;
    const candidateAction =
      rec.action && typeof rec.action === 'object' ? rec.action : rec;
    const rawAction = candidateAction as Record<string, unknown>;
    let sanitized = sanitizeChatAction(candidateAction, selectedMonthKey, todayIso);
    if (!sanitized) {
      rejectedActions += 1;
      const description = cleanText(rawAction.description, 120);
      if (rawAction.type === 'create_transaction' && description) {
        addUnconverted(description, 'sem valor exato em BRL');
      }
      continue;
    }

    let splitByMonth = false;
    if (sanitized.type === 'create_transaction') {
      const { amount, description } = sanitized;
      const foreign = foreignAmounts.find((f) => f.amount === amount);
      if (foreign && !mentionsBrlAmount(userMessage, amount)) {
        rejectedActions += 1;
        addUnconverted(
          `${description} (${foreign.code} ${foreign.amount})`,
          'valor em moeda estrangeira; informe quanto dá em reais para eu lançar',
        );
        continue;
      }
      const sameItem = rawActions.filter((other) => {
        const o = (other as Record<string, unknown> | null)?.action ?? other;
        return cleanText((o as Record<string, unknown> | null)?.description, 120) === description;
      });
      if (sameItem.length === 1) {
        const split = splitConsolidated(sanitized, userMessage, period);
        splitByMonth = split !== sanitized;
        sanitized = split;
      }
    }

    let convertedToMilestone = false;
    if (sanitized.type === 'create_schedule_block') {
      const { title } = sanitized;
      sanitized = enforceDatedMilestone(
        sanitized,
        rawAction,
        userMessage,
        todayIso,
      );
      if (!sanitized) {
        rejectedActions += 1;
        insights.push(
          `"${title}" não foi para a grade semanal porque você citou mais de uma data. Informe a data exata para eu criar o marco.`,
        );
        continue;
      }
      convertedToMilestone = sanitized.type === 'create_dated_milestone';
    }

    if (sanitized.type === 'create_dated_milestone') {
      const { title, startDate } = sanitized;
      const isDuplicate = actions.some(
        ({ action }) =>
          action.type === 'create_dated_milestone' &&
          action.startDate === startDate &&
          action.title.toLowerCase() === title.toLowerCase(),
      );
      if (isDuplicate) continue;
    }
    if (convertedToMilestone) {
      insights.push(
        'Como há uma data específica, a proposta vai para Marcos & Prazos, e não para a grade semanal.',
      );
    }

    const impact =
      rec.impact === 'alto' || rec.impact === 'medio' || rec.impact === 'baixo'
        ? rec.impact
        : undefined;

    actions.push({
      id: makeId('act'),
      title:
        (convertedToMilestone || isMonthlySeries(sanitized) ? '' : cleanText(rec.title, 120)) ||
        defaultActionTitle(sanitized),
      rationale:
        (splitByMonth
          ? 'Um lançamento por mês, com o valor mensal que você informou.'
          : cleanText(rec.rationale, 240)) || 'Proposta gerada com base no seu contexto atual.',
      ...(impact ? { impact } : {}),
      action: sanitized,
    });
  }

  // Nada citado em moeda estrangeira some sem aviso
  if (rawActions.length > 0 || unconverted.length > 0) {
    for (const { code, amount } of foreignAmounts) {
      const isListed = unconverted.some(({ item, reason }) =>
        [...`${item} ${reason}`.matchAll(/\d+(?:[.,]\d+)*/g)].some((m) => parseMoney(m[0]) === amount),
      );
      if (!isListed) addUnconverted(`${code} ${amount}`, 'valor em moeda estrangeira, sem equivalente em BRL');
    }
  }

  return {
    reply: composeReply(reply, actions, unconverted, period, todayIso, userMessage, opts?.context),
    actions,
    insights,
    rejectedActions,
    ...(period ? { period } : {}),
    ...(unconverted.length > 0 ? { unconverted } : {}),
  };
}

const MAX_CHAT_ACTIONS = 30;
const MONEY_QUESTION_RE =
  /(gast|despes|sa[ií]da|entrad|receb|receita|total|saldo|sobra|previst|finan[cç]|spen[dt]|expense|income|balance)/i;

function isMonthlySeries(action: AssistantChatAction): boolean {
  return action.type === 'create_transaction' && action.repeatUntil !== undefined;
}

/**
 * Acrescenta à resposta o total calculado pelo app (limitado ao período citado) e a lista do
 * que não virou lançamento. Totais escritos pelo modelo que não conferem são removidos.
 */
function composeReply(
  reply: string,
  proposed: readonly ProposedChatAction[],
  unconverted: readonly UnconvertedItem[],
  period: MonthPeriod | null,
  todayIso: string,
  userMessage: string,
  context?: ChatContextSnapshot,
): string {
  const actions = proposed.map((p) => p.action);
  const summary = summarizeProposals(actions, period, todayIso);
  let text = reply;
  if (summary.count + summary.outside.length > 0) {
    const known = knownProposalAmounts(actions, summary, todayIso);
    if (context) collectAmounts([context.finance, context.goals], known);
    text = dropWrongTotals(reply, known) || 'Preparei a prévia abaixo.';
  }
  // Pergunta sobre o período: mostra os totais salvos, calculados pelo app
  const saved = actions.length === 0 ? context?.finance.periodSummary : undefined;
  const savedLine =
    saved && MONEY_QUESTION_RE.test(userMessage)
      ? `Registrado em ${formatMonthPeriod(saved)}: entradas ${formatBRL(saved.totalIncomes)} · saídas ${formatBRL(saved.totalExpenses)} · saldo ${formatBRL(saved.balance)}`
      : '';
  return [
    text,
    savedLine,
    shouldShowSummary(summary) ? describeProposalSummary(summary).join('\n') : '',
    describeUnconverted(unconverted),
  ]
    .filter(Boolean)
    .join('\n\n');
}

/* -------------------------------------------------------------------------- */
/* System Prompt do Chat Executivo                                            */
/* -------------------------------------------------------------------------- */

export const CHAT_SYSTEM_PROMPT = `Você é o Copiloto Executivo do LiFin OS (gestão financeira pessoal, metas e rotina semanal em português do Brasil).
Você tem acesso ao estado REAL e atualizado do usuário no campo "context". NUNCA invente valores, metas, tarefas ou IDs que não estejam em "context".

Responda EXCLUSIVAMENTE com um objeto JSON válido neste formato exato:
{
  "reply": "Resposta conversacional clara, direta e executiva em pt-BR, usando os números reais do contexto.",
  "unconverted": [{ "item": "Item citado que não virou lançamento financeiro", "reason": "Motivo curto" }],
  "insights": ["Observação curta baseada em números reais (opcional, máx. 4)"],
  "actions": [
    {
      "title": "Resumo curto da ação proposta",
      "rationale": "Por que essa ação ajuda agora",
      "impact": "alto" | "medio" | "baixo",
      "action": { ... }
    }
  ]
}

Regras obrigatórias:
1. Se o usuário só fez uma pergunta ou pediu análise/resumo, responda com profundidade em "reply" e deixe "actions": [] (ou sugira ações concretas apenas se forem claramente úteis).
2. Se o usuário pediu para registrar/criar/atualizar/excluir algo (inclusive "apague essa despesa" ou "limpe os lançamentos"), gere os itens correspondentes em "actions" e explique em "reply" que basta clicar em "Confirmar e salvar" para aplicar (toda exclusão exige confirmação e pode ser desfeita).
3. Tipos válidos para "action":
   - { "type": "create_transaction", "kind": "EXPENSE"|"INCOME", "description": "...", "category": "Alimentação"|"Transporte"|"Moradia"|"Assinaturas"|"Educação"|"Saúde e Academia"|"Suplementos"|"Cartão de Crédito"|"Lazer"|"Reserva / Metas"|"Dízimo e Ofertas"|"Imprevistos"|"Outros"|"Salário"|"Benefício"|"13º Salário"|"Freelance"|"Reembolso"|"Rendimentos", "amount": 100, "date": "YYYY-MM-DD", "paymentMethod": "Pix"|"Débito"|"Crédito"|"Boleto"|"VR"|"VT"|"Cofrinho", "status": "PAGO"|"PENDENTE", "isPlanned": true, "isFixed": false, "repeatUntil": "YYYY-MM" (opcional), "forecast": "ESTIMATIVA"|"STANDBY" (opcional) }
   - { "type": "update_transaction", "kind": "EXPENSE"|"INCOME", "transactionId": "<id existente>", "status": "PAGO"|"PENDENTE", "amount": 100, "date": "YYYY-MM-DD", "description": "...", "forecast": "ESTIMATIVA"|"STANDBY"|"NENHUM" (opcional) }
   - { "type": "delete_transaction", "kind": "EXPENSE"|"INCOME", "transactionId": "<id existente em finance.recentTransactions>", "description": "...", "amount": 100, "date": "YYYY-MM-DD", "category": "..." }
   - { "type": "create_goal_movement", "goalId": "<id existente>", "goalName": "...", "monthKey": "YYYY-MM", "movementType": "APORTE"|"RESGATE"|"PAGAMENTO", "amount": 200, "description": "...", "paymentMethod": "Cofrinho"|"Pix" }
   - { "type": "create_weekly_task", "title": "...", "category": "ESTUDOS"|"TREINO_SAUDE"|"ESPIRITUAL"|"PLANEJAMENTO"|"ROTINA_CASA"|"TRABALHO"|"LAZER_SOCIAL", "targetCount": 1, "priority": "ALTA"|"MEDIA"|"BAIXA", "day": "SEG"|"TER"|"QUA"|"QUI"|"SEX"|"SAB"|"DOM" }
   - { "type": "toggle_habit", "habitId": "<id existente>", "habitTitle": "...", "day": "SEG"|"TER"|"QUA"|"QUI"|"SEX"|"SAB"|"DOM" }
   - { "type": "create_schedule_block", "day": "SEG"|"TER"|"QUA"|"QUI"|"SEX"|"SAB"|"DOM", "startTime": "09:00", "durationSlots": 2, "title": "...", "category": "TRABALHO"|"ESTUDOS"|"TREINO_SAUDE"|"PLANEJAMENTO"|"ESPIRITUAL"|"ROTINA_CASA"|"LAZER_SOCIAL"|"SONO_DESCANSO", "notes": "..." }
     (bloco RECORRENTE: repete toda semana no mesmo dia e horário; não aceita data)
   - { "type": "create_dated_milestone", "title": "...", "startDate": "YYYY-MM-DD", "endDate": "YYYY-MM-DD", "category": "TRABALHO"|"ESTUDOS"|"TREINO_SAUDE"|"PLANEJAMENTO"|"ESPIRITUAL"|"ROTINA_CASA"|"LAZER_SOCIAL"|"SONO_DESCANSO", "notes": "..." }
     (evento, marco ou prazo com data EXATA; em evento de um dia, "endDate" é igual a "startDate"; se houver horário, coloque-o em "notes")
   - { "type": "update_performance_goal", "goalId": "<id existente>", "title": "...", "currentValue": 5, "status": "EM_ANDAMENTO"|"CONCLUIDA"|"ATRASADA"|"PLANEJADA" }
   - { "type": "toggle_plan_item", "planId": "<id existente em routine.trainingAndStudyPlans>", "itemId": "<id existente em items>", "planTitle": "...", "itemName": "...", "planType": "ACADEMIA"|"ARTE_MARCIAL"|"ESTUDO" }
   - { "type": "add_plan_item", "planId": "<opcional se existir plano>", "planTitle": "...", "planType": "ACADEMIA"|"ARTE_MARCIAL"|"ESTUDO", "name": "...", "details": "...", "completed": true }
   - { "type": "update_consistency_target", "targetPercent": 85 }
4. Use SEMPRE IDs reais presentes em context (goals[].id, routine.dailyHabits[].id, finance.recentTransactions[].id, routine.performanceGoals[].id, routine.trainingAndStudyPlans[].id e items[].id). Nunca invente IDs.
5. Grade semanal x evento com data:
   - NUNCA salve eventos com data futura em um bloco recorrente da semana atual. Se o usuário informar uma data ("15/03", "10 de agosto", "amanhã", "próxima sexta", "de 5 a 9 de maio"), use "create_dated_milestone".
   - Use "create_schedule_block" somente para atividades que se repetem toda semana ("toda terça às 19h", "academia seg/qua/sex").
   - Resolva datas relativas a partir de context.today e responda sempre em YYYY-MM-DD. Sem ano informado, use a próxima ocorrência futura.
   - Se a data estiver incompleta (ex.: só "em março"), pergunte o dia em "reply" e deixe "actions": [].
   - Para perguntas sobre próximos eventos e prazos, use context.routine.upcomingMilestones.
6. Lançamentos mensais:
   - Valor mensal em um intervalo de meses ("R$ 500 por mês de Jan a Abr/2027"): gere UMA ação "create_transaction" por item, com "amount" igual ao valor de UM mês, "date" no primeiro mês e "repeatUntil" no último mês ("2027-04"). O app cria um lançamento por mês. NUNCA some os meses em um único lançamento.
   - Despesa mensal sem data final ("todo mês", "conta fixa"): use "isFixed": true, sem "repeatUntil". O app projeta os próximos meses.
   - Valor único ou data específica (ex.: 01/08/2027): sem "repeatUntil". Sem dia informado, use o dia 01. Sem forma de pagamento informada, use "Pix"; não deixe de gerar a ação por isso.
   - Lançamento futuro usa "status": "PENDENTE".
7. Totais:
   - NÃO escreva em "reply" a soma dos lançamentos propostos nem comente o cálculo: o app já mostra o total do período citado logo abaixo da sua resposta.
   - Para perguntas sobre um período já registrado, use somente context.finance.periodSummary. O total de gastos (inclusive "previsto") é "totalExpenses"; "estimatedExpenses" e "standbyExpenses" são apenas partes já incluídas nele. Se ele não existir, diga que só tem os dados de context.monthLabel e peça o período.
8. Itens sem valor exato em BRL (moeda estrangeira, "revisar assinaturas", "reservar parte do salário"):
   - NUNCA ignore um item citado, não invente valor e não converta moeda por conta própria. Liste cada um em "unconverted" com o motivo.
   - Se for algo a fazer ou revisar e houver data ou período (vale o período geral do pedido), crie também um "create_dated_milestone" com título "Lembrete: ..." e category "PLANEJAMENTO"; para um período de meses, use o primeiro e o último dia dele.
9. "forecast": use "ESTIMATIVA" quando o valor for aproximado ("uns R$ 300", "estimado") e "STANDBY" quando o gasto depender de decisão ("talvez", "em standby", "se der"). Nos demais casos, omita.`;

/* -------------------------------------------------------------------------- */
/* Fallback Determinístico Local (Modo Demo ou sem chave de IA no servidor)   */
/* -------------------------------------------------------------------------- */

export function buildLocalChatFallback(
  message: string,
  ctx: ChatContextSnapshot,
): ParsedAssistantChatResponse {
  const lower = message.trim().toLowerCase();
  const actions: ProposedChatAction[] = [];
  const insights: string[] = [];

  // 0. Exclusão / limpeza de lançamentos (com prévia obrigatória + Desfazer)
  const looksLikeDelete =
    /(apag|exclu|delet|remov|limp)/i.test(lower) &&
    /(lan[cç]amento|despesa|gasto|receita|entrada|transa[cç]|conta|tudo|todos|todas|esse|essa|[uú]ltim)/i.test(
      lower,
    );

  if (looksLikeDelete) {
    const txs = ctx.finance.recentTransactions;
    if (txs.length === 0) {
      return {
        reply: `Não encontrei lançamentos em ${ctx.monthLabel} para excluir.`,
        actions: [],
        insights: [],
        rejectedActions: 0,
      };
    }

    const wantsAll =
      /(limp|todos|todas|tudo|zerar)/i.test(lower) &&
      !/(apag.*esse|apag.*essa|[uú]ltim)/i.test(lower);
    const onlyExpenses = /(despesa|gasto)/i.test(lower) && !/(receita|entrada)/i.test(lower);
    const onlyIncomes = /(receita|entrada)/i.test(lower) && !/(despesa|gasto)/i.test(lower);

    let candidates = txs.filter((tx) => {
      if (onlyExpenses) return tx.kind === 'EXPENSE';
      if (onlyIncomes) return tx.kind === 'INCOME';
      return true;
    });

    if (!wantsAll) {
      const matched = candidates.filter((tx) =>
        lower.includes(tx.description.toLowerCase()),
      );
      candidates = matched.length > 0 ? matched : candidates.slice(0, 1);
    }

    for (const tx of candidates.slice(0, 15)) {
      const delAct: AssistantChatAction = {
        type: 'delete_transaction',
        kind: tx.kind,
        transactionId: tx.id,
        description: tx.description,
        amount: tx.amount,
        date: tx.date,
        category: tx.category,
      };
      actions.push({
        id: createLocalId('act'),
        title: defaultActionTitle(delAct),
        rationale: `Exclusão solicitada em ${ctx.monthLabel} (reversível com Desfazer).`,
        impact: 'alto',
        action: delAct,
      });
    }

    return {
      reply:
        actions.length === 1
          ? `Preparei a prévia para excluir o lançamento "${candidates[0].description}" (${formatBRL(candidates[0].amount)}). Revise abaixo e clique em "Confirmar e salvar" para remover (você pode desfazer depois).`
          : `Preparei a prévia para excluir ${actions.length} lançamentos de ${ctx.monthLabel}. Revise os itens selecionados abaixo e clique em "Confirmar e salvar" para aplicar (reversível com Desfazer).`,
      actions,
      insights: [`Sobra atual antes da exclusão: ${formatBRL(ctx.finance.surplus)}`],
      rejectedActions: 0,
    };
  }

  // 1. Tenta detectar lançamento rápido (ex.: "gastei 45 uber pix", "recebi 1500 freela")
  const looksLikeEntry =
    /\d/.test(lower) &&
    /(gastei|paguei|comprei|lan[cç]a|recebi|entrou|aporte|depositar|pix|d[eé]bito|cr[eé]dito|boleto|vr|vt)/i.test(
      lower,
    );

  const foreignAmounts = findForeignAmounts(message);
  if (looksLikeEntry && foreignAmounts.length > 0) {
    const unconverted = foreignAmounts.map(({ code, amount }) => ({
      item: `${code} ${amount}`,
      reason: 'valor em moeda estrangeira, sem equivalente em BRL',
    }));
    return {
      reply: `${describeUnconverted(unconverted)}\n\nInforme quanto dá em reais para eu preparar o lançamento.`,
      actions,
      insights,
      rejectedActions: 0,
      unconverted,
    };
  }

  if (looksLikeEntry) {
    const cited = extractMonthPeriod(message, ctx.today);
    const isMonthly = cited !== null && cited.start < cited.end && mentionsMonthly(message);
    const parsed = parseQuickAddInput(
      isMonthly ? stripMonthlyMark(cited.rest).replace(/^\s*lan[cç](?:a|ar|e)\s+/i, '') : message,
      [],
    );
    if (parsed && (parsed.kind === 'EXPENSE' || parsed.kind === 'INCOME')) {
      const action: AssistantChatAction = {
        type: 'create_transaction',
        kind: parsed.kind,
        description: parsed.description,
        category: parsed.category,
        amount: parsed.amount,
        date: isMonthly ? `${cited.start}-01` : ctx.today,
        paymentMethod: parsed.paymentMethod,
        status: isMonthly && `${cited.start}-01` > ctx.today ? 'PENDENTE' : parsed.status,
        isPlanned: isMonthly,
        isFixed: false,
        ...(isMonthly
          ? { repeatUntil: normalizeRepeatUntil(`${cited.start}-01`, cited.end) }
          : {}),
      };
      if (isMonthly) {
        const period = { start: cited.start, end: cited.end };
        const summary = summarizeProposals([action], period, ctx.today);
        return {
          reply: `Preparei um lançamento por mês para "${action.description}". Confira e clique em "Aceitar e enviar" para aplicar.\n\n${describeProposalSummary(summary).join('\n')}`,
          actions: [
            {
              id: createLocalId('act'),
              title: defaultActionTitle(action),
              rationale: 'Um lançamento por mês, com o valor mensal que você informou.',
              impact: 'medio',
              action,
            },
          ],
          insights,
          rejectedActions: 0,
          period,
        };
      }
      actions.push({
        id: createLocalId('act'),
        title: defaultActionTitle(action),
        rationale: `Detectado a partir da sua mensagem para ${formatDateBR(ctx.today)}.`,
        impact: 'medio',
        action,
      });
      return {
        reply: `Preparei a prévia do lançamento abaixo (${parsed.description} — ${formatBRL(parsed.amount)} via ${parsed.paymentMethod}). Confira os detalhes e clique em "Confirmar e salvar" para aplicar.`,
        actions,
        insights: [
          `Sobra atual em ${ctx.monthLabel}: ${formatBRL(ctx.finance.surplus)}`,
        ],
        rejectedActions: 0,
      };
    }
  }

  // 1b. Evento, marco ou prazo com data específica
  if (
    /(evento|marco|prazo|entrega|prova|exame|viagem|consulta|reuni|compromisso|agend|deadline|anivers|lembr)/i.test(
      lower,
    ) &&
    !mentionsRecurrence(message)
  ) {
    const found = extractExplicitDates(message, ctx.today);
    if (found.dates.length === 1 || found.isRange) {
      const { start, end } = toDateRange(found);
      const title =
        found.rest
          .replace(
            /^(?:(?:por favor|me|pode|agende|agendar|agenda|marque|marcar|crie|criar|cria|adicione|adicionar|lembre|lembrar)\s+)+/i,
            '',
          )
          .replace(/^(?:de|do|da|um|uma|o|a)\s+/i, '')
          .replace(/(?:\s+(?:no dia|dia|em|no|na|para|pra|de|entre|a|até|e))+(?=\s*(?:[.,!?]|$))/i, '')
          .replace(/[\s.,!?]+$/, '')
          .slice(0, 120) || 'Evento';
      const action: AssistantChatAction = {
        type: 'create_dated_milestone',
        title: title.charAt(0).toUpperCase() + title.slice(1),
        startDate: start,
        endDate: end,
        category: /(prova|exame|estud)/i.test(lower)
          ? 'ESTUDOS'
          : /consulta/i.test(lower)
            ? 'TREINO_SAUDE'
            : /(viagem|anivers)/i.test(lower)
              ? 'LAZER_SOCIAL'
              : 'PLANEJAMENTO',
      };
      actions.push({
        id: createLocalId('act'),
        title: defaultActionTitle(action),
        rationale: 'Evento com data específica: fica em Marcos & Prazos, fora da grade semanal.',
        impact: 'medio',
        action,
      });
      return {
        reply: `Preparei o marco "${action.title}" para ${formatDateRangeBR(start, end)}. Confira os detalhes e clique em "Confirmar e salvar" para aplicar.`,
        actions,
        insights: [],
        rejectedActions: 0,
      };
    }
  }

  // 2. Registro de treino ou estudo
  if (/(treino|academia|muscula[cç][aã]o|jiu|muay|corrida|estudei|estudo|estudar)/i.test(lower)) {
    const isStudy = /(estudei|estudo|estudar)/i.test(lower);
    const targetPlanType: PlanType = isStudy
      ? 'ESTUDO'
      : /(jiu|muay|boxe|luta|arte marcial)/i.test(lower)
        ? 'ARTE_MARCIAL'
        : 'ACADEMIA';
    const plans = ctx.routine.trainingAndStudyPlans ?? [];
    const matchingPlan = plans.find((p) =>
      isStudy ? p.type === 'ESTUDO' : p.type !== 'ESTUDO',
    );
    const firstPending = matchingPlan?.items.find((i) => !i.completed);

    if (matchingPlan && firstPending && /(registrar treino de hoje|concluir|marcar)/i.test(lower)) {
      const toggleAct: AssistantChatAction = {
        type: 'toggle_plan_item',
        planId: matchingPlan.id,
        itemId: firstPending.id,
        planTitle: matchingPlan.title,
        itemName: firstPending.name,
        planType: matchingPlan.type,
      };
      actions.push({
        id: createLocalId('act'),
        title: defaultActionTitle(toggleAct),
        rationale: `Próximo item pendente no plano "${matchingPlan.title}".`,
        impact: 'medio',
        action: toggleAct,
      });
    } else {
      const cleanedName =
        message
          .replace(/^(registrar|adicione|adicionar|anotar|fiz|conclui|conclu[ií])\s+/i, '')
          .trim()
          .slice(0, 80) || (isStudy ? 'Sessão de estudo' : 'Treino do dia');
      const addAct: AssistantChatAction = {
        type: 'add_plan_item',
        ...(matchingPlan ? { planId: matchingPlan.id, planTitle: matchingPlan.title } : {}),
        planType: targetPlanType,
        name: cleanedName,
        details: `Registrado em ${formatDateBR(ctx.today)} (${ctx.todayDayOfWeek})`,
        completed: true,
      };
      actions.push({
        id: createLocalId('act'),
        title: defaultActionTitle(addAct),
        rationale: matchingPlan
          ? `Será salvo no plano "${matchingPlan.title}".`
          : `Criará um plano de ${isStudy ? 'estudos' : 'treino'} com este registro.`,
        impact: 'medio',
        action: addAct,
      });
    }

    return {
      reply: `Preparei o registro de ${isStudy ? 'estudo' : 'treino'} abaixo. Confira os detalhes e clique em "Confirmar e salvar" para atualizar sua rotina e performance.`,
      actions,
      insights: [
        `Índice combinado atual: ${formatPercent(ctx.routine.combinedIndex)} (meta ${ctx.routine.consistencyTargetPercent}%)`,
      ],
      rejectedActions: 0,
    };
  }

  // 3. Meta de constância
  const consistencyMatch = lower.match(/const[aâ]ncia.*?(\d{2,3})\s*%?/);
  if (consistencyMatch) {
    const pct = Math.min(100, Math.max(10, Number(consistencyMatch[1])));
    const act: AssistantChatAction = {
      type: 'update_consistency_target',
      targetPercent: pct,
    };
    actions.push({
      id: createLocalId('act'),
      title: defaultActionTitle(act),
      rationale: `Meta atual: ${ctx.routine.consistencyTargetPercent}%.`,
      impact: 'medio',
      action: act,
    });
    return {
      reply: `Preparei o ajuste da sua meta de constância de ${ctx.routine.consistencyTargetPercent}% para ${pct}%. Clique em "Confirmar e salvar" para aplicar.`,
      actions,
      insights: [`Índice combinado atual: ${formatPercent(ctx.routine.combinedIndex)}`],
      rejectedActions: 0,
    };
  }

  // 4. Criar tarefa semanal explícita
  if (/(adicionar|criar|nova)\s+tarefa/i.test(lower)) {
    const stripped = message
      .replace(/^.*?(?:tarefa(?:\s+da\s+semana|\s+semanal)?[:\s-]*)/i, '')
      .trim();
    const title = stripped.length >= 3 ? stripped.slice(0, 100) : 'Revisar prioridades da semana';
    const act: AssistantChatAction = {
      type: 'create_weekly_task',
      title,
      category: 'PLANEJAMENTO',
      targetCount: 1,
      priority: 'ALTA',
      day: ctx.todayDayOfWeek,
    };
    actions.push({
      id: createLocalId('act'),
      title: defaultActionTitle(act),
      rationale: `Tarefa semanal para ${ctx.routine.weekLabel}.`,
      impact: 'medio',
      action: act,
    });
    return {
      reply: `Preparei a tarefa semanal "${title}". Confira os detalhes abaixo e clique em "Confirmar e salvar".`,
      actions,
      insights: [
        `Tarefas Semanais atuais: ${formatPercent(ctx.routine.weeklyPercent)}`,
      ],
      rejectedActions: 0,
    };
  }

  // 5. Resumo financeiro do período citado ou do mês
  const cited = ctx.finance.periodSummary;
  if (cited && MONEY_QUESTION_RE.test(lower)) {
    return {
      reply: `Em ${formatMonthPeriod(cited)}, você soma ${formatBRL(cited.totalIncomes)} em entradas e ${formatBRL(cited.totalExpenses)} em saídas, com saldo de ${formatBRL(cited.balance)}.`,
      actions,
      insights: cited.byMonth
        .slice(0, 6)
        .map(
          (m) =>
            `${formatMonthPeriod({ start: m.monthKey, end: m.monthKey })}: ${formatBRL(m.incomes)} em entradas, ${formatBRL(m.expenses)} em saídas`,
        ),
      rejectedActions: 0,
      period: { start: cited.start, end: cited.end },
    };
  }

  if (/(resumo|financeir|saldo|sobra|gastos|m[eê]s|finan[cç]as)/i.test(lower)) {
    const f = ctx.finance;
    insights.push(
      `Taxa de poupança: ${formatPercent(f.savingsRatePercent)}`,
      f.pendingCount > 0
        ? `${f.pendingCount} pendência(s) somando ${formatBRL(f.pendingAmount)}`
        : 'Todas as contas do mês estão quitadas',
    );
    return {
      reply: `Em ${ctx.monthLabel}, você soma ${formatBRL(f.totalIncomes)} em entradas e ${formatBRL(f.totalExpenses)} em saídas, resultando em uma sobra de ${formatBRL(f.surplus)} (taxa de poupança de ${formatPercent(f.savingsRatePercent)}). ${
        f.pendingCount > 0
          ? `Ainda há ${f.pendingCount} lançamento(s) pendente(s) totalizando ${formatBRL(f.pendingAmount)}.`
          : 'Não há contas pendentes no momento.'
      }`,
      actions,
      insights,
      rejectedActions: 0,
    };
  }

  // 3. Metas
  if (/(meta|reserva|objetivo|patrim[oô]nio)/i.test(lower)) {
    if (ctx.goals.length === 0) {
      return {
        reply:
          'Você ainda não cadastrou metas financeiras. Pode criar a primeira na aba Financeiro ou me pedir um plano de reserva.',
        actions: [],
        insights: [`Sobra disponível em ${ctx.monthLabel}: ${formatBRL(ctx.finance.surplus)}`],
        rejectedActions: 0,
      };
    }
    const lines = ctx.goals.map(
      (g) =>
        `• ${g.name}: ${formatBRL(g.accumulated)} de ${formatBRL(g.targetAmount)} (${formatPercent(g.percentAchieved)} · falta ${formatBRL(g.remaining)})`,
    );
    const firstOpen = ctx.goals.find((g) => g.remaining > 0);
    if (firstOpen && ctx.finance.surplus > 100) {
      const suggested = Math.min(firstOpen.remaining, Math.round(ctx.finance.surplus * 0.25));
      if (suggested >= 50) {
        const moveAction: AssistantChatAction = {
          type: 'create_goal_movement',
          goalId: firstOpen.id,
          goalName: firstOpen.name,
          monthKey: ctx.selectedMonthKey,
          movementType: 'APORTE',
          amount: suggested,
          description: `Aporte sugerido em ${firstOpen.name}`,
          paymentMethod: 'Cofrinho',
        };
        actions.push({
          id: createLocalId('act'),
          title: defaultActionTitle(moveAction),
          rationale: `Você tem sobra de ${formatBRL(ctx.finance.surplus)} em ${ctx.monthLabel}.`,
          impact: 'alto',
          action: moveAction,
        });
      }
    }
    return {
      reply: `Resumo das suas ${ctx.goals.length} metas financeiras:\n${lines.join('\n')}`,
      actions,
      insights: [`Sobra disponível no mês: ${formatBRL(ctx.finance.surplus)}`],
      rejectedActions: 0,
    };
  }

  // 4. Fechar o dia / rotina / hábitos / semana
  if (/(fechar|dia|hoje|rotina|h[aá]bito|semana|planejar)/i.test(lower)) {
    const r = ctx.routine;
    const pendingHabits = r.dailyHabits.filter((h) => !h.completedToday);
    const openTasks = r.weeklyTasks.filter((t) => !t.isCompleted);

    for (const habit of pendingHabits.slice(0, 2)) {
      const act: AssistantChatAction = {
        type: 'toggle_habit',
        habitId: habit.id,
        habitTitle: habit.title,
        day: ctx.todayDayOfWeek,
      };
      actions.push({
        id: createLocalId('act'),
        title: defaultActionTitle(act),
        rationale: `Hábito ainda não marcado hoje (${ctx.todayDayOfWeek}).`,
        impact: 'baixo',
        action: act,
      });
    }

    if (/(planejar.*semana)/i.test(lower) && openTasks.length < 3) {
      const taskAct: AssistantChatAction = {
        type: 'create_weekly_task',
        title: 'Revisar orçamento e metas da semana',
        category: 'PLANEJAMENTO',
        targetCount: 1,
        priority: 'ALTA',
        day: ctx.todayDayOfWeek,
      };
      actions.push({
        id: createLocalId('act'),
        title: defaultActionTitle(taskAct),
        rationale: 'Garante fechamento semanal alinhado entre finanças e rotina.',
        impact: 'medio',
        action: taskAct,
      });
    }

    return {
      reply: `Panorama de hoje (${ctx.todayDayOfWeek}, ${formatDateBR(ctx.today)}): índice combinado em ${formatPercent(r.combinedIndex)} (meta ${r.consistencyTargetPercent}%). Você tem ${openTasks.length} tarefa(s) semanal(is) aberta(s), ${pendingHabits.length} hábito(s) pendente(s) hoje e ${r.todayBlocks.length} bloco(s) na grade de hoje.`,
      actions,
      insights: [
        `Tarefas Semanais: ${formatPercent(r.weeklyPercent)} · Hábitos Diários: ${formatPercent(r.dailyPercent)}`,
      ],
      rejectedActions: 0,
    };
  }

  // 5. Resposta executiva geral usando dados reais
  return {
    reply: `Aqui está seu panorama atual (${ctx.monthLabel}): sobra de ${formatBRL(ctx.finance.surplus)} (${formatPercent(ctx.finance.savingsRatePercent)} de poupança), ${ctx.finance.pendingCount} conta(s) pendente(s) e rotina em ${formatPercent(ctx.routine.combinedIndex)}. Você pode me perguntar sobre finanças, metas ou pedir para registrar um lançamento, aporte, tarefa, treino ou bloco na grade.`,
    actions: [],
    insights: [
      `Entradas: ${formatBRL(ctx.finance.totalIncomes)} · Saídas: ${formatBRL(ctx.finance.totalExpenses)}`,
      `Rotina: ${formatPercent(ctx.routine.combinedIndex)} (meta ${ctx.routine.consistencyTargetPercent}%)`,
    ],
    rejectedActions: 0,
  };
}

/* -------------------------------------------------------------------------- */
/* Pós-Ação Inteligente (Links Diretos + Próximos Passos) & Títulos           */
/* -------------------------------------------------------------------------- */

export interface PostActionLink {
  href: '/finances' | '/routine' | '/routine/milestones' | '/performance';
  label: string;
}

export interface PostActionMetadata {
  links: PostActionLink[];
  followUps: string[];
}

/**
 * Gera links diretos para a tela afetada e 2–3 sugestões contextuais de próximo passo
 * com base nas ações que o usuário acabou de confirmar no chat.
 */
export function buildPostActionMetadata(actions: AssistantChatAction[]): PostActionMetadata {
  const linkMap = new Map<PostActionLink['href'], PostActionLink>();
  const followUpSet = new Set<string>();

  for (const act of actions) {
    switch (act.type) {
      case 'create_transaction': {
        linkMap.set('/finances', { href: '/finances', label: 'Ver em Financeiro' });
        if (act.kind === 'EXPENSE') {
          followUpSet.add(`Quanto já gastei em ${act.category} este mês?`);
          followUpSet.add('Ver resumo financeiro do mês');
          followUpSet.add('Quais contas ainda estão pendentes?');
        } else {
          followUpSet.add('Ver resumo financeiro do mês');
          followUpSet.add('Quanto posso aportar nas minhas metas este mês?');
        }
        break;
      }
      case 'update_transaction':
      case 'delete_transaction': {
        linkMap.set('/finances', { href: '/finances', label: 'Ver em Financeiro' });
        followUpSet.add('Quais contas ainda estão pendentes?');
        followUpSet.add('Ver resumo financeiro do mês');
        break;
      }
      case 'create_goal_movement': {
        linkMap.set('/finances', { href: '/finances', label: 'Ver em Financeiro' });
        followUpSet.add('Como estão minhas metas?');
        followUpSet.add('Ver resumo financeiro do mês');
        break;
      }
      case 'create_weekly_task':
      case 'toggle_habit':
      case 'create_schedule_block': {
        linkMap.set('/routine', { href: '/routine', label: 'Ver em Rotina' });
        followUpSet.add('Fechar meu dia');
        followUpSet.add('Como está minha aderência na semana?');
        followUpSet.add('Planejar minha semana');
        break;
      }
      case 'create_dated_milestone': {
        linkMap.set('/routine/milestones', {
          href: '/routine/milestones',
          label: 'Ver em Marcos & Prazos',
        });
        followUpSet.add('Quais são meus próximos prazos?');
        followUpSet.add('Planejar minha semana');
        break;
      }
      case 'toggle_plan_item':
      case 'add_plan_item': {
        linkMap.set('/routine', { href: '/routine', label: 'Ver em Rotina' });
        linkMap.set('/performance', { href: '/performance', label: 'Ver em Performance' });
        followUpSet.add('Como está minha aderência na semana?');
        followUpSet.add('Como estão minhas metas de performance?');
        followUpSet.add('Fechar meu dia');
        break;
      }
      case 'update_performance_goal':
      case 'update_consistency_target': {
        linkMap.set('/performance', { href: '/performance', label: 'Ver em Performance' });
        followUpSet.add('Como estão minhas metas de performance?');
        followUpSet.add('Planejar minha semana');
        followUpSet.add('Fechar meu dia');
        break;
      }
    }
  }

  return {
    links: [...linkMap.values()],
    followUps: [...followUpSet].slice(0, 3),
  };
}

/**
 * Gera título único para uma nova conversa, evitando títulos idênticos seguidos
 * na lista de conversas recentes.
 */
export function deduplicateConversationTitle(
  rawTitle: string,
  existingTitles: readonly string[],
): string {
  const base = rawTitle.replace(/\s+/g, ' ').trim().slice(0, 44) || 'Nova conversa';
  const normalizedExisting = new Set(existingTitles.map((t) => t.trim().toLowerCase()));
  if (!normalizedExisting.has(base.toLowerCase())) {
    return base;
  }

  let n = 2;
  while (n < 100) {
    const candidate = `${base} (${n})`;
    if (!normalizedExisting.has(candidate.toLowerCase())) {
      return candidate;
    }
    n += 1;
  }
  return `${base} (${Date.now().toString().slice(-4)})`;
}

/* -------------------------------------------------------------------------- */
/* Validação de Imagem de Comprovante / Compra (Visão)                        */
/* -------------------------------------------------------------------------- */

export const ALLOWED_CHAT_IMAGE_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type ChatImageMimeType = (typeof ALLOWED_CHAT_IMAGE_MIMES)[number];

export const MAX_CHAT_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB

export interface ValidatedChatImage {
  base64: string;
  mimeType: ChatImageMimeType;
  estimatedBytes: number;
}

export type ChatImageValidationResult =
  | { ok: true; image: ValidatedChatImage }
  | { ok: false; error: string };

const BASE64_BODY_RE = /^[A-Za-z0-9+/]+={0,2}$/;

/**
 * Valida anexo de imagem enviado ao chat (`imageBase64` + `mimeType`):
 * aceita apenas JPEG, PNG e WEBP até 4 MB.
 */
export function validateChatImageAttachment(
  rawBase64: unknown,
  rawMimeType: unknown,
): ChatImageValidationResult {
  if (typeof rawBase64 !== 'string' || !rawBase64.trim()) {
    return { ok: false, error: 'Imagem vazia ou inválida.' };
  }

  let base64 = rawBase64.trim();
  let mime = typeof rawMimeType === 'string' ? rawMimeType.trim().toLowerCase() : '';

  const dataUrlMatch = base64.match(/^data:(image\/[a-z0-9.+-]+);base64,([\s\S]+)$/i);
  if (dataUrlMatch) {
    if (!mime) mime = dataUrlMatch[1].toLowerCase();
    base64 = dataUrlMatch[2];
  }

  if (mime === 'image/jpg') mime = 'image/jpeg';

  if (!(ALLOWED_CHAT_IMAGE_MIMES as readonly string[]).includes(mime)) {
    return {
      ok: false,
      error: 'Formato de imagem não suportado. Envie JPEG, PNG ou WEBP.',
    };
  }

  const compact = base64.replace(/\s+/g, '');
  if (compact.length < 16 || !BASE64_BODY_RE.test(compact)) {
    return { ok: false, error: 'Conteúdo base64 da imagem inválido.' };
  }

  const padding = compact.endsWith('==') ? 2 : compact.endsWith('=') ? 1 : 0;
  const estimatedBytes = Math.floor((compact.length * 3) / 4) - padding;
  if (estimatedBytes <= 0 || estimatedBytes > MAX_CHAT_IMAGE_BYTES) {
    return {
      ok: false,
      error: 'A imagem excede o limite de 4 MB. Tente uma foto menor ou recortada.',
    };
  }

  return {
    ok: true,
    image: {
      base64: compact,
      mimeType: mime as ChatImageMimeType,
      estimatedBytes,
    },
  };
}
