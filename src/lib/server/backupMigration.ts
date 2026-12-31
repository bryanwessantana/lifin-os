import { randomUUID } from 'node:crypto';
import { deriveInitials, isSafeAvatarSrc } from '@/lib/avatar';
import { getCurrentWeekStartDate, isValidIsoDate } from '@/lib/dateUtils';
import { isMilestoneStatus, validateDatedMilestoneCreate } from '@/lib/server/dataValidation';
import {
  MAX_BACKUP_JSON_BYTES,
  parseJsonBackup,
  type LifeOsJsonBackup,
} from '@/lib/jsonBackup';
import { packRoutineCategories } from '@/lib/routineCategories';
import type {
  GoalMovementType,
  GoalPriority,
  PaymentMethod,
  TransactionStatus,
} from '@/types/finance';
import {
  DAYS_OF_WEEK,
  type DayOfWeek,
  type GoalStatus,
  type MilestoneStatus,
  type PerformanceArea,
} from '@/types/routine';

export type MigrationMode = 'merge' | 'replace';

export interface MigrationCounts {
  goals: number;
  goal_movements: number;
  transactions: number;
  weekly_tasks: number;
  daily_habits: number;
  habit_logs: number;
  schedule_blocks: number;
  dated_milestones: number;
  training_items: number;
  study_items: number;
  performance_goals: number;
  user_preferences: number;
}

export interface PlannedBackupMigration {
  goals: Array<{
    id: string;
    userId: string;
    name: string;
    category: string;
    targetAmount: string;
    initialBalance: string;
    deadlineMonth: string | null;
    priority: GoalPriority;
    color: string;
    notes: string | null;
    dedupeKey: string;
  }>;
  goalMovements: Array<{
    id: string;
    userId: string;
    goalId: string;
    monthKey: string;
    date: string;
    type: GoalMovementType;
    amount: string;
    description: string;
    paymentMethod: PaymentMethod | null;
    dedupeKey: string;
  }>;
  transactions: Array<{
    id: string;
    userId: string;
    kind: 'INCOME' | 'EXPENSE';
    monthKey: string;
    description: string;
    category: string;
    amount: string;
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
    dedupeKey: string;
  }>;
  weeklyTasks: Array<{
    id: string;
    userId: string;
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
    dedupeKey: string;
  }>;
  dailyHabits: Array<{
    id: string;
    userId: string;
    sortOrder: number;
    title: string;
    category: string;
    targetDaysPerWeek: number;
    isActive: boolean;
    dedupeKey: string;
  }>;
  habitLogs: Array<{
    id: string;
    userId: string;
    habitId: string;
    weekStartDate: string;
    logDate: string;
    dayOfWeek: DayOfWeek;
    completed: boolean;
  }>;
  scheduleBlocks: Array<{
    id: string;
    userId: string;
    weekStartDate: string | null;
    day: DayOfWeek;
    startTime: string;
    durationSlots: number;
    title: string;
    category: string;
    notes: string | null;
    dedupeKey: string;
  }>;
  datedMilestones: Array<{
    id: string;
    userId: string;
    startDate: string;
    endDate: string;
    title: string;
    category: string;
    notes: string | null;
    status: MilestoneStatus;
    dedupeKey: string;
  }>;
  trainingItems: Array<{
    id: string;
    userId: string;
    planTitle: string;
    planType: 'ACADEMIA' | 'ARTE_MARCIAL';
    scheduleDays: DayOfWeek[];
    durationMinutes: number;
    focus: string;
    name: string;
    details: string;
    completed: boolean;
    sortOrder: number;
    dedupeKey: string;
  }>;
  studyItems: Array<{
    id: string;
    userId: string;
    planTitle: string;
    scheduleDays: DayOfWeek[];
    durationMinutes: number;
    focus: string;
    name: string;
    details: string;
    completed: boolean;
    sortOrder: number;
    dedupeKey: string;
  }>;
  performanceGoals: Array<{
    id: string;
    userId: string;
    title: string;
    area: PerformanceArea;
    metricLabel: string;
    currentValue: string;
    targetValue: string;
    unit: string;
    deadline: string;
    status: GoalStatus;
    dedupeKey: string;
  }>;
  userPreferences: {
    userId: string;
    timezone: string;
    currency: 'BRL';
    consistencyTargetPercent: number;
    weeklyWeight: number;
    dailyWeight: number;
    monthlySavingsTarget: string;
    scheduleStartTime: string;
    scheduleEndTime: string;
    dashboardConfig: Record<string, unknown>;
    routineCategories: Record<string, unknown>;
    roadmap: unknown[];
  };
  profileUpdate: {
    displayName?: string;
    avatarInitials?: string;
    avatarUrl?: string;
  } | null;
  warnings: string[];
}

