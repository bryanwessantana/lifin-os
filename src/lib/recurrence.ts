import { encodeCostCenterNote, extractCostCenter } from './costCenters';
import { ensureMonthRecord } from './dateUtils';
import { encodeForecastNote, extractForecast } from './forecast';
import { isSameFixedExpense, isSameFixedSeries, moveDateToMonth, shiftMonthKey } from './months';
import { encodeCustomPaymentNote, extractCustomPaymentName } from './paymentMethods';
import type {
  ExpenseCategory,
  ExpenseItem,
  FinanceYearData,
  IncomeCategory,
  MonthKey,
  PaymentMethod,
} from '../types/finance';

/** Quantos meses à frente uma Conta Fixa é projetada. */
export const RECURRENCE_HORIZON_MONTHS = 12;

export const RECURRENCE_GROUP_PREFIX = 'rec-';

/** `single`: apenas este mês; `forward`: este e os próximos meses. */
export type RecurrenceScope = 'single' | 'forward';

/** Campos editáveis de um lançamento (edição inline e assistente). */
export interface TransactionUpdates {
  amount: number;
  date: string;
  isPlanned: boolean;
  description?: string;
  category?: IncomeCategory | ExpenseCategory;
  paymentMethod?: PaymentMethod;
  isFixed?: boolean;
  goalId?: string;
  notes?: string;
}

/** Aplica a edição a uma saída (o vínculo com metas é tratado à parte). */
export function applyExpenseUpdates(
  exp: ExpenseItem,
  updates: TransactionUpdates,
): ExpenseItem {
  return {
    ...exp,
    description: updates.description?.trim() || exp.description,
    category: (updates.category as ExpenseCategory | undefined) ?? exp.category,
    paymentMethod: updates.paymentMethod ?? exp.paymentMethod,
    isFixed: updates.isFixed ?? exp.isFixed,
    amount: updates.amount,
    dueDate: updates.date,
    paidDate: exp.status === 'PAGO' ? updates.date : exp.paidDate,
    isPlanned: updates.isPlanned,
    ...(updates.notes !== undefined ? { notes: updates.notes || undefined } : {}),
  };
}

export interface RecurrenceUpdate {
  id: string;
  changes: Partial<ExpenseItem>;
}

/** Alterações nas ocorrências futuras de uma série (não inclui o lançamento de origem). */
export interface RecurrenceChanges {
  creates: ExpenseItem[];
  updates: RecurrenceUpdate[];
  deletes: string[];
}

export interface RecurrenceContext {
  /** Mês corrente do usuário: nada é projetado em meses anteriores a ele. */
  currentMonth: MonthKey;
  makeId: () => string;
}

export const EMPTY_RECURRENCE_CHANGES: RecurrenceChanges = {
  creates: [],
  updates: [],
  deletes: [],
};

export function hasRecurrenceChanges(changes: RecurrenceChanges): boolean {
  return changes.creates.length + changes.updates.length + changes.deletes.length > 0;
}

const monthOf = (exp: ExpenseItem) => exp.dueDate.slice(0, 7) as MonthKey;

function futureExpenses(data: FinanceYearData, after: MonthKey): ExpenseItem[] {
  return (Object.keys(data.months) as MonthKey[])
    .filter((key) => key > after)
    .sort()
    .flatMap((key) => data.months[key].expenses);
}

/** Mantém só as tags de forma de pagamento, centro de custo e previsão; anotações do mês não se repetem. */
function recurringNotes(notes: string | undefined): string | undefined {
  return encodeForecastNote(
    extractForecast(notes),
    encodeCostCenterNote(
      extractCostCenter(notes),
      encodeCustomPaymentNote(extractCustomPaymentName(notes) ?? undefined),
    ),
  );
}

/** Reaproveita o grupo da série existente ou cria um novo `recurrenceGroupId`. */
export function resolveRecurrenceGroupId(
  data: FinanceYearData,
  source: ExpenseItem,
  makeId: () => string,
): string {
  return (
    source.fixedBillId ??
    futureExpenses(data, monthOf(source)).find(
      (exp) => exp.fixedBillId && isSameFixedExpense(exp, source),
    )?.fixedBillId ??
    `${RECURRENCE_GROUP_PREFIX}${makeId()}`
  );
}

/**
 * Cria as ocorrências pendentes de `template` nos próximos meses, pulando os que já têm
 * a conta. `match` é a versão usada para reconhecer as ocorrências existentes.
 */
