import {
  DEFAULT_TIMEZONE,
  ensureMonthRecord,
  getCurrentMonthKey,
  getCurrentWeekStartDate,
} from '@/lib/dateUtils';
import {
  createEmptyFinanceYearData,
  createEmptyRoutineWeekData,
} from '@/lib/emptyState';
import {
  DEFAULT_PLAN_SUBSCRIPTION,
  sanitizePlanSubscription,
  type PlanSubscription,
} from '@/lib/plans';
import { DAILY_CATEGORIES_KEY } from '@/lib/routineCategories';
import type { MonthTemplate } from '@/lib/templates';
import { DEFAULT_DASHBOARD_CONFIG, type DashboardConfig } from '@/types/dashboard';
import type {
  ExpenseCategory,
  ExpenseItem,
  FinanceYearData,
  FinancialGoal,
  GoalCategory,
  GoalMovement,
  GoalMovementType,
  GoalPriority,
  IncomeCategory,
  IncomeItem,
  MonthKey,
  PaymentMethod,
  TransactionStatus,
} from '@/types/finance';
import {
  DEFAULT_PERFORMANCE_PREFS,
  type PerformancePreferences,
} from '@/types/performance';
import {
  DAYS_OF_WEEK,
  type DailyHabit,
  type DayOfWeek,
  type GoalStatus,
  type PerformanceArea,
  type PerformanceGoal,
  type RoadmapPhase,
  type RoutineCategoryConfig,
  type RoutineCategoryId,
  type RoutineWeekData,
  type RoutineWeekSnapshot,
  type DatedMilestone,
  type MilestoneStatus,
  type ScheduleBlock,
  type TimeSlot,
  type TrainingStudyPlan,
  type WeeklyTask,
} from '@/types/routine';
import type { AccountProfile } from '@/types/settings';