const VALID_PAYMENT_METHODS = new Set<PaymentMethod>([
  'Pix',
  'Boleto',
  'Débito',
  'Crédito',
  'VR',
  'VT',
  'Cofrinho',
]);
const VALID_PRIORITIES = new Set<GoalPriority>(['ALTA', 'MEDIA', 'BAIXA']);
const VALID_MOVEMENT_TYPES = new Set<GoalMovementType>(['APORTE', 'RESGATE', 'PAGAMENTO']);
const VALID_DAYS = new Set<DayOfWeek>(DAYS_OF_WEEK);
const VALID_PERF_AREAS = new Set<PerformanceArea>([
  'SAUDE',
  'CARREIRA_TECH',
  'EDUCACAO',
  'ESPIRITUAL',
  'FINANCAS',
]);
const VALID_GOAL_STATUSES = new Set<GoalStatus>([
  'EM_ANDAMENTO',
  'CONCLUIDA',
  'ATRASADA',
  'PLANEJADA',
]);

function toNumericString(value: unknown, fallback = 0): string {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.max(0, Math.round(n * 100) / 100).toFixed(2);
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(max, Math.max(min, n));
}

function normalizeMonthKey(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) ? raw : null;
}

function normalizeDateForMonth(raw: unknown, monthKey: string): string {
  if (typeof raw === 'string' && isValidIsoDate(raw)) return raw;
  return `${monthKey}-01`;
}

function normalizeOptionalDate(raw: unknown): string | null {
  if (typeof raw === 'string' && isValidIsoDate(raw)) return raw;
  return null;
}

function normalizePaymentMethod(raw: unknown): PaymentMethod {
  return VALID_PAYMENT_METHODS.has(raw as PaymentMethod) ? (raw as PaymentMethod) : 'Pix';
}

function normalizeStatus(raw: unknown): TransactionStatus {
  return raw === 'PENDENTE' ? 'PENDENTE' : 'PAGO';
}

function addDaysIso(weekStartIso: string, dayIndex: number): string {
  const [y, m, d] = weekStartIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + dayIndex));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function buildGoalDedupeKey(name: string): string {
  return name.trim().toLowerCase();
}

export function buildGoalMovementDedupeKey(params: {
  goalId: string;
  monthKey: string;
  date: string;
  type: string;
  amount: string;
  description: string;
}): string {
  return [
    params.goalId,
    params.monthKey,
    params.date,
    params.type,
    params.amount,
    params.description.trim().toLowerCase(),
  ].join('|');
}

export function buildTransactionDedupeKey(params: {
  kind: string;
  monthKey: string;
  transactionDate: string;
  amount: string;
  description: string;
  category: string;
}): string {
  return [
    params.kind,
    params.monthKey,
    params.transactionDate,
    params.amount,
    params.description.trim().toLowerCase(),
    params.category.trim().toLowerCase(),
  ].join('|');
}

export function buildWeeklyTaskDedupeKey(weekStartDate: string, title: string): string {
  return `${weekStartDate}|${title.trim().toLowerCase()}`;
}

export function buildHabitDedupeKey(title: string): string {
  return title.trim().toLowerCase();
}

export function buildScheduleBlockDedupeKey(day: string, startTime: string, title: string): string {
  return `${day}|${startTime}|${title.trim().toLowerCase()}`;
}

export function buildDatedMilestoneDedupeKey(startDate: string, title: string): string {
  return `${startDate}|${title.trim().toLowerCase()}`;
}

export function buildPlanItemDedupeKey(planTitle: string, name: string): string {
  return `${planTitle.trim().toLowerCase()}|${name.trim().toLowerCase()}`;
}

export function buildPerfGoalDedupeKey(area: string, title: string): string {
  return `${area}|${title.trim().toLowerCase()}`;
}

export type ParseMigrationRequestResult =
  | { ok: true; backup: LifeOsJsonBackup; mode: MigrationMode }
  | { ok: false; error: string; status: number };

