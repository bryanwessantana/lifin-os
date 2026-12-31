import { isSafeAvatarSrc } from '@/lib/avatar';
import { isValidIsoDate } from '@/lib/dateUtils';
import type {
  GoalMovementType,
  GoalPriority,
  PaymentMethod,
  TransactionStatus,
} from '@/types/finance';
import {
  DAYS_OF_WEEK,
  MILESTONE_STATUSES,
  type DayOfWeek,
  type GoalStatus,
  type MilestoneStatus,
  type PerformanceArea,
} from '@/types/routine';

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MONTH_KEY_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const TIME_SLOT_RE = /^([01]\d|2[0-3]):(00|30)$/;

const VALID_PAYMENT_METHODS = new Set<PaymentMethod>([
  'Pix',
  'Boleto',
  'Débito',
  'Crédito',
  'VR',
  'VT',
  'Cofrinho',
]);
const VALID_STATUSES = new Set<TransactionStatus>(['PAGO', 'PENDENTE']);
const VALID_MOVEMENT_TYPES = new Set<GoalMovementType>(['APORTE', 'RESGATE', 'PAGAMENTO']);
const VALID_PRIORITIES = new Set<GoalPriority>(['ALTA', 'MEDIA', 'BAIXA']);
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
const VALID_TRAINING_TYPES = new Set(['ACADEMIA', 'ARTE_MARCIAL'] as const);

function isObj(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

export function isValidUuid(raw: unknown): raw is string {
  return typeof raw === 'string' && UUID_RE.test(raw);
}

export function parseUuid(raw: unknown, field = 'id'): ValidationResult<string> {
  if (!isValidUuid(raw)) {
    return { ok: false, error: `Campo "${field}" deve ser um UUID válido.` };
  }
  return { ok: true, data: raw };
}

function parseNonEmptyString(
  raw: unknown,
  field: string,
  maxLen: number,
): ValidationResult<string> {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { ok: false, error: `Campo "${field}" é obrigatório.` };
  }
  return { ok: true, data: raw.trim().slice(0, maxLen) };
}

function parseAmount(
  raw: unknown,
  field: string,
  opts?: { allowZero?: boolean },
): ValidationResult<string> {
  const num = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN;
  const min = opts?.allowZero ? 0 : 0.0001;
  if (!Number.isFinite(num) || num < min || num > 100_000_000) {
    return { ok: false, error: `Campo "${field}" possui valor numérico inválido.` };
  }
  return { ok: true, data: (Math.round(num * 100) / 100).toFixed(2) };
}

/* ----------------------------- Transactions ----------------------------- */

export interface TransactionCreateInput {
  id?: string;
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
}

export function validateTransactionCreate(body: unknown): ValidationResult<TransactionCreateInput> {
  if (!isObj(body)) return { ok: false, error: 'Payload inválido.' };
  if (body.id !== undefined && !isValidUuid(body.id)) {
    return { ok: false, error: 'Campo "id" inválido.' };
  }
  if (body.kind !== 'INCOME' && body.kind !== 'EXPENSE') {
    return { ok: false, error: 'Campo "kind" deve ser INCOME ou EXPENSE.' };
  }
  const desc = parseNonEmptyString(body.description, 'description', 160);
  if (!desc.ok) return desc;
  const cat = parseNonEmptyString(body.category, 'category', 60);
  if (!cat.ok) return cat;
  const amount = parseAmount(body.amount, 'amount', { allowZero: true });
  if (!amount.ok) return amount;

  const rawDate = body.transactionDate ?? body.dueDate ?? body.date;
  if (typeof rawDate !== 'string' || !isValidIsoDate(rawDate)) {
    return { ok: false, error: 'Campo "transactionDate" deve ser uma data ISO (YYYY-MM-DD).' };
  }
  const monthKey =
    typeof body.monthKey === 'string' && MONTH_KEY_RE.test(body.monthKey)
      ? body.monthKey
      : rawDate.slice(0, 7);

  if (!VALID_PAYMENT_METHODS.has(body.paymentMethod as PaymentMethod)) {
    return { ok: false, error: 'Campo "paymentMethod" inválido.' };
  }
  const status: TransactionStatus = VALID_STATUSES.has(body.status as TransactionStatus)
    ? (body.status as TransactionStatus)
    : 'PAGO';

  const paidDate =
    body.paidDate === null || body.paidDate === undefined
      ? status === 'PAGO'
        ? rawDate
        : null
      : typeof body.paidDate === 'string' && isValidIsoDate(body.paidDate)
        ? body.paidDate
        : null;

  if (body.goalId !== undefined && body.goalId !== null && !isValidUuid(body.goalId)) {
    return { ok: false, error: 'Campo "goalId" deve ser UUID válido.' };
  }
  if (
    body.goalMovementId !== undefined &&
    body.goalMovementId !== null &&
    !isValidUuid(body.goalMovementId)
  ) {
    return { ok: false, error: 'Campo "goalMovementId" deve ser UUID válido.' };
  }

  return {
    ok: true,
    data: {
      id: body.id as string | undefined,
      kind: body.kind,
      monthKey,
      description: desc.data,
      category: cat.data,
      amount: amount.data,
      transactionDate: rawDate,
      paidDate,
      paymentMethod: body.paymentMethod as PaymentMethod,
      status,
      isPlanned: Boolean(body.isPlanned),
      isFixed: body.kind === 'EXPENSE' ? Boolean(body.isFixed) : false,
      fixedBillKey: typeof body.fixedBillKey === 'string' ? body.fixedBillKey.slice(0, 80) : null,
      goalId: (body.goalId as string | null) ?? null,
      goalMovementId: (body.goalMovementId as string | null) ?? null,
      installmentCurrent:
        typeof body.installmentCurrent === 'number' && Number.isInteger(body.installmentCurrent)
          ? Math.max(1, Math.min(360, body.installmentCurrent))
          : null,
      installmentTotal:
        typeof body.installmentTotal === 'number' && Number.isInteger(body.installmentTotal)
          ? Math.max(1, Math.min(360, body.installmentTotal))
          : null,
      notes: typeof body.notes === 'string' ? body.notes.slice(0, 1000) : null,
    },
  };
}

export interface TransactionPatchInput {
  id: string;
  updates: Partial<{
    description: string;
    category: string;
    amount: string;
    transactionDate: string;
    monthKey: string;
    paidDate: string | null;
    paymentMethod: PaymentMethod;
    status: TransactionStatus;
    isPlanned: boolean;
    isFixed: boolean;
    fixedBillKey: string | null;
    goalId: string | null;
    goalMovementId: string | null;
    notes: string | null;
  }>;
}