function projectOccurrences(
  data: FinanceYearData,
  template: ExpenseItem,
  match: ExpenseItem,
  onlyAfterLast: boolean,
  { currentMonth, makeId }: RecurrenceContext,
): ExpenseItem[] {
  const base = monthOf(template);
  const occupied = futureExpenses(data, base)
    .filter((exp) => isSameFixedExpense(exp, match))
    .map((exp) => exp.monthKey);
  const last = onlyAfterLast ? (occupied.at(-1) ?? base) : base;
  const horizonEnd = shiftMonthKey(
    base > currentMonth ? base : currentMonth,
    RECURRENCE_HORIZON_MONTHS,
  );

  const creates: ExpenseItem[] = [];
  for (
    let key = shiftMonthKey(base, 1), offset = 1;
    key <= horizonEnd;
    key = shiftMonthKey(key, 1), offset += 1
  ) {
    const installment = template.installment
      ? { ...template.installment, current: template.installment.current + offset }
      : undefined;
    if (installment && installment.current > installment.total) break;
    if (key < currentMonth || key <= last || occupied.includes(key)) continue;

    creates.push({
      id: makeId(),
      monthKey: key,
      description: template.description,
      category: template.category,
      amount: template.amount,
      dueDate: moveDateToMonth(template.dueDate, key),
      paymentMethod: template.paymentMethod,
      status: 'PENDENTE',
      isPlanned: true,
      isFixed: true,
      fixedBillId: template.fixedBillId,
      installment,
      notes: recurringNotes(template.notes),
    });
  }
  return creates;
}

/** Projeta um lançamento recém-marcado como Conta Fixa. `source` já deve ter `fixedBillId`. */
export function planRecurrenceStart(
  data: FinanceYearData,
  source: ExpenseItem,
  ctx: RecurrenceContext,
): RecurrenceChanges {
  const future = futureExpenses(data, monthOf(source));
  // Série já projetada antes: respeita meses removidos com "Apenas este mês"
  const alreadyProjected = future.some(
    (exp) => exp.fixedBillId === source.fixedBillId && isSameFixedSeries(exp, source),
  );
  return {
    creates: projectOccurrences(data, source, source, alreadyProjected, ctx),
    // Contas fixas antigas, sem grupo, passam a fazer parte da série
    updates: future
      .filter(
        (exp) =>
          !exp.fixedBillId && exp.status === 'PENDENTE' && isSameFixedExpense(exp, source),
      )
      .map((exp) => ({ id: exp.id, changes: { fixedBillId: source.fixedBillId } })),
    deletes: [],
  };
}

function pendingSeries(data: FinanceYearData, source: ExpenseItem): ExpenseItem[] {
  return futureExpenses(data, source.monthKey).filter(
    (exp) => exp.isFixed && exp.status === 'PENDENTE' && isSameFixedSeries(exp, source),
  );
}

/** Só propaga o que mudou, preservando ajustes feitos em meses específicos. */
function diffOccurrence(
  exp: ExpenseItem,
  before: ExpenseItem,
  after: ExpenseItem,
): Partial<ExpenseItem> {
  const changes: Partial<ExpenseItem> = {};
  if (after.description !== before.description) changes.description = after.description;
  if (after.category !== before.category) changes.category = after.category;
  if (after.amount !== before.amount) changes.amount = after.amount;
  if (after.isPlanned !== before.isPlanned) changes.isPlanned = after.isPlanned;
  if (after.dueDate.slice(8) !== before.dueDate.slice(8)) {
    changes.dueDate = moveDateToMonth(after.dueDate, exp.monthKey);
  }

  const nextPm = extractCustomPaymentName(after.notes);
  const pmChanged =
    after.paymentMethod !== before.paymentMethod ||
    nextPm !== extractCustomPaymentName(before.notes);
  if (pmChanged) changes.paymentMethod = after.paymentMethod;

  const nextCc = extractCostCenter(after.notes);
  let notes = exp.notes;
  if (pmChanged) notes = encodeCustomPaymentNote(nextPm ?? undefined, notes);
  if (nextCc !== extractCostCenter(before.notes)) notes = encodeCostCenterNote(nextCc, notes);
  const nextForecast = extractForecast(after.notes);
  if (nextForecast !== extractForecast(before.notes)) {
    notes = encodeForecastNote(nextForecast, notes);
  }
  if (notes !== exp.notes) changes.notes = notes;

  if (after.fixedBillId && exp.fixedBillId !== after.fixedBillId) {
    changes.fixedBillId = after.fixedBillId;
  }
  return changes;
}