/**
 * Valida o corpo bruto de `POST /api/migration/import-backup`.
 * Aceita `{ backup, mode }` ou diretamente o objeto `LifeOsJsonBackup` (+ `mode` opcional).
 */
export function parseMigrationRequestBody(rawText: string): ParseMigrationRequestResult {
  if (!rawText || typeof rawText !== 'string') {
    return { ok: false, error: 'Corpo da requisição vazio.', status: 400 };
  }
  if (rawText.length > MAX_BACKUP_JSON_BYTES) {
    return { ok: false, error: 'O payload excede o limite de 10 MB.', status: 413 };
  }

  let body: unknown;
  try {
    body = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'JSON inválido.', status: 400 };
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Payload inválido.', status: 400 };
  }

  const record = body as Record<string, unknown>;
  const modeRaw = record.mode;
  if (modeRaw !== undefined && modeRaw !== 'merge' && modeRaw !== 'replace') {
    return { ok: false, error: 'Modo inválido. Use "merge" ou "replace".', status: 400 };
  }
  const mode: MigrationMode = modeRaw === 'replace' ? 'replace' : 'merge';

  const backupCandidate =
    'backup' in record && record.backup && typeof record.backup === 'object'
      ? record.backup
      : record;

  const parsed = parseJsonBackup(JSON.stringify(backupCandidate));
  if (!parsed.ok) {
    return { ok: false, error: parsed.error, status: 400 };
  }

  return { ok: true, backup: parsed.backup, mode };
}

/**
 * Transforma um `LifeOsJsonBackup` (`schemaVersion: 1`) em registros normalizados
 * com UUIDs novos, preservando vínculos `goalId` / `goalMovementId` e separando
 * `habit_logs`, `training_items` e `study_items`.
 */