export function validateTransactionPatch(body: unknown): ValidationResult<TransactionPatchInput> {
  if (!isObj(body)) return { ok: false, error: 'Payload inválido.' };
  const id = parseUuid(body.id);
  if (!id.ok) return id;

  const updates: TransactionPatchInput['updates'] = {};
  if (body.description !== undefined) {
    const v = parseNonEmptyString(body.description, 'description', 160);
    if (!v.ok) return v;
    updates.description = v.data;
  }
  if (body.category !== undefined) {
    const v = parseNonEmptyString(body.category, 'category', 60);
    if (!v.ok) return v;
    updates.category = v.data;
  }
  if (body.amount !== undefined) {
    const v = parseAmount(body.amount, 'amount', { allowZero: true });
    if (!v.ok) return v;
    updates.amount = v.data;
  }
  const rawDate = body.transactionDate ?? body.dueDate ?? body.date;
  if (rawDate !== undefined) {
    if (typeof rawDate !== 'string' || !isValidIsoDate(rawDate)) {
      return { ok: false, error: 'Data inválida.' };
    }
    updates.transactionDate = rawDate;
    updates.monthKey = rawDate.slice(0, 7);
  }
  if (body.paidDate !== undefined) {
    if (body.paidDate === null) {
      updates.paidDate = null;
    } else if (typeof body.paidDate === 'string' && isValidIsoDate(body.paidDate)) {
      updates.paidDate = body.paidDate;
    } else {
      return { ok: false, error: 'Campo "paidDate" inválido.' };
    }
  }
  if (body.paymentMethod !== undefined) {
    if (!VALID_PAYMENT_METHODS.has(body.paymentMethod as PaymentMethod)) {
      return { ok: false, error: 'Campo "paymentMethod" inválido.' };
    }
    updates.paymentMethod = body.paymentMethod as PaymentMethod;
  }
  if (body.status !== undefined) {
    if (!VALID_STATUSES.has(body.status as TransactionStatus)) {
      return { ok: false, error: 'Campo "status" inválido.' };
    }
    updates.status = body.status as TransactionStatus;
  }
  if (body.isPlanned !== undefined) updates.isPlanned = Boolean(body.isPlanned);
  if (body.isFixed !== undefined) updates.isFixed = Boolean(body.isFixed);
  if (body.fixedBillKey !== undefined) {
    if (body.fixedBillKey === null || body.fixedBillKey === '') {
      updates.fixedBillKey = null;
    } else if (typeof body.fixedBillKey === 'string' && body.fixedBillKey.length <= 80) {
      updates.fixedBillKey = body.fixedBillKey;
    } else {
      return { ok: false, error: 'Campo "fixedBillKey" inválido.' };
    }
  }
  if (body.goalId !== undefined) {
    if (body.goalId === null || body.goalId === '') {
      updates.goalId = null;
    } else if (isValidUuid(body.goalId)) {
      updates.goalId = body.goalId;
    } else {
      return { ok: false, error: 'Campo "goalId" inválido.' };
    }
  }
  if (body.goalMovementId !== undefined) {
    if (body.goalMovementId === null || body.goalMovementId === '') {
      updates.goalMovementId = null;
    } else if (isValidUuid(body.goalMovementId)) {
      updates.goalMovementId = body.goalMovementId;
    } else {
      return { ok: false, error: 'Campo "goalMovementId" inválido.' };
    }
  }
  if (body.notes !== undefined) {
    updates.notes = body.notes === null ? null : String(body.notes).slice(0, 1000);
  }

  if (Object.keys(updates).length === 0) {
    return { ok: false, error: 'Nenhum campo para atualizar.' };
  }

  return { ok: true, data: { id: id.data, updates } };
}

export interface TransactionSeriesInput {
  creates: TransactionCreateInput[];
  updates: TransactionPatchInput[];
  deletes: string[];
}

const MAX_SERIES_ITEMS = 240;

/** Alterações em lote nas ocorrências futuras (pendentes) de uma Conta Fixa. */
export function validateTransactionSeries(
  body: unknown,
): ValidationResult<TransactionSeriesInput> {
  if (!isObj(body)) return { ok: false, error: 'Payload inválido.' };
  const { creates = [], updates = [], deletes = [] } = body;
  if (!Array.isArray(creates) || !Array.isArray(updates) || !Array.isArray(deletes)) {
    return { ok: false, error: 'Campos "creates", "updates" e "deletes" devem ser listas.' };
  }
  const total = creates.length + updates.length + deletes.length;
  if (total === 0) return { ok: false, error: 'Nenhuma alteração para aplicar.' };
  if (total > MAX_SERIES_ITEMS) return { ok: false, error: 'Alterações demais em uma requisição.' };

  const data: TransactionSeriesInput = { creates: [], updates: [], deletes: [] };
  for (const raw of creates) {
    const v = validateTransactionCreate(raw);
    if (!v.ok) return v;
    if (
      v.data.kind !== 'EXPENSE' ||
      v.data.status !== 'PENDENTE' ||
      !v.data.isFixed ||
      !v.data.fixedBillKey ||
      v.data.goalId ||
      v.data.goalMovementId
    ) {
      return { ok: false, error: 'Ocorrências projetadas devem ser contas fixas pendentes.' };
    }
    data.creates.push(v.data);
  }
  for (const raw of updates) {
    const v = validateTransactionPatch(raw);
    if (!v.ok) return v;
    const u = v.data.updates;
    if (
      u.status !== undefined ||
      u.paidDate !== undefined ||
      u.goalId !== undefined ||
      u.goalMovementId !== undefined
    ) {
      return { ok: false, error: 'Status e metas não podem ser alterados em lote.' };
    }
    data.updates.push(v.data);
  }
  for (const raw of deletes) {
    const v = parseUuid(raw);
    if (!v.ok) return v;
    data.deletes.push(v.data);
  }
  return { ok: true, data };
}

/* --------------------------------- Goals -------------------------------- */

export interface GoalCreateInput {
  id?: string;
  name: string;
  category: string;
  targetAmount: string;
  initialBalance: string;
  deadlineMonth: string | null;
  priority: GoalPriority;
  color: string;
  notes: string | null;
}

export function validateGoalCreate(body: unknown): ValidationResult<GoalCreateInput> {
  if (!isObj(body)) return { ok: false, error: 'Payload inválido.' };
  if (body.id !== undefined && !isValidUuid(body.id)) {
    return { ok: false, error: 'Campo "id" inválido.' };
  }
  const name = parseNonEmptyString(body.name, 'name', 120);
  if (!name.ok) return name;
  const cat = parseNonEmptyString(body.category ?? 'Patrimônio', 'category', 60);
  if (!cat.ok) return cat;
  const targetAmount = parseAmount(body.targetAmount, 'targetAmount', { allowZero: true });
  if (!targetAmount.ok) return targetAmount;
  const initialBalance = parseAmount(body.initialBalance ?? 0, 'initialBalance', { allowZero: true });
  if (!initialBalance.ok) return initialBalance;

  let deadlineMonth: string | null = null;
  if (body.deadlineMonth !== undefined && body.deadlineMonth !== null && body.deadlineMonth !== '') {
    if (typeof body.deadlineMonth !== 'string' || !MONTH_KEY_RE.test(body.deadlineMonth)) {
      return { ok: false, error: 'Campo "deadlineMonth" deve usar formato YYYY-MM.' };
    }
    deadlineMonth = body.deadlineMonth;
  }

  const priority: GoalPriority = VALID_PRIORITIES.has(body.priority as GoalPriority)
    ? (body.priority as GoalPriority)
    : 'MEDIA';

  return {
    ok: true,
    data: {
      id: body.id as string | undefined,
      name: name.data,
      category: cat.data,
      targetAmount: targetAmount.data,
      initialBalance: initialBalance.data,
      deadlineMonth,
      priority,
      color: typeof body.color === 'string' && body.color.trim() ? body.color.trim().slice(0, 16) : '#06b6d4',
      notes: typeof body.notes === 'string' ? body.notes.slice(0, 1000) : null,
    },
  };
}

export interface GoalPatchInput {
  id: string;
  updates: Partial<{
    name: string;
    category: string;
    targetAmount: string;
    initialBalance: string;
    deadlineMonth: string | null;
    priority: GoalPriority;
    color: string;
    notes: string | null;
  }>;
}