/**
 * "Este e os próximos meses" ao editar. Ocorrências futuras já pagas não são alteradas.
 * Se a conta deixou de ser fixa, remove as pendentes futuras; caso contrário, atualiza-as
 * e completa o horizonte de projeção.
 */
export function planForwardUpdate(
  data: FinanceYearData,
  before: ExpenseItem,
  after: ExpenseItem,
  ctx: RecurrenceContext,
): RecurrenceChanges {
  if (!after.isFixed) return planForwardDelete(data, before);
  return {
    creates: projectOccurrences(data, after, before, Boolean(before.fixedBillId), ctx),
    updates: pendingSeries(data, before)
      .map((exp) => ({ id: exp.id, changes: diffOccurrence(exp, before, after) }))
      .filter((update) => Object.keys(update.changes).length > 0),
    deletes: [],
  };
}

/** "Este e os próximos meses" ao excluir. Ocorrências futuras já pagas são preservadas. */
export function planForwardDelete(
  data: FinanceYearData,
  source: ExpenseItem,
): RecurrenceChanges {
  return { creates: [], updates: [], deletes: pendingSeries(data, source).map((exp) => exp.id) };
}

export function applyRecurrenceChanges(
  data: FinanceYearData,
  changes: RecurrenceChanges,
): FinanceYearData {
  if (!hasRecurrenceChanges(changes)) return data;
  const updates = new Map(changes.updates.map((u) => [u.id, u.changes]));
  const deletes = new Set(changes.deletes);

  const months = { ...data.months };
  for (const key of Object.keys(months) as MonthKey[]) {
    const record = months[key];
    if (!record.expenses.some((exp) => updates.has(exp.id) || deletes.has(exp.id))) continue;
    months[key] = {
      ...record,
      expenses: record.expenses
        .filter((exp) => !deletes.has(exp.id))
        .map((exp) => (updates.has(exp.id) ? { ...exp, ...updates.get(exp.id) } : exp)),
    };
  }

  let next: FinanceYearData = { ...data, months };
  for (const item of changes.creates) {
    const { data: ensured, record } = ensureMonthRecord(next, item.monthKey);
    next = {
      ...ensured,
      months: {
        ...ensured.months,
        [item.monthKey]: { ...record, expenses: [...record.expenses, item] },
      },
    };
  }
  return next;
}

/** Desfaz `changes` a partir do estado anterior (ex.: falha ao persistir na nuvem). */
export function revertRecurrenceChanges(
  data: FinanceYearData,
  changes: RecurrenceChanges,
  snapshot: FinanceYearData,
): FinanceYearData {
  const created = new Set(changes.creates.map((exp) => exp.id));
  const updated = new Set(changes.updates.map((u) => u.id));
  const deleted = new Set(changes.deletes);

  const months = { ...data.months };
  for (const key of Object.keys(months) as MonthKey[]) {
    const previous = snapshot.months[key]?.expenses ?? [];
    const kept = months[key].expenses
      .filter((exp) => !created.has(exp.id))
      .map((exp) =>
        updated.has(exp.id) ? (previous.find((p) => p.id === exp.id) ?? exp) : exp,
      );
    months[key] = {
      ...months[key],
      expenses: [...kept, ...previous.filter((exp) => deleted.has(exp.id))],
    };
  }
  return { ...data, months };
}

/**
 * Efeito de editar uma saída sobre a série dela. Ao virar Conta Fixa, projeta os próximos
 * meses; se já era fixa, só altera os próximos quando `scope` é `forward`.
 */
export function planExpenseEdit(
  data: FinanceYearData,
  before: ExpenseItem,
  edited: ExpenseItem,
  scope: RecurrenceScope,
  ctx: RecurrenceContext,
): { after: ExpenseItem; changes: RecurrenceChanges } {
  const becameFixed = !before.isFixed && edited.isFixed;
  if (!becameFixed && !(before.isFixed && scope === 'forward')) {
    return { after: edited, changes: EMPTY_RECURRENCE_CHANGES };
  }
  const after = edited.isFixed
    ? {
        ...edited,
        fixedBillId: resolveRecurrenceGroupId(data, becameFixed ? edited : before, ctx.makeId),
      }
    : edited;
  return {
    after,
    changes: becameFixed
      ? planRecurrenceStart(data, after, ctx)
      : planForwardUpdate(data, before, after, ctx),
  };
}