export function planBackupMigration(
  backup: LifeOsJsonBackup,
  userId: string,
  options?: {
    activeWeekStartDate?: string;
    makeId?: () => string;
  },
): PlannedBackupMigration {
  const makeId = options?.makeId ?? randomUUID;
  const warnings: string[] = [];
  const timezone =
    typeof backup.data.accountProfile?.timezone === 'string' &&
    backup.data.accountProfile.timezone.trim()
      ? backup.data.accountProfile.timezone.trim().slice(0, 64)
      : 'America/Sao_Paulo';

  const activeWeekStartDate =
    options?.activeWeekStartDate && isValidIsoDate(options.activeWeekStartDate)
      ? options.activeWeekStartDate
      : getCurrentWeekStartDate(timezone);

  /* 1. Goals & Goal Movements */
  const goalIdMap = new Map<string, string>();
  const goalMovementIdMap = new Map<string, string>();
  const goalsRows: PlannedBackupMigration['goals'] = [];
  const goalMovementsRows: PlannedBackupMigration['goalMovements'] = [];

  for (const g of backup.data.financeData.goals) {
    const newGoalId = makeId();
    if (g.id) goalIdMap.set(g.id, newGoalId);

    const name = (g.name || 'Meta').trim().slice(0, 120);
    goalsRows.push({
      id: newGoalId,
      userId,
      name,
      category: (g.category || 'Patrimônio').trim().slice(0, 60),
      targetAmount: toNumericString(g.targetAmount, 0),
      initialBalance: toNumericString(g.initialBalance, 0),
      deadlineMonth: normalizeMonthKey(g.deadlineMonth),
      priority: VALID_PRIORITIES.has(g.priority) ? g.priority : 'MEDIA',
      color: (g.color || '#10b981').trim().slice(0, 16),
      notes: g.notes ? String(g.notes) : null,
      dedupeKey: buildGoalDedupeKey(name),
    });

    for (const mov of Array.isArray(g.movements) ? g.movements : []) {
      const amountNum = typeof mov.amount === 'number' && Number.isFinite(mov.amount) ? mov.amount : 0;
      if (amountNum <= 0) {
        warnings.push(`Movimentação ignorada em "${name}" por valor não positivo.`);
        continue;
      }
      const monthKey = normalizeMonthKey(mov.monthKey) ?? activeWeekStartDate.slice(0, 7);
      const date = normalizeDateForMonth(mov.date, monthKey);
      const type = VALID_MOVEMENT_TYPES.has(mov.type) ? mov.type : 'APORTE';
      const amount = toNumericString(amountNum);
      const description = (mov.description || type).trim().slice(0, 160);
      const newMovId = makeId();
      if (mov.id) goalMovementIdMap.set(mov.id, newMovId);

      goalMovementsRows.push({
        id: newMovId,
        userId,
        goalId: newGoalId,
        monthKey,
        date,
        type,
        amount,
        description,
        paymentMethod: mov.paymentMethod ? normalizePaymentMethod(mov.paymentMethod) : null,
        dedupeKey: buildGoalMovementDedupeKey({
          goalId: newGoalId,
          monthKey,
          date,
          type,
          amount,
          description,
        }),
      });
    }
  }

  /* 2. Transactions (Incomes + Expenses com remapeamento de goalId / goalMovementId) */
  const transactionsRows: PlannedBackupMigration['transactions'] = [];
  for (const [rawMonthKey, record] of Object.entries(backup.data.financeData.months)) {
    const monthKey = normalizeMonthKey(record?.monthKey ?? rawMonthKey);
    if (!monthKey) {
      warnings.push(`Mês ignorado por chave inválida: ${rawMonthKey}`);
      continue;
    }

    for (const inc of Array.isArray(record.incomes) ? record.incomes : []) {
      const transactionDate = normalizeDateForMonth(inc.date, monthKey);
      const status = normalizeStatus(inc.status);
      const amount = toNumericString(inc.amount, 0);
      const description = (inc.description || 'Entrada').trim().slice(0, 160);
      const category = (inc.category || 'Outros').trim().slice(0, 60);

      transactionsRows.push({
        id: makeId(),
        userId,
        kind: 'INCOME',
        monthKey,
        description,
        category,
        amount,
        transactionDate,
        paidDate: status === 'PAGO' ? transactionDate : null,
        paymentMethod: normalizePaymentMethod(inc.paymentMethod),
        status,
        isPlanned: Boolean(inc.isPlanned),
        isFixed: false,
        fixedBillKey: null,
        goalId: null,
        goalMovementId: null,
        installmentCurrent: null,
        installmentTotal: null,
        notes: inc.notes ? String(inc.notes) : null,
        dedupeKey: buildTransactionDedupeKey({
          kind: 'INCOME',
          monthKey,
          transactionDate,
          amount,
          description,
          category,
        }),
      });
    }

    for (const exp of Array.isArray(record.expenses) ? record.expenses : []) {
      const transactionDate = normalizeDateForMonth(exp.dueDate, monthKey);
      const status = normalizeStatus(exp.status);
      const amount = toNumericString(exp.amount, 0);
      const description = (exp.description || 'Saída').trim().slice(0, 160);
      const category = (exp.category || 'Outros').trim().slice(0, 60);
      const remappedGoalId = exp.goalId ? (goalIdMap.get(exp.goalId) ?? null) : null;
      const remappedMovementId = exp.goalMovementId
        ? (goalMovementIdMap.get(exp.goalMovementId) ?? null)
        : null;

      transactionsRows.push({
        id: makeId(),
        userId,
        kind: 'EXPENSE',
        monthKey,
        description,
        category,
        amount,
        transactionDate,
        paidDate: normalizeOptionalDate(exp.paidDate) ?? (status === 'PAGO' ? transactionDate : null),
        paymentMethod: normalizePaymentMethod(exp.paymentMethod),
        status,
        isPlanned: Boolean(exp.isPlanned),
        isFixed: Boolean(exp.isFixed),
        fixedBillKey: exp.fixedBillId ? String(exp.fixedBillId).slice(0, 80) : null,
        goalId: remappedGoalId,
        goalMovementId: remappedMovementId,
        installmentCurrent:
          exp.installment && Number.isInteger(exp.installment.current)
            ? clampInt(exp.installment.current, 1, 360, 1)
            : null,
        installmentTotal:
          exp.installment && Number.isInteger(exp.installment.total)
            ? clampInt(exp.installment.total, 1, 360, 1)
            : null,
        notes: exp.notes ? String(exp.notes) : null,
        dedupeKey: buildTransactionDedupeKey({
          kind: 'EXPENSE',
          monthKey,
          transactionDate,
          amount,
          description,
          category,
        }),
      });
    }
  }

  /* 3. Daily Habits & Habit Logs (semana atual + weekHistory) */
  const habitByLocalId = new Map<string, string>();
  const habitByTitle = new Map<string, string>();
  const dailyHabitsRows: PlannedBackupMigration['dailyHabits'] = [];
  const habitLogSeen = new Set<string>();
  const habitLogsRows: PlannedBackupMigration['habitLogs'] = [];

  const ensureHabit = (h: {
    id?: string;
    order?: number;
    title?: string;
    category?: string;
    targetDaysPerWeek?: number;
  }): string => {
    const title = (h.title || 'Hábito').trim().slice(0, 120);
    const titleKey = buildHabitDedupeKey(title);
    if (h.id && habitByLocalId.has(h.id)) return habitByLocalId.get(h.id)!;
    if (habitByTitle.has(titleKey)) {
      const existingId = habitByTitle.get(titleKey)!;
      if (h.id) habitByLocalId.set(h.id, existingId);
      return existingId;
    }

    const newId = makeId();
    if (h.id) habitByLocalId.set(h.id, newId);
    habitByTitle.set(titleKey, newId);
    dailyHabitsRows.push({
      id: newId,
      userId,
      sortOrder: clampInt(h.order, 1, 999, dailyHabitsRows.length + 1),
      title,
      category: (h.category || 'TREINO_SAUDE').trim().slice(0, 40),
      targetDaysPerWeek: clampInt(h.targetDaysPerWeek, 1, 7, 5),
      isActive: true,
      dedupeKey: titleKey,
    });
    return newId;
  };

  const pushHabitWeekLogs = (
    habitId: string,
    weekStartDate: string,
    days: Partial<Record<DayOfWeek, boolean>> | undefined,
  ) => {
    if (!days || !isValidIsoDate(weekStartDate)) return;
    DAYS_OF_WEEK.forEach((day, idx) => {
      if (!days[day]) return;
      const logDate = addDaysIso(weekStartDate, idx);
      const uniqueKey = `${habitId}|${logDate}`;
      if (habitLogSeen.has(uniqueKey)) return;
      habitLogSeen.add(uniqueKey);
      habitLogsRows.push({
        id: makeId(),
        userId,
        habitId,
        weekStartDate,
        logDate,
        dayOfWeek: day,
        completed: true,
      });
    });
  };

  for (const h of backup.data.routineData.dailyTasks) {
    const habitId = ensureHabit(h);
    pushHabitWeekLogs(habitId, activeWeekStartDate, h.days);
  }

  /* 4. Weekly Tasks (semana atual + weekHistory) */
  const weeklyTasksRows: PlannedBackupMigration['weeklyTasks'] = [];
  const weeklyTaskSeen = new Set<string>();

  const pushWeeklyTasks = (
    tasks: LifeOsJsonBackup['data']['routineData']['weeklyTasks'],
    weekStartDate: string,
  ) => {
    if (!isValidIsoDate(weekStartDate)) return;
    for (const t of Array.isArray(tasks) ? tasks : []) {
      const title = (t.title || 'Tarefa').trim().slice(0, 140);
      const dedupeKey = buildWeeklyTaskDedupeKey(weekStartDate, title);
      if (weeklyTaskSeen.has(dedupeKey)) continue;
      weeklyTaskSeen.add(dedupeKey);
      weeklyTasksRows.push({
        id: makeId(),
        userId,
        weekStartDate,
        title,
        category: (t.category || 'PLANEJAMENTO').trim().slice(0, 40),
        day: t.day && VALID_DAYS.has(t.day) ? t.day : null,
        targetCount: clampInt(t.targetCount, 1, 100, 1),
        completedCount: clampInt(t.completedCount, 0, 100, 0),
        progressPercent: clampInt(t.progressPercent, 0, 100, 0),
        isCompleted: Boolean(t.isCompleted),
        priority: VALID_PRIORITIES.has(t.priority) ? t.priority : 'MEDIA',
        notes: t.notes ? String(t.notes) : null,
        dedupeKey,
      });
    }
  };

  pushWeeklyTasks(backup.data.routineData.weeklyTasks, activeWeekStartDate);

  const history = backup.data.routineData.weekHistory ?? {};
  for (const [histKey, snap] of Object.entries(history)) {
    const snapWeek = isValidIsoDate(snap?.weekStartDate ?? '')
      ? snap.weekStartDate
      : isValidIsoDate(histKey)
        ? histKey
        : null;
    if (!snapWeek) continue;

    pushWeeklyTasks(snap.weeklyTasks, snapWeek);
    for (const h of Array.isArray(snap.dailyTasks) ? snap.dailyTasks : []) {
      const habitId = ensureHabit(h);
      pushHabitWeekLogs(habitId, snapWeek, h.days);
    }
  }

  /* 5. Schedule Blocks */
  const scheduleBlocksRows: PlannedBackupMigration['scheduleBlocks'] = [];
  for (const blk of backup.data.routineData.blocks) {
    if (!VALID_DAYS.has(blk.day)) continue;
    const startTime =
      typeof blk.startTime === 'string' && /^\d{2}:\d{2}$/.test(blk.startTime)
        ? blk.startTime
        : '08:00';
    const title = (blk.title || 'Bloco').trim().slice(0, 120);
    scheduleBlocksRows.push({
      id: makeId(),
      userId,
      weekStartDate: null,
      day: blk.day,
      startTime,
      durationSlots: clampInt(blk.durationSlots, 1, 12, 2),
      title,
      category: (blk.category || 'TRABALHO').trim().slice(0, 40),
      notes: blk.notes ? String(blk.notes) : null,
      dedupeKey: buildScheduleBlockDedupeKey(blk.day, startTime, title),
    });
  }

  const datedMilestonesRows: PlannedBackupMigration['datedMilestones'] = [];
  const backupMilestones = backup.data.routineData.datedMilestones;
  for (const item of Array.isArray(backupMilestones) ? backupMilestones : []) {
    const parsed = validateDatedMilestoneCreate({
      title: typeof item?.title === 'string' ? item.title.trim().slice(0, 120) : '',
      startDate: item?.startDate,
      endDate: item?.endDate,
      category: item?.category || undefined,
      notes: item?.notes,
      status: isMilestoneStatus(item?.status) ? item.status : 'pending',
    });
    if (!parsed.ok) {
      warnings.push(`Marco datado ignorado: ${parsed.error}`);
      continue;
    }
    const { startDate, endDate, title, category, notes, status = 'pending' } = parsed.data;
    datedMilestonesRows.push({
      id: makeId(),
      userId,
      startDate,
      endDate,
      title,
      category,
      notes,
      status,
      dedupeKey: buildDatedMilestoneDedupeKey(startDate, title),
    });
  }

  /* 6. Training Items & Study Items */
  const trainingItemsRows: PlannedBackupMigration['trainingItems'] = [];
  const studyItemsRows: PlannedBackupMigration['studyItems'] = [];

  for (const plan of Array.isArray(backup.data.routineData.trainingAndStudyPlans)
    ? backup.data.routineData.trainingAndStudyPlans
    : []) {
    const planTitle = (plan.title || 'Plano').trim().slice(0, 120);
    const scheduleDays = (Array.isArray(plan.scheduleDays) ? plan.scheduleDays : []).filter((d) =>
      VALID_DAYS.has(d),
    );
    const durationMinutes = clampInt(plan.durationMinutes, 5, 480, 60);
    const focus = (plan.focus || '').trim().slice(0, 160);
    const items = Array.isArray(plan.items) ? plan.items : [];

    if (plan.type === 'ESTUDO') {
      items.forEach((item, idx) => {
        const name = (item.name || 'Item de estudo').trim().slice(0, 140);
        studyItemsRows.push({
          id: makeId(),
          userId,
          planTitle,
          scheduleDays,
          durationMinutes,
          focus,
          name,
          details: (item.details || '').trim().slice(0, 240),
          completed: Boolean(item.completed),
          sortOrder: idx,
          dedupeKey: buildPlanItemDedupeKey(planTitle, name),
        });
      });
    } else {
      const planType = plan.type === 'ARTE_MARCIAL' ? 'ARTE_MARCIAL' : 'ACADEMIA';
      items.forEach((item, idx) => {
        const name = (item.name || 'Exercício').trim().slice(0, 140);
        trainingItemsRows.push({
          id: makeId(),
          userId,
          planTitle,
          planType,
          scheduleDays,
          durationMinutes,
          focus,
          name,
          details: (item.details || '').trim().slice(0, 240),
          completed: Boolean(item.completed),
          sortOrder: idx,
          dedupeKey: buildPlanItemDedupeKey(planTitle, name),
        });
      });
    }
  }

  /* 7. Performance Goals */
  const performanceGoalsRows: PlannedBackupMigration['performanceGoals'] = [];
  for (const pg of Array.isArray(backup.data.routineData.performanceGoals)
    ? backup.data.routineData.performanceGoals
    : []) {
    const title = (pg.title || 'Meta').trim().slice(0, 140);
    const area = VALID_PERF_AREAS.has(pg.area) ? pg.area : 'CARREIRA_TECH';
    const deadline = isValidIsoDate(pg.deadline)
      ? pg.deadline
      : `${activeWeekStartDate.slice(0, 4)}-12-31`;

    performanceGoalsRows.push({
      id: makeId(),
      userId,
      title,
      area,
      metricLabel: (pg.metricLabel || 'Progresso').trim().slice(0, 80),
      currentValue: toNumericString(pg.currentValue, 0),
      targetValue: toNumericString(pg.targetValue, 1),
      unit: (pg.unit || 'un').trim().slice(0, 32),
      deadline,
      status: VALID_GOAL_STATUSES.has(pg.status) ? pg.status : 'EM_ANDAMENTO',
      dedupeKey: buildPerfGoalDedupeKey(area, title),
    });
  }

  /* 8. User Preferences & Safe Profile Update */
  const prefs = backup.data.performancePrefs;
  const userPreferencesRow: PlannedBackupMigration['userPreferences'] = {
    userId,
    timezone,
    currency: 'BRL',
    consistencyTargetPercent: clampInt(prefs?.consistencyTargetPercent, 10, 100, 85),
    weeklyWeight: clampInt(prefs?.weeklyWeight, 0, 100, 50),
    dailyWeight: clampInt(prefs?.dailyWeight, 0, 100, 50),
    monthlySavingsTarget: toNumericString(prefs?.monthlySavingsTarget, 0),
    scheduleStartTime:
      backup.data.routineData.scheduleStartTime &&
      /^\d{2}:\d{2}$/.test(backup.data.routineData.scheduleStartTime)
        ? backup.data.routineData.scheduleStartTime
        : '05:00',
    scheduleEndTime:
      backup.data.routineData.scheduleEndTime &&
      /^\d{2}:\d{2}$/.test(backup.data.routineData.scheduleEndTime)
        ? backup.data.routineData.scheduleEndTime
        : '22:30',
    dashboardConfig: (backup.data.dashboardConfig ?? {}) as Record<string, unknown>,
    routineCategories: packRoutineCategories(backup.data.routineData),
    roadmap: Array.isArray(backup.data.routineData.roadmap) ? backup.data.routineData.roadmap : [],
  };

  let profileUpdate: PlannedBackupMigration['profileUpdate'] = null;
  const ap = backup.data.accountProfile;
  if (ap) {
    const nextProfile: NonNullable<PlannedBackupMigration['profileUpdate']> = {};
    if (typeof ap.displayName === 'string' && ap.displayName.trim()) {
      nextProfile.displayName = ap.displayName.trim().slice(0, 120);
      nextProfile.avatarInitials =
        typeof ap.avatarInitials === 'string' && ap.avatarInitials.trim()
          ? ap.avatarInitials.trim().slice(0, 3).toUpperCase()
          : deriveInitials(nextProfile.displayName, 'LF');
    }
    if (isSafeAvatarSrc(ap.avatarUrl) && ap.avatarUrl.startsWith('https://')) {
      nextProfile.avatarUrl = ap.avatarUrl;
    } else if (ap.avatarUrl && !isSafeAvatarSrc(ap.avatarUrl)) {
      warnings.push('avatarUrl ignorada por não usar esquema seguro (https://).');
    }
    if (ap.avatarDataUrl) {
      if (!isSafeAvatarSrc(ap.avatarDataUrl)) {
        warnings.push('avatarDataUrl ignorada por formato inválido.');
      } else {
        warnings.push(
          'Foto local (data URL) preservada apenas no navegador; envie novamente quando o Object Storage estiver ativo.',
        );
      }
    }
    if (Object.keys(nextProfile).length > 0) {
      profileUpdate = nextProfile;
    }
  }

  return {
    goals: goalsRows,
    goalMovements: goalMovementsRows,
    transactions: transactionsRows,
    weeklyTasks: weeklyTasksRows,
    dailyHabits: dailyHabitsRows,
    habitLogs: habitLogsRows,
    scheduleBlocks: scheduleBlocksRows,
    datedMilestones: datedMilestonesRows,
    trainingItems: trainingItemsRows,
    studyItems: studyItemsRows,
    performanceGoals: performanceGoalsRows,
    userPreferences: userPreferencesRow,
    profileUpdate,
    warnings,
  };
}