export function validateGoalPatch(body: unknown): ValidationResult<GoalPatchInput> {
  if (!isObj(body)) return { ok: false, error: 'Payload inválido.' };
  const id = parseUuid(body.id);
  if (!id.ok) return id;

  const updates: GoalPatchInput['updates'] = {};
  if (body.name !== undefined) {
    const v = parseNonEmptyString(body.name, 'name', 120);
    if (!v.ok) return v;
    updates.name = v.data;
  }
  if (body.category !== undefined) {
    const v = parseNonEmptyString(body.category, 'category', 60);
    if (!v.ok) return v;
    updates.category = v.data;
  }
  if (body.targetAmount !== undefined) {
    const v = parseAmount(body.targetAmount, 'targetAmount', { allowZero: true });
    if (!v.ok) return v;
    updates.targetAmount = v.data;
  }
  if (body.initialBalance !== undefined) {
    const v = parseAmount(body.initialBalance, 'initialBalance', { allowZero: true });
    if (!v.ok) return v;
    updates.initialBalance = v.data;
  }
  if (body.deadlineMonth !== undefined) {
    if (body.deadlineMonth === null || body.deadlineMonth === '') {
      updates.deadlineMonth = null;
    } else if (typeof body.deadlineMonth === 'string' && MONTH_KEY_RE.test(body.deadlineMonth)) {
      updates.deadlineMonth = body.deadlineMonth;
    } else {
      return { ok: false, error: 'Campo "deadlineMonth" inválido.' };
    }
  }
  if (body.priority !== undefined) {
    if (!VALID_PRIORITIES.has(body.priority as GoalPriority)) {
      return { ok: false, error: 'Campo "priority" inválido.' };
    }
    updates.priority = body.priority as GoalPriority;
  }
  if (body.color !== undefined && typeof body.color === 'string') {
    updates.color = body.color.trim().slice(0, 16);
  }
  if (body.notes !== undefined) {
    updates.notes = body.notes === null ? null : String(body.notes).slice(0, 1000);
  }

  if (Object.keys(updates).length === 0) {
    return { ok: false, error: 'Nenhum campo para atualizar.' };
  }
  return { ok: true, data: { id: id.data, updates } };
}

/* ---------------------------- Goal Movements ---------------------------- */

export interface GoalMovementCreateInput {
  id?: string;
  goalId: string;
  monthKey: string;
  date: string;
  type: GoalMovementType;
  amount: string;
  description: string;
  paymentMethod: PaymentMethod | null;
  linkedExpenseId?: string;
}

export function validateGoalMovementCreate(
  body: unknown,
): ValidationResult<GoalMovementCreateInput> {
  if (!isObj(body)) return { ok: false, error: 'Payload inválido.' };
  if (body.id !== undefined && !isValidUuid(body.id)) {
    return { ok: false, error: 'Campo "id" inválido.' };
  }
  const goalId = parseUuid(body.goalId, 'goalId');
  if (!goalId.ok) return goalId;
  if (typeof body.date !== 'string' || !isValidIsoDate(body.date)) {
    return { ok: false, error: 'Campo "date" deve ser YYYY-MM-DD.' };
  }
  const monthKey =
    typeof body.monthKey === 'string' && MONTH_KEY_RE.test(body.monthKey)
      ? body.monthKey
      : body.date.slice(0, 7);
  if (!VALID_MOVEMENT_TYPES.has(body.type as GoalMovementType)) {
    return { ok: false, error: 'Campo "type" deve ser APORTE, RESGATE ou PAGAMENTO.' };
  }
  const amount = parseAmount(body.amount, 'amount', { allowZero: false });
  if (!amount.ok) return amount;
  const desc = parseNonEmptyString(body.description || body.type, 'description', 160);
  if (!desc.ok) return desc;

  const paymentMethod =
    body.paymentMethod === undefined || body.paymentMethod === null
      ? null
      : VALID_PAYMENT_METHODS.has(body.paymentMethod as PaymentMethod)
        ? (body.paymentMethod as PaymentMethod)
        : null;

  if (body.linkedExpenseId !== undefined && !isValidUuid(body.linkedExpenseId)) {
    return { ok: false, error: 'Campo "linkedExpenseId" inválido.' };
  }

  return {
    ok: true,
    data: {
      id: body.id as string | undefined,
      goalId: goalId.data,
      monthKey,
      date: body.date,
      type: body.type as GoalMovementType,
      amount: amount.data,
      description: desc.data,
      paymentMethod,
      linkedExpenseId: body.linkedExpenseId as string | undefined,
    },
  };
}

export interface GoalMovementPatchInput {
  id: string;
  updates: Partial<{
    amount: string;
    date: string;
    monthKey: string;
    description: string;
    type: GoalMovementType;
    paymentMethod: PaymentMethod | null;
  }>;
}

export function validateGoalMovementPatch(
  body: unknown,
): ValidationResult<GoalMovementPatchInput> {
  if (!isObj(body)) return { ok: false, error: 'Payload inválido.' };
  const id = parseUuid(body.id);
  if (!id.ok) return id;
  const updates: GoalMovementPatchInput['updates'] = {};

  if (body.amount !== undefined) {
    const v = parseAmount(body.amount, 'amount', { allowZero: false });
    if (!v.ok) return v;
    updates.amount = v.data;
  }
  if (body.date !== undefined) {
    if (typeof body.date !== 'string' || !isValidIsoDate(body.date)) {
      return { ok: false, error: 'Campo "date" inválido.' };
    }
    updates.date = body.date;
    updates.monthKey = body.date.slice(0, 7);
  }
  if (body.description !== undefined) {
    const v = parseNonEmptyString(body.description, 'description', 160);
    if (!v.ok) return v;
    updates.description = v.data;
  }
  if (body.type !== undefined) {
    if (!VALID_MOVEMENT_TYPES.has(body.type as GoalMovementType)) {
      return { ok: false, error: 'Campo "type" inválido.' };
    }
    updates.type = body.type as GoalMovementType;
  }
  if (body.paymentMethod !== undefined) {
    updates.paymentMethod =
      body.paymentMethod === null
        ? null
        : VALID_PAYMENT_METHODS.has(body.paymentMethod as PaymentMethod)
          ? (body.paymentMethod as PaymentMethod)
          : null;
  }
  if (Object.keys(updates).length === 0) {
    return { ok: false, error: 'Nenhum campo para atualizar.' };
  }
  return { ok: true, data: { id: id.data, updates } };
}

/* ----------------------------- Weekly Tasks ----------------------------- */

export interface WeeklyTaskCreateInput {
  id?: string;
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
}

export function validateWeeklyTaskCreate(body: unknown): ValidationResult<WeeklyTaskCreateInput> {
  if (!isObj(body)) return { ok: false, error: 'Payload inválido.' };
  if (body.id !== undefined && !isValidUuid(body.id)) {
    return { ok: false, error: 'Campo "id" inválido.' };
  }
  if (typeof body.weekStartDate !== 'string' || !isValidIsoDate(body.weekStartDate)) {
    return { ok: false, error: 'Campo "weekStartDate" deve ser YYYY-MM-DD.' };
  }
  const title = parseNonEmptyString(body.title, 'title', 140);
  if (!title.ok) return title;
  const category = parseNonEmptyString(body.category ?? 'PLANEJAMENTO', 'category', 40);
  if (!category.ok) return category;

  const targetCount = Math.min(100, Math.max(1, Math.round(Number(body.targetCount) || 1)));
  const completedCount = Math.min(
    targetCount,
    Math.max(0, Math.round(Number(body.completedCount) || 0)),
  );
  const isCompleted =
    body.isCompleted !== undefined ? Boolean(body.isCompleted) : completedCount >= targetCount;
  const progressPercent = isCompleted
    ? 100
    : Math.round((completedCount / Math.max(1, targetCount)) * 100);

  return {
    ok: true,
    data: {
      id: body.id as string | undefined,
      weekStartDate: body.weekStartDate,
      title: title.data,
      category: category.data,
      day: VALID_DAYS.has(body.day as DayOfWeek) ? (body.day as DayOfWeek) : null,
      targetCount,
      completedCount,
      progressPercent,
      isCompleted,
      priority: VALID_PRIORITIES.has(body.priority as GoalPriority)
        ? (body.priority as GoalPriority)
        : 'MEDIA',
      notes: typeof body.notes === 'string' ? body.notes.slice(0, 1000) : null,
    },
  };
}