export interface BootstrapRawPayload {
  user: {
    id: string;
    email: string;
    displayName: string;
    avatarInitials: string;
    avatarUrl: string | null;
  };
  transactions: Array<{
    id: string;
    kind: 'INCOME' | 'EXPENSE';
    monthKey: string;
    description: string;
    category: string;
    amount: string | number;
    transactionDate: string;
    paidDate: string | null;
    paymentMethod: PaymentMethod;
    status: TransactionStatus;
    isPlanned: boolean;
    isFixed: boolean;
    fixedBillKey: string | null;
    goalId: string | null;
    goalMovementId: string | null;
    installmentCurrent: number | null;
    installmentTotal: number | null;
    notes: string | null;
  }>;
  goals: Array<{
    id: string;
    name: string;
    category: string;
    targetAmount: string | number;
    initialBalance: string | number;
    deadlineMonth: string | null;
    priority: GoalPriority;
    color: string;
    notes: string | null;
  }>;
  goalMovements: Array<{
    id: string;
    goalId: string;
    monthKey: string;
    date: string;
    type: GoalMovementType;
    amount: string | number;
    description: string;
    paymentMethod: PaymentMethod | null;
  }>;
  monthlyTemplates: Array<{
    id: string;
    name: string;
    incomes: MonthTemplate['incomes'];
    expenses: MonthTemplate['expenses'];
  }>;
  weeklyTasks: Array<{
    id: string;
    weekStartDate: string;
    title: string;
    category: string;
    day: DayOfWeek | null;
    targetCount: number;
    completedCount: number;
    progressPercent: number;
    isCompleted: boolean;
    priority: GoalPriority;
    notes: string | null;
  }>;
  dailyHabits: Array<{
    id: string;
    sortOrder: number;
    title: string;
    category: string;
    targetDaysPerWeek: number;
    isActive: boolean;
  }>;
  habitLogs: Array<{
    id: string;
    habitId: string;
    weekStartDate: string;
    logDate: string;
    dayOfWeek: DayOfWeek;
    completed: boolean;
  }>;
  scheduleBlocks: Array<{
    id: string;
    weekStartDate: string | null;
    day: DayOfWeek;
    startTime: string;
    durationSlots: number;
    title: string;
    category: string;
    notes: string | null;
  }>;
  datedMilestones?: Array<{
    id: string;
    startDate: string;
    endDate: string;
    title: string;
    category: string;
    notes: string | null;
    status?: MilestoneStatus;
  }>;
  trainingItems: Array<{
    id: string;
    planTitle: string;
    planType: 'ACADEMIA' | 'ARTE_MARCIAL';
    scheduleDays: DayOfWeek[];
    durationMinutes: number;
    focus: string;
    name: string;
    details: string;
    completed: boolean;
    sortOrder: number;
  }>;
  studyItems: Array<{
    id: string;
    planTitle: string;
    scheduleDays: DayOfWeek[];
    durationMinutes: number;
    focus: string;
    name: string;
    details: string;
    completed: boolean;
    sortOrder: number;
  }>;
  performanceGoals: Array<{
    id: string;
    title: string;
    area: PerformanceArea;
    metricLabel: string;
    currentValue: string | number;
    targetValue: string | number;
    unit: string;
    deadline: string;
    status: GoalStatus;
  }>;
  userPreferences: {
    timezone: string;
    currency: string;
    theme: string;
    density: string;
    consistencyTargetPercent: number;
    weeklyWeight: number;
    dailyWeight: number;
    monthlySavingsTarget: string | number;
    scheduleStartTime: string;
    scheduleEndTime: string;
    dashboardConfig: unknown;
    routineCategories: unknown;
    roadmap: unknown;
  } | null;
  subscription: {
    planTier: string;
    billingCycle: string;
    status?: string;
    source?: string;
    redeemedCode?: string | null;
    trialEndsAt?: string | Date | null;
    currentPeriodEnd?: string | Date | null;
    cancelAtPeriodEnd?: boolean;
    hasStripeCustomer?: boolean;
    hasStripeSubscription?: boolean;
    aiCopilotEnabled: boolean;
    customFeatures: string[];
    updatedAt?: string | Date;
  } | null;
}

export interface HydratedLifeOsState {
  financeData: FinanceYearData;
  routineData: RoutineWeekData;
  performancePrefs: PerformancePreferences;
  dashboardConfig: DashboardConfig;
  accountProfile: AccountProfile;
  planSubscription: PlanSubscription;
  customMonthTemplates: MonthTemplate[];
  theme: 'light' | 'dark' | 'system';
  density: 'comfortable' | 'compact';
  selectedMonthKey: MonthKey;
  weekStartDate: string;
}

function toNum(v: string | number | null | undefined, fallback = 0): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function emptyDaysMap(): Record<DayOfWeek, boolean> {
  return {
    SEG: false,
    TER: false,
    QUA: false,
    QUI: false,
    SEX: false,
    SAB: false,
    DOM: false,
  };
}

function isObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

/**
 * Converte o snapshot relacional de `GET /api/data/bootstrap` para o formato
 * reativo esperado pelo `LifeOsContext`.
 */