export interface WeeklyTaskPatchInput {
  id: string;
  updates: Partial<{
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
}

export function validateWeeklyTaskPatch(body: unknown): ValidationResult<WeeklyTaskPatchInput> {
  if (!isObj(body)) return { ok: false, error: 'Payload inválido.' };
  const id = parseUuid(body.id);
  if (!id.ok) return id;
  const updates: WeeklyTaskPatchInput['updates'] = {};

  if (body.weekStartDate !== undefined) {
    if (typeof body.weekStartDate !== 'string' || !isValidIsoDate(body.weekStartDate)) {
      return { ok: false, error: 'Campo "weekStartDate" deve ser YYYY-MM-DD.' };
    }
    updates.weekStartDate = body.weekStartDate;
  }
  if (body.title !== undefined) {
    const v = parseNonEmptyString(body.title, 'title', 140);
    if (!v.ok) return v;
    updates.title = v.data;
  }
  if (body.category !== undefined) {
    const v = parseNonEmptyString(body.category, 'category', 40);
    if (!v.ok) return v;
    updates.category = v.data;
  }
  if (body.day !== undefined) {
    updates.day = body.day === null ? null : VALID_DAYS.has(body.day as DayOfWeek) ? (body.day as DayOfWeek) : null;
  }
  if (body.targetCount !== undefined) {
    updates.targetCount = Math.min(100, Math.max(1, Math.round(Number(body.targetCount) || 1)));
  }
  if (body.completedCount !== undefined) {
    updates.completedCount = Math.min(100, Math.max(0, Math.round(Number(body.completedCount) || 0)));
  }
  if (body.progressPercent !== undefined) {
    updates.progressPercent = Math.min(100, Math.max(0, Math.round(Number(body.progressPercent) || 0)));
  }
  if (body.isCompleted !== undefined) updates.isCompleted = Boolean(body.isCompleted);
  if (body.priority !== undefined) {
    if (!VALID_PRIORITIES.has(body.priority as GoalPriority)) {
      return { ok: false, error: 'Campo "priority" inválido.' };
    }
    updates.priority = body.priority as GoalPriority;
  }
  if (body.notes !== undefined) {
    updates.notes = body.notes === null ? null : String(body.notes).slice(0, 1000);
  }
  if (Object.keys(updates).length === 0) {
    return { ok: false, error: 'Nenhum campo para atualizar.' };
  }
  return { ok: true, data: { id: id.data, updates } };
}

/* ----------------------- Daily Habits & Habit Logs ---------------------- */

export interface DailyHabitCreateInput {
  id?: string;
  sortOrder: number;
  title: string;
  category: string;
  targetDaysPerWeek: number;
}

export function validateDailyHabitCreate(body: unknown): ValidationResult<DailyHabitCreateInput> {
  if (!isObj(body)) return { ok: false, error: 'Payload inválido.' };
  if (body.id !== undefined && !isValidUuid(body.id)) {
    return { ok: false, error: 'Campo "id" inválido.' };
  }
  const title = parseNonEmptyString(body.title, 'title', 120);
  if (!title.ok) return title;
  const category = parseNonEmptyString(body.category ?? 'TREINO_SAUDE', 'category', 40);
  if (!category.ok) return category;

  return {
    ok: true,
    data: {
      id: body.id as string | undefined,
      sortOrder: Math.min(999, Math.max(1, Math.round(Number(body.sortOrder ?? body.order) || 1))),
      title: title.data,
      category: category.data,
      targetDaysPerWeek: Math.min(7, Math.max(1, Math.round(Number(body.targetDaysPerWeek) || 5))),
    },
  };
}

export interface DailyHabitPatchInput {
  id: string;
  updates: Partial<{
    sortOrder: number;
    title: string;
    category: string;
    targetDaysPerWeek: number;
    isActive: boolean;
  }>;
}

export function validateDailyHabitPatch(body: unknown): ValidationResult<DailyHabitPatchInput> {
  if (!isObj(body)) return { ok: false, error: 'Payload inválido.' };
  const id = parseUuid(body.id);
  if (!id.ok) return id;
  const updates: DailyHabitPatchInput['updates'] = {};

  if (body.title !== undefined) {
    const v = parseNonEmptyString(body.title, 'title', 120);
    if (!v.ok) return v;
    updates.title = v.data;
  }
  if (body.category !== undefined) {
    const v = parseNonEmptyString(body.category, 'category', 40);
    if (!v.ok) return v;
    updates.category = v.data;
  }
  if (body.sortOrder !== undefined || body.order !== undefined) {
    updates.sortOrder = Math.min(999, Math.max(1, Math.round(Number(body.sortOrder ?? body.order) || 1)));
  }
  if (body.targetDaysPerWeek !== undefined) {
    updates.targetDaysPerWeek = Math.min(7, Math.max(1, Math.round(Number(body.targetDaysPerWeek) || 5)));
  }
  if (body.isActive !== undefined) updates.isActive = Boolean(body.isActive);

  if (Object.keys(updates).length === 0) {
    return { ok: false, error: 'Nenhum campo para atualizar.' };
  }
  return { ok: true, data: { id: id.data, updates } };
}

export interface HabitLogToggleInput {
  habitId: string;
  weekStartDate: string;
  dayOfWeek: DayOfWeek;
  logDate: string;
  completed?: boolean;
}

export function computeLogDateFromWeek(weekStartDate: string, dayOfWeek: DayOfWeek): string {
  const idx = DAYS_OF_WEEK.indexOf(dayOfWeek);
  const [y, m, d] = weekStartDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + Math.max(0, idx)));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

export function validateHabitLogToggle(body: unknown): ValidationResult<HabitLogToggleInput> {
  if (!isObj(body)) return { ok: false, error: 'Payload inválido.' };
  const habitId = parseUuid(body.habitId, 'habitId');
  if (!habitId.ok) return habitId;
  if (typeof body.weekStartDate !== 'string' || !isValidIsoDate(body.weekStartDate)) {
    return { ok: false, error: 'Campo "weekStartDate" deve ser YYYY-MM-DD.' };
  }
  if (!VALID_DAYS.has(body.dayOfWeek as DayOfWeek)) {
    return { ok: false, error: 'Campo "dayOfWeek" inválido.' };
  }
  const dayOfWeek = body.dayOfWeek as DayOfWeek;
  const logDate =
    typeof body.logDate === 'string' && isValidIsoDate(body.logDate)
      ? body.logDate
      : computeLogDateFromWeek(body.weekStartDate, dayOfWeek);

  return {
    ok: true,
    data: {
      habitId: habitId.data,
      weekStartDate: body.weekStartDate,
      dayOfWeek,
      logDate,
      completed: body.completed !== undefined ? Boolean(body.completed) : undefined,
    },
  };
}

/* --------------------------- Schedule Blocks ---------------------------- */

export interface ScheduleBlockCreateInput {
  id?: string;
  weekStartDate: string | null;
  day: DayOfWeek;
  startTime: string;
  durationSlots: number;
  title: string;
  category: string;
  notes: string | null;
}

export function validateScheduleBlockCreate(
  body: unknown,
): ValidationResult<ScheduleBlockCreateInput> {
  if (!isObj(body)) return { ok: false, error: 'Payload inválido.' };
  if (body.id !== undefined && !isValidUuid(body.id)) {
    return { ok: false, error: 'Campo "id" inválido.' };
  }
  if (!VALID_DAYS.has(body.day as DayOfWeek)) {
    return { ok: false, error: 'Campo "day" inválido.' };
  }
  if (typeof body.startTime !== 'string' || !TIME_SLOT_RE.test(body.startTime)) {
    return { ok: false, error: 'Campo "startTime" deve ser HH:00 ou HH:30.' };
  }
  const title = parseNonEmptyString(body.title, 'title', 120);
  if (!title.ok) return title;
  const category = parseNonEmptyString(body.category ?? 'TRABALHO', 'category', 40);
  if (!category.ok) return category;

  return {
    ok: true,
    data: {
      id: body.id as string | undefined,
      weekStartDate:
        typeof body.weekStartDate === 'string' && isValidIsoDate(body.weekStartDate)
          ? body.weekStartDate
          : null,
      day: body.day as DayOfWeek,
      startTime: body.startTime,
      durationSlots: Math.min(12, Math.max(1, Math.round(Number(body.durationSlots) || 2))),
      title: title.data,
      category: category.data,
      notes: typeof body.notes === 'string' ? body.notes.slice(0, 1000) : null,
    },
  };
}

export interface ScheduleBlockPatchInput {
  id: string;
  updates: Partial<{
    day: DayOfWeek;
    startTime: string;
    durationSlots: number;
    title: string;
    category: string;
    notes: string | null;
  }>;
}

export function validateScheduleBlockPatch(
  body: unknown,
): ValidationResult<ScheduleBlockPatchInput> {
  if (!isObj(body)) return { ok: false, error: 'Payload inválido.' };
  const id = parseUuid(body.id);
  if (!id.ok) return id;
  const updates: ScheduleBlockPatchInput['updates'] = {};

  if (body.day !== undefined) {
    if (!VALID_DAYS.has(body.day as DayOfWeek)) return { ok: false, error: 'Campo "day" inválido.' };
    updates.day = body.day as DayOfWeek;
  }
  if (body.startTime !== undefined) {
    if (typeof body.startTime !== 'string' || !TIME_SLOT_RE.test(body.startTime)) {
      return { ok: false, error: 'Campo "startTime" inválido.' };
    }
    updates.startTime = body.startTime;
  }
  if (body.durationSlots !== undefined) {
    updates.durationSlots = Math.min(12, Math.max(1, Math.round(Number(body.durationSlots) || 1)));
  }
  if (body.title !== undefined) {
    const v = parseNonEmptyString(body.title, 'title', 120);
    if (!v.ok) return v;
    updates.title = v.data;
  }
  if (body.category !== undefined) {
    const v = parseNonEmptyString(body.category, 'category', 40);
    if (!v.ok) return v;
    updates.category = v.data;
  }
  if (body.notes !== undefined) {
    updates.notes = body.notes === null ? null : String(body.notes).slice(0, 1000);
  }
  if (Object.keys(updates).length === 0) {
    return { ok: false, error: 'Nenhum campo para atualizar.' };
  }
  return { ok: true, data: { id: id.data, updates } };
}

/* --------------------------- Dated Milestones --------------------------- */

export interface DatedMilestoneCreateInput {
  id?: string;
  startDate: string;
  endDate: string;
  title: string;
  category: string;
  notes: string | null;
  /** Omitido: o banco aplica `pending` na criação e a edição preserva o valor atual. */
  status?: MilestoneStatus;
}

export function isMilestoneStatus(value: unknown): value is MilestoneStatus {
  return (MILESTONE_STATUSES as readonly unknown[]).includes(value);
}

export function validateDatedMilestoneCreate(
  body: unknown,
): ValidationResult<DatedMilestoneCreateInput> {
  if (!isObj(body)) return { ok: false, error: 'Payload inválido.' };
  if (body.id !== undefined && !isValidUuid(body.id)) {
    return { ok: false, error: 'Campo "id" inválido.' };
  }
  const title = parseNonEmptyString(body.title, 'title', 120);
  if (!title.ok) return title;
  const category = parseNonEmptyString(body.category ?? 'PLANEJAMENTO', 'category', 40);
  if (!category.ok) return category;
  const { startDate } = body;
  const endDate = body.endDate ?? startDate;
  if (typeof startDate !== 'string' || !isValidIsoDate(startDate)) {
    return { ok: false, error: 'Campo "startDate" deve ser uma data ISO (YYYY-MM-DD).' };
  }
  if (typeof endDate !== 'string' || !isValidIsoDate(endDate)) {
    return { ok: false, error: 'Campo "endDate" deve ser uma data ISO (YYYY-MM-DD).' };
  }
  if (endDate < startDate) {
    return { ok: false, error: 'A data final não pode ser anterior à inicial.' };
  }
  const { status } = body;
  if (status !== undefined && !isMilestoneStatus(status)) {
    return {
      ok: false,
      error: `Campo "status" deve ser um de: ${MILESTONE_STATUSES.join(', ')}.`,
    };
  }

  return {
    ok: true,
    data: {
      id: body.id as string | undefined,
      startDate,
      endDate,
      title: title.data,
      category: category.data,
      notes: typeof body.notes === 'string' ? body.notes.slice(0, 1000) : null,
      status,
    },
  };
}

export interface DatedMilestonePatchInput {
  id: string;
  updates: Omit<DatedMilestoneCreateInput, 'id'>;
}

/** A edição envia o marco completo, o que permite validar o período em conjunto. */
export function validateDatedMilestonePatch(
  body: unknown,
): ValidationResult<DatedMilestonePatchInput> {
  if (!isObj(body)) return { ok: false, error: 'Payload inválido.' };
  const id = parseUuid(body.id);
  if (!id.ok) return id;
  const parsed = validateDatedMilestoneCreate(body);
  if (!parsed.ok) return parsed;
  const { startDate, endDate, title, category, notes, status } = parsed.data;
  return {
    ok: true,
    data: { id: id.data, updates: { startDate, endDate, title, category, notes, status } },
  };
}

/* --------------------- Training Items & Study Items --------------------- */

export interface TrainingItemCreateInput {
  id?: string;
  planTitle: string;
  planType: 'ACADEMIA' | 'ARTE_MARCIAL';
  scheduleDays: DayOfWeek[];
  durationMinutes: number;
  focus: string;
  name: string;
  details: string;
  completed: boolean;
  sortOrder: number;
}