export function mapDatabaseBootstrapToLifeOs(
  raw: BootstrapRawPayload,
  options?: { currentMonthKey?: MonthKey; currentWeekStartDate?: string },
): HydratedLifeOsState {
  const prefs = raw.userPreferences;
  const timezone = prefs?.timezone || DEFAULT_TIMEZONE;
  const selectedMonthKey = options?.currentMonthKey ?? getCurrentMonthKey(timezone);
  const currentYear = Number(selectedMonthKey.split('-')[0]) || 2026;
  const weekStartDate = options?.currentWeekStartDate ?? getCurrentWeekStartDate(timezone);

  /* 1. FinanceData (Goals + GoalMovements + Transactions por MonthKey) */
  let financeData = createEmptyFinanceYearData(currentYear);
  financeData = ensureMonthRecord(financeData, selectedMonthKey).data;

  const movementsByGoal = new Map<string, GoalMovement[]>();
  for (const m of raw.goalMovements) {
    const list = movementsByGoal.get(m.goalId) ?? [];
    list.push({
      id: m.id,
      goalId: m.goalId,
      monthKey: m.monthKey as MonthKey,
      date: m.date,
      type: m.type,
      amount: toNum(m.amount),
      description: m.description,
      paymentMethod: m.paymentMethod ?? undefined,
    });
    movementsByGoal.set(m.goalId, list);
  }

  const goals: FinancialGoal[] = raw.goals.map((g) => ({
    id: g.id,
    name: g.name,
    category: g.category as GoalCategory,
    targetAmount: toNum(g.targetAmount),
    initialBalance: toNum(g.initialBalance),
    deadlineMonth: (g.deadlineMonth ?? undefined) as MonthKey | undefined,
    priority: g.priority,
    color: g.color,
    notes: g.notes ?? undefined,
    movements: movementsByGoal.get(g.id) ?? [],
  }));
  financeData.goals = goals;

  for (const tx of raw.transactions) {
    const mk = tx.monthKey as MonthKey;
    const ensured = ensureMonthRecord(financeData, mk);
    financeData = ensured.data;
    const rec = financeData.months[mk];

    if (tx.kind === 'INCOME') {
      const item: IncomeItem = {
        id: tx.id,
        monthKey: mk,
        description: tx.description,
        category: tx.category as IncomeCategory,
        amount: toNum(tx.amount),
        date: tx.transactionDate,
        paymentMethod: tx.paymentMethod,
        status: tx.status,
        isPlanned: tx.isPlanned,
        notes: tx.notes ?? undefined,
      };
      rec.incomes.push(item);
    } else {
      const item: ExpenseItem = {
        id: tx.id,
        monthKey: mk,
        description: tx.description,
        category: tx.category as ExpenseCategory,
        amount: toNum(tx.amount),
        dueDate: tx.transactionDate,
        paidDate: tx.paidDate ?? undefined,
        paymentMethod: tx.paymentMethod,
        status: tx.status,
        isPlanned: tx.isPlanned,
        isFixed: tx.isFixed,
        fixedBillId: tx.fixedBillKey ?? undefined,
        goalId: tx.goalId ?? undefined,
        goalMovementId: tx.goalMovementId ?? undefined,
        installment:
          tx.installmentCurrent && tx.installmentTotal
            ? { current: tx.installmentCurrent, total: tx.installmentTotal }
            : undefined,
        notes: tx.notes ?? undefined,
      };
      rec.expenses.push(item);
    }
  }

  /* 2. RoutineData */
  const baseRoutine = createEmptyRoutineWeekData();

  const parseCategories = (raw: unknown): Record<string, RoutineCategoryConfig> | undefined => {
    if (!isObject(raw)) return undefined;
    const customMap: Record<string, RoutineCategoryConfig> = {};
    for (const [key, val] of Object.entries(raw)) {
      if (!key.trim() || key === DAILY_CATEGORIES_KEY || !isObject(val)) continue;
      const id = key as RoutineCategoryId;
      const base = baseRoutine.categories[id];
      customMap[id] = {
        id,
        label: typeof val.label === 'string' && val.label.trim() ? val.label.trim() : base?.label ?? id,
        color: typeof val.color === 'string' && val.color.trim() ? val.color.trim() : base?.color ?? '#0891b2',
        bgClass: typeof val.bgClass === 'string' ? val.bgClass : base?.bgClass ?? 'bg-cyan-100',
        textClass: typeof val.textClass === 'string' ? val.textClass : base?.textClass ?? 'text-cyan-800',
      };
    }
    return Object.keys(customMap).length > 0 ? customMap : undefined;
  };
  const storedCategories = isObject(prefs?.routineCategories) ? prefs.routineCategories : {};
  const mergedCategories = parseCategories(storedCategories) ?? { ...baseRoutine.categories };
  const dailyCategories = parseCategories(storedCategories[DAILY_CATEGORIES_KEY]);

  const activeHabits = raw.dailyHabits
    .filter((h) => h.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  // Agrupa habitLogs por weekStartDate -> habitId -> days
  const logsByWeek = new Map<string, Map<string, Record<DayOfWeek, boolean>>>();
  for (const log of raw.habitLogs) {
    if (!log.completed) continue;
    let byHabit = logsByWeek.get(log.weekStartDate);
    if (!byHabit) {
      byHabit = new Map();
      logsByWeek.set(log.weekStartDate, byHabit);
    }
    let days = byHabit.get(log.habitId);
    if (!days) {
      days = emptyDaysMap();
      byHabit.set(log.habitId, days);
    }
    if (DAYS_OF_WEEK.includes(log.dayOfWeek)) {
      days[log.dayOfWeek] = true;
    }
  }

  const buildHabitsForWeek = (wk: string): DailyHabit[] => {
    const wkMap = logsByWeek.get(wk);
    return activeHabits.map((h) => ({
      id: h.id,
      order: h.sortOrder,
      title: h.title,
      category: h.category as RoutineCategoryId,
      targetDaysPerWeek: h.targetDaysPerWeek,
      days: wkMap?.get(h.id) ? { ...wkMap.get(h.id)! } : emptyDaysMap(),
    }));
  };

  // Agrupa weeklyTasks por weekStartDate
  const tasksByWeek = new Map<string, WeeklyTask[]>();
  for (const t of raw.weeklyTasks) {
    const list = tasksByWeek.get(t.weekStartDate) ?? [];
    list.push({
      id: t.id,
      title: t.title,
      category: t.category as RoutineCategoryId,
      day: t.day ?? undefined,
      targetCount: t.targetCount,
      completedCount: t.completedCount,
      progressPercent: t.progressPercent,
      isCompleted: t.isCompleted,
      priority: t.priority,
      notes: t.notes ?? undefined,
    });
    tasksByWeek.set(t.weekStartDate, list);
  }

  const blocks: ScheduleBlock[] = raw.scheduleBlocks.map((b) => ({
    id: b.id,
    day: b.day,
    startTime: b.startTime as TimeSlot,
    durationSlots: b.durationSlots,
    title: b.title,
    category: b.category as RoutineCategoryId,
    notes: b.notes ?? undefined,
  }));

  const datedMilestones: DatedMilestone[] = (raw.datedMilestones ?? []).map((m) => ({
    id: m.id,
    title: m.title,
    startDate: m.startDate,
    endDate: m.endDate,
    category: m.category as RoutineCategoryId,
    notes: m.notes ?? undefined,
    status: m.status,
  }));

  // Agrupa trainingItems e studyItems de volta em TrainingStudyPlan[]
  const plansMap = new Map<string, TrainingStudyPlan>();
  for (const ti of [...raw.trainingItems].sort((a, b) => a.sortOrder - b.sortOrder)) {
    const key = `TRAIN::${ti.planType}::${ti.planTitle}`;
    let plan = plansMap.get(key);
    if (!plan) {
      plan = {
        id: `plan-train-${ti.planTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        title: ti.planTitle,
        type: ti.planType,
        scheduleDays: ti.scheduleDays,
        durationMinutes: ti.durationMinutes,
        focus: ti.focus,
        items: [],
      };
      plansMap.set(key, plan);
    }
    plan.items.push({
      id: ti.id,
      name: ti.name,
      details: ti.details,
      completed: ti.completed,
    });
  }

  for (const si of [...raw.studyItems].sort((a, b) => a.sortOrder - b.sortOrder)) {
    const key = `STUDY::${si.planTitle}`;
    let plan = plansMap.get(key);
    if (!plan) {
      plan = {
        id: `plan-study-${si.planTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        title: si.planTitle,
        type: 'ESTUDO',
        scheduleDays: si.scheduleDays,
        durationMinutes: si.durationMinutes,
        focus: si.focus,
        items: [],
      };
      plansMap.set(key, plan);
    }
    plan.items.push({
      id: si.id,
      name: si.name,
      details: si.details,
      completed: si.completed,
    });
  }

  const performanceGoals: PerformanceGoal[] = raw.performanceGoals.map((pg) => ({
    id: pg.id,
    title: pg.title,
    area: pg.area,
    metricLabel: pg.metricLabel,
    currentValue: toNum(pg.currentValue),
    targetValue: toNum(pg.targetValue),
    unit: pg.unit,
    deadline: pg.deadline,
    status: pg.status,
  }));

  // Reconstrói weekHistory a partir de todas as semanas presentes em tasks ou habitLogs
  const allWeeks = new Set<string>([...tasksByWeek.keys(), ...logsByWeek.keys()]);
  const weekHistory: Record<string, RoutineWeekSnapshot> = {};
  for (const wk of allWeeks) {
    const wkTasks = tasksByWeek.get(wk) ?? [];
    const wkHabits = buildHabitsForWeek(wk);
    const weeklyPct =
      wkTasks.length > 0
        ? Math.round((wkTasks.reduce((s, t) => s + t.progressPercent, 0) / wkTasks.length) * 10) / 10
        : 0;
    const dailyPct =
      wkHabits.length > 0
        ? Math.round(
            (wkHabits.reduce(
              (s, h) => s + (DAYS_OF_WEEK.filter((d) => h.days[d]).length / 7) * 100,
              0,
            ) /
              wkHabits.length) *
              10,
          ) / 10
        : 0;
    weekHistory[wk] = {
      weekStartDate: wk,
      weekLabel: `Semana de ${wk}`,
      weeklyTasks: wkTasks,
      dailyTasks: wkHabits,
      blocks,
      weeklyPercent: weeklyPct,
      dailyPercent: dailyPct,
      combinedIndex: Math.round(((weeklyPct + dailyPct) / 2) * 10) / 10,
      updatedAt: new Date().toISOString(),
    };
  }

  const routineData: RoutineWeekData = {
    weekLabel: baseRoutine.weekLabel,
    scheduleStartTime: (prefs?.scheduleStartTime as TimeSlot) || baseRoutine.scheduleStartTime,
    scheduleEndTime: (prefs?.scheduleEndTime as TimeSlot) || baseRoutine.scheduleEndTime,
    categories: mergedCategories,
    ...(dailyCategories ? { dailyCategories } : {}),
    blocks,
    weeklyTasks: tasksByWeek.get(weekStartDate) ?? [],
    dailyTasks: buildHabitsForWeek(weekStartDate),
    trainingAndStudyPlans: [...plansMap.values()],
    performanceGoals,
    roadmap: Array.isArray(prefs?.roadmap) ? (prefs.roadmap as RoadmapPhase[]) : [],
    weekHistory,
    datedMilestones,
  };

  /* 3. Preferências, Dashboard, Perfil, Plano e Templates */
  const rawDash = isObject(prefs?.dashboardConfig) ? prefs.dashboardConfig : null;
  const rawRules = isObject(rawDash?.rules) ? rawDash.rules : null;
  const rawUi = isObject(rawDash?.ui) ? rawDash.ui : null;

  const performancePrefs: PerformancePreferences = {
    ...DEFAULT_PERFORMANCE_PREFS,
    ...(rawRules ? (rawRules as Partial<PerformancePreferences>) : {}),
    consistencyTargetPercent:
      prefs?.consistencyTargetPercent ?? DEFAULT_PERFORMANCE_PREFS.consistencyTargetPercent,
    weeklyWeight: prefs?.weeklyWeight ?? DEFAULT_PERFORMANCE_PREFS.weeklyWeight,
    dailyWeight: prefs?.dailyWeight ?? DEFAULT_PERFORMANCE_PREFS.dailyWeight,
    monthlySavingsTarget: toNum(
      prefs?.monthlySavingsTarget,
      DEFAULT_PERFORMANCE_PREFS.monthlySavingsTarget,
    ),
  };

  const dashboardConfig: DashboardConfig = {
    widgets: {
      ...DEFAULT_DASHBOARD_CONFIG.widgets,
      ...(isObject(rawDash?.widgets) ? (rawDash.widgets as Partial<DashboardConfig['widgets']>) : {}),
    },
    chartTypes: {
      ...DEFAULT_DASHBOARD_CONFIG.chartTypes,
      ...(isObject(rawDash?.chartTypes)
        ? (rawDash.chartTypes as Partial<DashboardConfig['chartTypes']>)
        : {}),
    },
    seriesColors: {
      ...DEFAULT_DASHBOARD_CONFIG.seriesColors,
      ...(isObject(rawDash?.seriesColors)
        ? (rawDash.seriesColors as DashboardConfig['seriesColors'])
        : {}),
    },
    categoryColors: isObject(rawDash?.categoryColors)
      ? (rawDash.categoryColors as DashboardConfig['categoryColors'])
      : {},
  };

  const accountProfile: AccountProfile = {
    displayName: raw.user.displayName,
    avatarInitials: raw.user.avatarInitials,
    avatarUrl: raw.user.avatarUrl ?? undefined,
    timezone,
    currency: 'BRL',
    language: rawUi?.language === 'en' ? 'en' : 'pt-BR',
  };

  const planSubscription: PlanSubscription = raw.subscription
    ? {
        ...sanitizePlanSubscription({
          planTier: raw.subscription.planTier,
          billingCycle: raw.subscription.billingCycle,
          status: raw.subscription.status,
          source: raw.subscription.source,
          redeemedCode: raw.subscription.redeemedCode ?? undefined,
          trialEndsAt: raw.subscription.trialEndsAt
            ? new Date(raw.subscription.trialEndsAt).toISOString()
            : undefined,
          currentPeriodEnd: raw.subscription.currentPeriodEnd
            ? new Date(raw.subscription.currentPeriodEnd).toISOString()
            : undefined,
          cancelAtPeriodEnd: Boolean(raw.subscription.cancelAtPeriodEnd),
          hasStripeCustomer: Boolean(raw.subscription.hasStripeCustomer),
          hasStripeSubscription: Boolean(raw.subscription.hasStripeSubscription),
          addOns: { aiCopilot: raw.subscription.aiCopilotEnabled },
          customFeatures: raw.subscription.customFeatures,
          updatedAt: raw.subscription.updatedAt
            ? new Date(raw.subscription.updatedAt).toISOString()
            : undefined,
        }),
        simulated: false,
      }
    : { ...DEFAULT_PLAN_SUBSCRIPTION, simulated: false };

  const customMonthTemplates: MonthTemplate[] = raw.monthlyTemplates.map((t) => ({
    id: t.id,
    name: t.name,
    description: 'Template salvo na nuvem',
    incomes: Array.isArray(t.incomes) ? t.incomes : [],
    expenses: Array.isArray(t.expenses) ? t.expenses : [],
  }));

  const theme: 'light' | 'dark' | 'system' =
    prefs?.theme === 'light' || prefs?.theme === 'dark' || prefs?.theme === 'system'
      ? prefs.theme
      : 'dark';
  const density: 'comfortable' | 'compact' =
    prefs?.density === 'compact' ? 'compact' : 'comfortable';

  return {
    financeData,
    routineData,
    performancePrefs,
    dashboardConfig,
    accountProfile,
    planSubscription,
    customMonthTemplates,
    theme,
    density,
    selectedMonthKey,
    weekStartDate,
  };
}