export function validateTrainingItemCreate(
  body: unknown,
): ValidationResult<TrainingItemCreateInput> {
  if (!isObj(body)) return { ok: false, error: 'Payload inválido.' };
  if (body.id !== undefined && !isValidUuid(body.id)) {
    return { ok: false, error: 'Campo "id" inválido.' };
  }
  const planTitle = parseNonEmptyString(body.planTitle, 'planTitle', 120);
  if (!planTitle.ok) return planTitle;
  const name = parseNonEmptyString(body.name, 'name', 140);
  if (!name.ok) return name;
  const planType = VALID_TRAINING_TYPES.has(body.planType as 'ACADEMIA' | 'ARTE_MARCIAL')
    ? (body.planType as 'ACADEMIA' | 'ARTE_MARCIAL')
    : 'ACADEMIA';

  const scheduleDays = Array.isArray(body.scheduleDays)
    ? body.scheduleDays.filter((d): d is DayOfWeek => VALID_DAYS.has(d as DayOfWeek))
    : [];

  return {
    ok: true,
    data: {
      id: body.id as string | undefined,
      planTitle: planTitle.data,
      planType,
      scheduleDays,
      durationMinutes: Math.min(480, Math.max(5, Math.round(Number(body.durationMinutes) || 60))),
      focus: typeof body.focus === 'string' ? body.focus.trim().slice(0, 160) : '',
      name: name.data,
      details: typeof body.details === 'string' ? body.details.trim().slice(0, 240) : '',
      completed: Boolean(body.completed),
      sortOrder: Math.min(999, Math.max(0, Math.round(Number(body.sortOrder) || 0))),
    },
  };
}

export interface StudyItemCreateInput {
  id?: string;
  planTitle: string;
  scheduleDays: DayOfWeek[];
  durationMinutes: number;
  focus: string;
  name: string;
  details: string;
  completed: boolean;
  sortOrder: number;
}

export function validateStudyItemCreate(body: unknown): ValidationResult<StudyItemCreateInput> {
  if (!isObj(body)) return { ok: false, error: 'Payload inválido.' };
  if (body.id !== undefined && !isValidUuid(body.id)) {
    return { ok: false, error: 'Campo "id" inválido.' };
  }
  const planTitle = parseNonEmptyString(body.planTitle, 'planTitle', 120);
  if (!planTitle.ok) return planTitle;
  const name = parseNonEmptyString(body.name, 'name', 140);
  if (!name.ok) return name;
  const scheduleDays = Array.isArray(body.scheduleDays)
    ? body.scheduleDays.filter((d): d is DayOfWeek => VALID_DAYS.has(d as DayOfWeek))
    : [];

  return {
    ok: true,
    data: {
      id: body.id as string | undefined,
      planTitle: planTitle.data,
      scheduleDays,
      durationMinutes: Math.min(480, Math.max(5, Math.round(Number(body.durationMinutes) || 60))),
      focus: typeof body.focus === 'string' ? body.focus.trim().slice(0, 160) : '',
      name: name.data,
      details: typeof body.details === 'string' ? body.details.trim().slice(0, 240) : '',
      completed: Boolean(body.completed),
      sortOrder: Math.min(999, Math.max(0, Math.round(Number(body.sortOrder) || 0))),
    },
  };
}

export interface PlanItemPatchInput {
  id: string;
  updates: Partial<{
    planTitle: string;
    name: string;
    details: string;
    completed: boolean;
    sortOrder: number;
  }>;
}

export function validatePlanItemPatch(body: unknown): ValidationResult<PlanItemPatchInput> {
  if (!isObj(body)) return { ok: false, error: 'Payload inválido.' };
  const id = parseUuid(body.id);
  if (!id.ok) return id;
  const updates: PlanItemPatchInput['updates'] = {};

  if (body.planTitle !== undefined) {
    const v = parseNonEmptyString(body.planTitle, 'planTitle', 120);
    if (!v.ok) return v;
    updates.planTitle = v.data;
  }
  if (body.name !== undefined) {
    const v = parseNonEmptyString(body.name, 'name', 140);
    if (!v.ok) return v;
    updates.name = v.data;
  }
  if (body.details !== undefined) {
    updates.details = String(body.details ?? '').trim().slice(0, 240);
  }
  if (body.completed !== undefined) updates.completed = Boolean(body.completed);
  if (body.sortOrder !== undefined) {
    updates.sortOrder = Math.min(999, Math.max(0, Math.round(Number(body.sortOrder) || 0)));
  }

  if (Object.keys(updates).length === 0) {
    return { ok: false, error: 'Nenhum campo para atualizar.' };
  }
  return { ok: true, data: { id: id.data, updates } };
}

/* -------------------------- Performance Goals --------------------------- */

export interface PerformanceGoalCreateInput {
  id?: string;
  title: string;
  area: PerformanceArea;
  metricLabel: string;
  currentValue: string;
  targetValue: string;
  unit: string;
  deadline: string;
  status: GoalStatus;
}

export function validatePerformanceGoalCreate(
  body: unknown,
): ValidationResult<PerformanceGoalCreateInput> {
  if (!isObj(body)) return { ok: false, error: 'Payload inválido.' };
  if (body.id !== undefined && !isValidUuid(body.id)) {
    return { ok: false, error: 'Campo "id" inválido.' };
  }
  const title = parseNonEmptyString(body.title, 'title', 140);
  if (!title.ok) return title;
  if (!VALID_PERF_AREAS.has(body.area as PerformanceArea)) {
    return { ok: false, error: 'Campo "area" inválido.' };
  }
  const metricLabel = parseNonEmptyString(body.metricLabel ?? 'Progresso', 'metricLabel', 80);
  if (!metricLabel.ok) return metricLabel;
  const currentValue = parseAmount(body.currentValue ?? 0, 'currentValue', { allowZero: true });
  if (!currentValue.ok) return currentValue;
  const targetValue = parseAmount(body.targetValue ?? 1, 'targetValue', { allowZero: false });
  if (!targetValue.ok) return targetValue;
  const unit = parseNonEmptyString(body.unit ?? 'un', 'unit', 32);
  if (!unit.ok) return unit;
  if (typeof body.deadline !== 'string' || !isValidIsoDate(body.deadline)) {
    return { ok: false, error: 'Campo "deadline" deve ser YYYY-MM-DD.' };
  }
  const status: GoalStatus = VALID_GOAL_STATUSES.has(body.status as GoalStatus)
    ? (body.status as GoalStatus)
    : 'EM_ANDAMENTO';

  return {
    ok: true,
    data: {
      id: body.id as string | undefined,
      title: title.data,
      area: body.area as PerformanceArea,
      metricLabel: metricLabel.data,
      currentValue: currentValue.data,
      targetValue: targetValue.data,
      unit: unit.data,
      deadline: body.deadline,
      status,
    },
  };
}

export interface PerformanceGoalPatchInput {
  id: string;
  updates: Partial<{
    title: string;
    area: PerformanceArea;
    metricLabel: string;
    currentValue: string;
    targetValue: string;
    unit: string;
    deadline: string;
    status: GoalStatus;
  }>;
}

export function validatePerformanceGoalPatch(
  body: unknown,
): ValidationResult<PerformanceGoalPatchInput> {
  if (!isObj(body)) return { ok: false, error: 'Payload inválido.' };
  const id = parseUuid(body.id);
  if (!id.ok) return id;
  const updates: PerformanceGoalPatchInput['updates'] = {};

  if (body.title !== undefined) {
    const v = parseNonEmptyString(body.title, 'title', 140);
    if (!v.ok) return v;
    updates.title = v.data;
  }
  if (body.area !== undefined) {
    if (!VALID_PERF_AREAS.has(body.area as PerformanceArea)) {
      return { ok: false, error: 'Campo "area" inválido.' };
    }
    updates.area = body.area as PerformanceArea;
  }
  if (body.metricLabel !== undefined) {
    const v = parseNonEmptyString(body.metricLabel, 'metricLabel', 80);
    if (!v.ok) return v;
    updates.metricLabel = v.data;
  }
  if (body.currentValue !== undefined) {
    const v = parseAmount(body.currentValue, 'currentValue', { allowZero: true });
    if (!v.ok) return v;
    updates.currentValue = v.data;
  }
  if (body.targetValue !== undefined) {
    const v = parseAmount(body.targetValue, 'targetValue', { allowZero: false });
    if (!v.ok) return v;
    updates.targetValue = v.data;
  }
  if (body.unit !== undefined) {
    const v = parseNonEmptyString(body.unit, 'unit', 32);
    if (!v.ok) return v;
    updates.unit = v.data;
  }
  if (body.deadline !== undefined) {
    if (typeof body.deadline !== 'string' || !isValidIsoDate(body.deadline)) {
      return { ok: false, error: 'Campo "deadline" inválido.' };
    }
    updates.deadline = body.deadline;
  }
  if (body.status !== undefined) {
    if (!VALID_GOAL_STATUSES.has(body.status as GoalStatus)) {
      return { ok: false, error: 'Campo "status" inválido.' };
    }
    updates.status = body.status as GoalStatus;
  }

  if (Object.keys(updates).length === 0) {
    return { ok: false, error: 'Nenhum campo para atualizar.' };
  }
  return { ok: true, data: { id: id.data, updates } };
}

/* ----------------------------- Preferences ------------------------------ */

export interface PreferencesPatchInput {
  preferences: Partial<{
    timezone: string;
    currency: 'BRL';
    theme: 'light' | 'dark' | 'system';
    density: 'comfortable' | 'compact';
    consistencyTargetPercent: number;
    weeklyWeight: number;
    dailyWeight: number;
    monthlySavingsTarget: string;
    scheduleStartTime: string;
    scheduleEndTime: string;
    dashboardConfig: Record<string, unknown>;
    routineCategories: Record<string, unknown>;
    integrationPrefs: Record<string, unknown>;
    roadmap: unknown[];
  }>;
  profile: Partial<{
    displayName: string;
    avatarInitials: string;
    avatarUrl: string | null;
  }>;
  /** Metadados extras persistidos em `dashboard_config` para evitar migração destrutiva. */
  extraMeta?: {
    language?: 'pt-BR' | 'en';
    rules?: Record<string, unknown>;
  };
}

export function validatePreferencesPatch(body: unknown): ValidationResult<PreferencesPatchInput> {
  if (!isObj(body)) return { ok: false, error: 'Payload inválido.' };

  const preferences: PreferencesPatchInput['preferences'] = {};
  const profile: PreferencesPatchInput['profile'] = {};
  const extraMeta: NonNullable<PreferencesPatchInput['extraMeta']> = {};
  const rulesPatch: Record<string, unknown> = {};

  if (body.language !== undefined) {
    if (body.language !== 'pt-BR' && body.language !== 'en') {
      return { ok: false, error: 'Idioma inválido. Use "pt-BR" ou "en".' };
    }
    extraMeta.language = body.language;
  }

  if (body.savingsRateTargetPercent !== undefined) {
    const n = Number(body.savingsRateTargetPercent);
    if (!Number.isFinite(n) || n < 0 || n > 100) {
      return { ok: false, error: 'savingsRateTargetPercent deve estar entre 0 e 100.' };
    }
    rulesPatch.savingsRateTargetPercent = Math.round(n);
  }
  if (body.variableSpendingCap !== undefined) {
    const n = Number(body.variableSpendingCap);
    if (!Number.isFinite(n) || n < 0 || n > 10_000_000) {
      return { ok: false, error: 'variableSpendingCap inválido.' };
    }
    rulesPatch.variableSpendingCap = Math.round(n * 100) / 100;
  }
  if (body.budgetRulePreset !== undefined) {
    if (
      body.budgetRulePreset !== '50-30-20' &&
      body.budgetRulePreset !== '60-20-20' &&
      body.budgetRulePreset !== '70-20-10' &&
      body.budgetRulePreset !== 'custom'
    ) {
      return { ok: false, error: 'budgetRulePreset inválido.' };
    }
    rulesPatch.budgetRulePreset = body.budgetRulePreset;
  }
  for (const pctKey of ['budgetNeedsPercent', 'budgetWantsPercent', 'budgetGoalsPercent'] as const) {
    if (body[pctKey] !== undefined) {
      const n = Number(body[pctKey]);
      if (!Number.isFinite(n) || n < 0 || n > 100) {
        return { ok: false, error: `${pctKey} deve estar entre 0 e 100.` };
      }
      rulesPatch[pctKey] = Math.round(n);
    }
  }
  if (body.dueAlertDays !== undefined) {
    const n = Number(body.dueAlertDays);
    if (!Number.isFinite(n) || n < 1 || n > 30) {
      return { ok: false, error: 'dueAlertDays deve estar entre 1 e 30.' };
    }
    rulesPatch.dueAlertDays = Math.round(n);
  }
  if (body.billingCycleDay !== undefined) {
    const n = Number(body.billingCycleDay);
    if (!Number.isFinite(n) || n < 1 || n > 31) {
      return { ok: false, error: 'billingCycleDay deve estar entre 1 e 31.' };
    }
    rulesPatch.billingCycleDay = Math.round(n);
  }
  if (body.customPaymentMethods !== undefined) {
    if (!Array.isArray(body.customPaymentMethods)) {
      return { ok: false, error: 'customPaymentMethods deve ser uma lista.' };
    }
    const sanitized = body.customPaymentMethods
      .slice(0, 30)
      .filter((item): item is Record<string, unknown> => isObj(item))
      .map((item) => {
        const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 64) : null;
        const name =
          typeof item.name === 'string' && item.name.trim() ? item.name.trim().slice(0, 48) : null;
        const category = VALID_PAYMENT_METHODS.has(item.category as PaymentMethod)
          ? (item.category as PaymentMethod)
          : null;
        return id && name && category ? { id, name, category } : null;
      })
      .filter((item): item is { id: string; name: string; category: PaymentMethod } => item !== null);
    rulesPatch.customPaymentMethods = sanitized;
  }
  if (body.customCategories !== undefined) {
    if (!Array.isArray(body.customCategories)) {
      return { ok: false, error: 'customCategories deve ser uma lista.' };
    }
    const sanitized = body.customCategories
      .slice(0, 50)
      .filter((item): item is Record<string, unknown> => isObj(item))
      .map((item) => {
        const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 64) : null;
        const name =
          typeof item.name === 'string' && item.name.trim() ? item.name.trim().slice(0, 48) : null;
        const kind = item.kind === 'INCOME' ? 'INCOME' : item.kind === 'EXPENSE' ? 'EXPENSE' : null;
        const color =
          typeof item.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(item.color.trim())
            ? item.color.trim()
            : '#06b6d4';
        return id && name && kind ? { id, name, kind, color } : null;
      })
      .filter(
        (item): item is { id: string; name: string; kind: 'EXPENSE' | 'INCOME'; color: string } =>
          item !== null,
      );
    rulesPatch.customCategories = sanitized;
  }
  if (body.disabledTemplateIds !== undefined) {
    if (!Array.isArray(body.disabledTemplateIds)) {
      return { ok: false, error: 'disabledTemplateIds deve ser uma lista.' };
    }
    rulesPatch.disabledTemplateIds = body.disabledTemplateIds
      .slice(0, 100)
      .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      .map((id) => id.trim().slice(0, 80));
  }
  if (body.onboardingDismissed !== undefined) {
    rulesPatch.onboardingDismissed = Boolean(body.onboardingDismissed);
  }
  if (body.goalYieldConfigs !== undefined) {
    if (!isObj(body.goalYieldConfigs)) {
      return { ok: false, error: 'goalYieldConfigs inválido.' };
    }
    const validIr = new Set([22.5, 20, 17.5, 15]);
    const sanitizedYields: Record<
      string,
      { enabled: boolean; cdiPercent: number; cdiAnnualRate: number; irRatePercent: 22.5 | 20 | 17.5 | 15 }
    > = {};
    for (const [goalId, rawCfg] of Object.entries(body.goalYieldConfigs).slice(0, 100)) {
      if (!goalId.trim() || !isObj(rawCfg)) continue;
      const cdiPercent = Math.min(500, Math.max(0, Number(rawCfg.cdiPercent) || 100));
      const cdiAnnualRate = Math.min(100, Math.max(0, Number(rawCfg.cdiAnnualRate) || 10.65));
      const irRaw = Number(rawCfg.irRatePercent);
      const irRatePercent = (validIr.has(irRaw) ? irRaw : 22.5) as 22.5 | 20 | 17.5 | 15;
      sanitizedYields[goalId.trim().slice(0, 80)] = {
        enabled: Boolean(rawCfg.enabled),
        cdiPercent: Math.round(cdiPercent * 100) / 100,
        cdiAnnualRate: Math.round(cdiAnnualRate * 100) / 100,
        irRatePercent,
      };
    }
    rulesPatch.goalYieldConfigs = sanitizedYields;
  }
  if (body.customPerformanceAreas !== undefined) {
    if (!Array.isArray(body.customPerformanceAreas)) {
      return { ok: false, error: 'customPerformanceAreas deve ser uma lista.' };
    }
    rulesPatch.customPerformanceAreas = Array.from(
      new Set(
        body.customPerformanceAreas
          .slice(0, 40)
          .filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
          .map((a) => a.trim().slice(0, 48)),
      ),
    );
  }
  if (body.performanceGoalAreaLabels !== undefined) {
    if (!isObj(body.performanceGoalAreaLabels)) {
      return { ok: false, error: 'performanceGoalAreaLabels inválido.' };
    }
    const sanitizedLabels: Record<string, string> = {};
    for (const [k, v] of Object.entries(body.performanceGoalAreaLabels).slice(0, 120)) {
      if (k.trim() && typeof v === 'string' && v.trim()) {
        sanitizedLabels[k.trim().slice(0, 80)] = v.trim().slice(0, 48);
      }
    }
    rulesPatch.performanceGoalAreaLabels = sanitizedLabels;
  }
  if (Object.keys(rulesPatch).length > 0) {
    extraMeta.rules = rulesPatch;
  }

  if (body.timezone !== undefined) {
    const v = parseNonEmptyString(body.timezone, 'timezone', 64);
    if (!v.ok) return v;
    preferences.timezone = v.data;
  }
  if (body.currency !== undefined) {
    if (body.currency !== 'BRL') return { ok: false, error: 'Apenas moeda BRL é suportada.' };
    preferences.currency = 'BRL';
  }
  if (body.theme !== undefined) {
    if (body.theme !== 'light' && body.theme !== 'dark' && body.theme !== 'system') {
      return { ok: false, error: 'Tema inválido.' };
    }
    preferences.theme = body.theme;
  }
  if (body.density !== undefined) {
    if (body.density !== 'comfortable' && body.density !== 'compact') {
      return { ok: false, error: 'Densidade inválida.' };
    }
    preferences.density = body.density;
  }

  const consistency = body.consistencyTargetPercent ?? body.consistency_target_percent;
  if (consistency !== undefined) {
    const n = Number(consistency);
    if (!Number.isFinite(n) || n < 10 || n > 100) {
      return { ok: false, error: 'consistencyTargetPercent deve estar entre 10 e 100.' };
    }
    preferences.consistencyTargetPercent = Math.round(n);
  }

  const weeklyW = body.weeklyWeight ?? body.weekly_weight;
  if (weeklyW !== undefined) {
    const n = Number(weeklyW);
    if (!Number.isFinite(n) || n < 0 || n > 100) {
      return { ok: false, error: 'weeklyWeight deve estar entre 0 e 100.' };
    }
    preferences.weeklyWeight = Math.round(n);
  }

  const dailyW = body.dailyWeight ?? body.daily_weight;
  if (dailyW !== undefined) {
    const n = Number(dailyW);
    if (!Number.isFinite(n) || n < 0 || n > 100) {
      return { ok: false, error: 'dailyWeight deve estar entre 0 e 100.' };
    }
    preferences.dailyWeight = Math.round(n);
  }

  const savings = body.monthlySavingsTarget ?? body.monthly_savings_target;
  if (savings !== undefined) {
    const v = parseAmount(savings, 'monthlySavingsTarget', { allowZero: true });
    if (!v.ok) return v;
    preferences.monthlySavingsTarget = v.data;
  }

  if (body.scheduleStartTime !== undefined) {
    if (typeof body.scheduleStartTime !== 'string' || !TIME_SLOT_RE.test(body.scheduleStartTime)) {
      return { ok: false, error: 'scheduleStartTime inválido.' };
    }
    preferences.scheduleStartTime = body.scheduleStartTime;
  }
  if (body.scheduleEndTime !== undefined) {
    if (typeof body.scheduleEndTime !== 'string' || !TIME_SLOT_RE.test(body.scheduleEndTime)) {
      return { ok: false, error: 'scheduleEndTime inválido.' };
    }
    preferences.scheduleEndTime = body.scheduleEndTime;
  }
  if (body.dashboardConfig !== undefined) {
    if (!isObj(body.dashboardConfig)) return { ok: false, error: 'dashboardConfig inválido.' };
    preferences.dashboardConfig = body.dashboardConfig;
  }
  if (body.routineCategories !== undefined) {
    if (!isObj(body.routineCategories)) return { ok: false, error: 'routineCategories inválido.' };
    preferences.routineCategories = body.routineCategories;
  }
  if (body.integrationPrefs !== undefined) {
    if (!isObj(body.integrationPrefs)) return { ok: false, error: 'integrationPrefs inválido.' };
    preferences.integrationPrefs = body.integrationPrefs;
  }
  if (body.roadmap !== undefined) {
    if (!Array.isArray(body.roadmap)) return { ok: false, error: 'roadmap inválido.' };
    preferences.roadmap = body.roadmap;
  }

  if (body.displayName !== undefined) {
    const v = parseNonEmptyString(body.displayName, 'displayName', 120);
    if (!v.ok) return v;
    profile.displayName = v.data;
  }
  if (body.avatarInitials !== undefined) {
    const v = parseNonEmptyString(body.avatarInitials, 'avatarInitials', 3);
    if (!v.ok) return v;
    profile.avatarInitials = v.data.toUpperCase();
  }
  if (body.avatarUrl !== undefined) {
    if (body.avatarUrl === null || body.avatarUrl === '') {
      profile.avatarUrl = null;
    } else if (
      typeof body.avatarUrl === 'string' &&
      body.avatarUrl.length <= 200_000 &&
      isSafeAvatarSrc(body.avatarUrl)
    ) {
      profile.avatarUrl = body.avatarUrl;
    } else {
      return { ok: false, error: 'avatarUrl inválida ou acima do limite.' };
    }
  }

  const hasExtraMeta = Boolean(extraMeta.language || extraMeta.rules);
  if (
    Object.keys(preferences).length === 0 &&
    Object.keys(profile).length === 0 &&
    !hasExtraMeta
  ) {
    return { ok: false, error: 'Nenhuma preferência informada.' };
  }

  return {
    ok: true,
    data: {
      preferences,
      profile,
      ...(hasExtraMeta ? { extraMeta } : {}),
    },
  };
}
