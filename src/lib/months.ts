import type {
  ExpenseItem,
  FinanceYearData,
  IncomeItem,
  MonthKey,
  MonthlyFinanceRecord,
  MonthNumber,
  MonthString,
} from '../types/finance';

export const MONTH_CODES: readonly MonthString[] = [
  '01', '02', '03', '04', '05', '06',
  '07', '08', '09', '10', '11', '12',
];

export const MONTH_NAMES: Record<MonthString, string> = {
  '01': 'Janeiro',
  '02': 'Fevereiro',
  '03': 'Março',
  '04': 'Abril',
  '05': 'Maio',
  '06': 'Junho',
  '07': 'Julho',
  '08': 'Agosto',
  '09': 'Setembro',
  '10': 'Outubro',
  '11': 'Novembro',
  '12': 'Dezembro',
};

export const MONTH_SHORT_NAMES: Record<MonthString, string> = {
  '01': 'Jan',
  '02': 'Fev',
  '03': 'Mar',
  '04': 'Abr',
  '05': 'Mai',
  '06': 'Jun',
  '07': 'Jul',
  '08': 'Ago',
  '09': 'Set',
  '10': 'Out',
  '11': 'Nov',
  '12': 'Dez',
};

export const MONTH_NAMES_EN: Record<MonthString, string> = {
  '01': 'January',
  '02': 'February',
  '03': 'March',
  '04': 'April',
  '05': 'May',
  '06': 'June',
  '07': 'July',
  '08': 'August',
  '09': 'September',
  '10': 'October',
  '11': 'November',
  '12': 'December',
};

export const MONTH_SHORT_NAMES_EN: Record<MonthString, string> = {
  '01': 'Jan',
  '02': 'Feb',
  '03': 'Mar',
  '04': 'Apr',
  '05': 'May',
  '06': 'Jun',
  '07': 'Jul',
  '08': 'Aug',
  '09': 'Sep',
  '10': 'Oct',
  '11': 'Nov',
  '12': 'Dec',
};

export function parseMonthKey(key: MonthKey): { year: number; month: MonthNumber; code: MonthString } {
  const [y, m] = key.split('-');
  const year = Number(y);
  const month = Math.min(12, Math.max(1, Number(m) || 1)) as MonthNumber;
  return { year, month, code: String(month).padStart(2, '0') as MonthString };
}

export function buildMonthKey(year: number, month: number): MonthKey {
  return `${year}-${String(month).padStart(2, '0') as MonthString}`;
}

/** Avança/recua N meses atravessando anos (ex.: 2026-12 + 1 → 2027-01). */
export function shiftMonthKey(key: MonthKey, delta: number): MonthKey {
  const { year, month } = parseMonthKey(key);
  const index = year * 12 + (month - 1) + delta;
  return buildMonthKey(Math.floor(index / 12), (index % 12) + 1);
}

export function compareMonthKeys(a: MonthKey, b: MonthKey): number {
  const pa = parseMonthKey(a);
  const pb = parseMonthKey(b);
  return pa.year * 12 + pa.month - (pb.year * 12 + pb.month);
}

export function getMonthLabel(key: MonthKey, language?: 'pt-BR' | 'en'): string {
  const { year, code } = parseMonthKey(key);
  const names = language === 'en' ? MONTH_NAMES_EN : MONTH_NAMES;
  return `${names[code]} ${year}`;
}

export function getMonthShortName(code: MonthString, language?: 'pt-BR' | 'en'): string {
  return language === 'en' ? MONTH_SHORT_NAMES_EN[code] : MONTH_SHORT_NAMES[code];
}

export function getCurrentMonthKey(now: Date = new Date()): MonthKey {
  return buildMonthKey(now.getFullYear(), now.getMonth() + 1);
}

export function createEmptyMonthRecord(key: MonthKey): MonthlyFinanceRecord {
  const { year, month } = parseMonthKey(key);
  return {
    monthKey: key,
    year,
    month,
    label: getMonthLabel(key),
    incomes: [],
    expenses: [],
  };
}

/** Retorna o registro do mês ou um registro vazio "virtual" (não persistido). */
export function getMonthRecord(
  data: FinanceYearData,
  key: MonthKey,
): MonthlyFinanceRecord {
  return data.months[key] ?? createEmptyMonthRecord(key);
}

export function monthHasEntries(record: MonthlyFinanceRecord | undefined): boolean {
  return !!record && record.incomes.length + record.expenses.length > 0;
}

/**
 * Estado de alocação de um mês:
 * - `filled`: tem lançamentos;
 * - `planned`: mês criado/planejado explicitamente, ainda sem lançamentos;
 * - `empty`: existe só como placeholder vazio (ou não existe).
 */
export type MonthDataStatus = 'filled' | 'planned' | 'empty';

export function getMonthDataStatus(
  data: FinanceYearData,
  key: MonthKey,
): MonthDataStatus {
  const rec = data.months[key];
  if (monthHasEntries(rec)) return 'filled';
  if (rec?.planned) return 'planned';
  return 'empty';
}

export interface YearDataSummary {
  year: number;
  filledMonths: number;
  plannedMonths: number;
}

/**
 * Lista anos conhecidos (com meses alocados), sempre incluindo o ano-base,
 * o ano selecionado e o ano seguinte, para permitir planejamento antecipado.
 */
export function getYearSummaries(
  data: FinanceYearData,
  selectedKey: MonthKey,
): YearDataSummary[] {
  const map = new Map<number, YearDataSummary>();
  const ensure = (year: number) => {
    if (!map.has(year)) map.set(year, { year, filledMonths: 0, plannedMonths: 0 });
    return map.get(year)!;
  };

  ensure(data.year);
  const selectedYear = parseMonthKey(selectedKey).year;
  ensure(selectedYear);
  ensure(selectedYear + 1);

  for (const key of Object.keys(data.months) as MonthKey[]) {
    const status = getMonthDataStatus(data, key);
    const summary = ensure(parseMonthKey(key).year);
    if (status === 'filled') summary.filledMonths += 1;
    if (status === 'planned') summary.plannedMonths += 1;
  }

  return [...map.values()].sort((a, b) => a.year - b.year);
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Move uma data ISO para o mês alvo preservando o dia (limitado ao último dia do mês). */
export function moveDateToMonth(isoDate: string | undefined, target: MonthKey, fallbackDay = 5): string {
  const { year, month } = parseMonthKey(target);
  const rawDay = Number(isoDate?.split('-')[2]) || fallbackDay;
  const day = Math.min(rawDay, daysInMonth(year, month));
  return `${target}-${String(day).padStart(2, '0')}`;
}

type FixedExpenseRef = Pick<
  ExpenseItem,
  'description' | 'category' | 'isFixed' | 'fixedBillId'
>;

function hasSameNameAndCategory(a: FixedExpenseRef, b: FixedExpenseRef): boolean {
  return (
    a.category === b.category &&
    a.description.trim().toLowerCase() === b.description.trim().toLowerCase()
  );
}

/**
 * Indica se dois lançamentos pertencem à mesma série de Conta Fixa. `fixedBillId` funciona
 * como `recurrenceGroupId`; ids sem o prefixo `rec-` (importação de planilha) podem se
 * repetir entre importações, então também exigem a mesma descrição e categoria.
 */
export function isSameFixedSeries(a: FixedExpenseRef, b: FixedExpenseRef): boolean {
  if (a.fixedBillId && b.fixedBillId) {
    return (
      a.fixedBillId === b.fixedBillId &&
      (a.fixedBillId.startsWith('rec-') || hasSameNameAndCategory(a, b))
    );
  }
  return a.isFixed && b.isFixed && hasSameNameAndCategory(a, b);
}

/** Versão mais ampla, usada para não duplicar uma conta que o mês já possui. */
export function isSameFixedExpense(a: FixedExpenseRef, b: FixedExpenseRef): boolean {
  return isSameFixedSeries(a, b) || (a.isFixed && b.isFixed && hasSameNameAndCategory(a, b));
}

export type PlanMonthMode = 'blank' | 'copy-recurring' | 'template';

export interface PlanMonthTemplateInput {
  incomes: Omit<IncomeItem, 'id' | 'monthKey' | 'date'>[];
  expenses: Omit<ExpenseItem, 'id' | 'monthKey' | 'dueDate' | 'paidDate'>[];
}

export interface PlanMonthOptions {
  mode: PlanMonthMode;
  /** Mês de origem para `copy-recurring` (padrão: mês anterior ao alvo). */
  sourceKey?: MonthKey;
  template?: PlanMonthTemplateInput;
  /** Se true, substitui lançamentos existentes do mês alvo. */
  replaceExisting?: boolean;
  idSeed?: string;
}

export interface PlanMonthPreview {
  incomes: IncomeItem[];
  expenses: ExpenseItem[];
  totalIncomes: number;
  totalExpenses: number;
}

/**
 * Monta os lançamentos de um mês planejado:
 * - `blank`: mês vazio;
 * - `copy-recurring`: copia entradas planejadas + saídas fixas do mês de origem
 *    e as contas fixas ativas do cadastro (`fixedBills`) que ainda não estejam presentes;
 * - `template`: aplica um template de mês.
 * Contas fixas que o mês alvo já possui (ex.: projetadas pela recorrência) não são duplicadas.
 * Tudo nasce como PENDENTE/planejado no mês alvo.
 */
export function buildPlannedMonthEntries(
  data: FinanceYearData,
  target: MonthKey,
  options: PlanMonthOptions,
): PlanMonthPreview {
  const seed = options.idSeed ?? String(Date.now());
  let incomes: IncomeItem[] = [];
  let expenses: ExpenseItem[] = [];

  if (options.mode === 'copy-recurring') {
    const existing = options.replaceExisting ? [] : (data.months[target]?.expenses ?? []);
    const source = data.months[options.sourceKey ?? shiftMonthKey(target, -1)];
    if (source) {
      incomes = source.incomes
        .filter((inc) => inc.isPlanned)
        .map((inc, idx) => ({
          ...inc,
          id: `inc-${target}-plan-${seed}-${idx}`,
          monthKey: target,
          date: moveDateToMonth(inc.date, target),
          status: 'PENDENTE',
          notes: undefined,
        }));
      expenses = source.expenses
        // Só recorrentes fixas; parcelamentos já encerrados não seguem adiante
        .filter(
          (exp) =>
            exp.isFixed &&
            !exp.goalMovementId &&
            !existing.some((e) => isSameFixedExpense(e, exp)) &&
            (!exp.installment || exp.installment.current < exp.installment.total),
        )
        .map((exp, idx) => ({
          ...exp,
          id: `exp-${target}-plan-${seed}-${idx}`,
          monthKey: target,
          dueDate: moveDateToMonth(exp.dueDate, target),
          paidDate: undefined,
          status: 'PENDENTE',
          isPlanned: true,
          goalId: undefined,
          goalMovementId: undefined,
          installment: exp.installment
            ? { ...exp.installment, current: exp.installment.current + 1 }
            : undefined,
          notes: undefined,
        }));
    }

    const present = [...expenses, ...existing.filter((e) => e.isFixed)];
    const presentBillIds = new Set(present.map((e) => e.fixedBillId).filter(Boolean));
    const presentDescriptions = new Set(present.map((e) => e.description.toLowerCase()));
    data.fixedBills
      .filter(
        (bill) =>
          bill.isActive &&
          !presentBillIds.has(bill.id) &&
          !presentDescriptions.has(bill.name.toLowerCase()),
      )
      .forEach((bill, idx) => {
        const { year, month } = parseMonthKey(target);
        const day = Math.min(Math.max(1, bill.dueDay), daysInMonth(year, month));
        expenses.push({
          id: `exp-${target}-bill-${seed}-${idx}`,
          monthKey: target,
          description: bill.name,
          category: bill.category,
          amount: bill.defaultAmount,
          dueDate: `${target}-${String(day).padStart(2, '0')}`,
          paymentMethod: bill.paymentMethod,
          status: 'PENDENTE',
          isPlanned: true,
          isFixed: true,
          fixedBillId: bill.id,
        });
      });
  }

  if (options.mode === 'template' && options.template) {
    incomes = options.template.incomes.map((inc, idx) => ({
      ...inc,
      id: `inc-${target}-tpl-${seed}-${idx}`,
      monthKey: target,
      date: `${target}-05`,
      status: 'PENDENTE',
    }));
    expenses = options.template.expenses.map((exp, idx) => ({
      ...exp,
      id: `exp-${target}-tpl-${seed}-${idx}`,
      monthKey: target,
      dueDate: moveDateToMonth(undefined, target, Math.min(28, 5 + idx * 3)),
      status: 'PENDENTE',
    }));
  }

  const sum = (items: { amount: number }[]) =>
    Math.round(items.reduce((s, i) => s + Math.max(0, i.amount), 0) * 100) / 100;

  return {
    incomes,
    expenses,
    totalIncomes: sum(incomes),
    totalExpenses: sum(expenses),
  };
}

/** Cria/abre o mês alvo como "planejado" aplicando o modo escolhido. */
export function planMonth(
  data: FinanceYearData,
  target: MonthKey,
  options: PlanMonthOptions,
): FinanceYearData {
  const base = getMonthRecord(data, target);
  const preview = buildPlannedMonthEntries(data, target, options);
  const keep = options.replaceExisting ? { incomes: [], expenses: [] } : base;

  return {
    ...data,
    months: {
      ...data.months,
      [target]: {
        ...base,
        planned: true,
        incomes: [...keep.incomes, ...preview.incomes],
        expenses: [...keep.expenses, ...preview.expenses],
      },
    },
  };
}

/** Garante que o mês exista no registro (usado antes de qualquer lançamento). */
export function ensureMonth(data: FinanceYearData, key: MonthKey): FinanceYearData {
  if (data.months[key]) return data;
  return {
    ...data,
    months: { ...data.months, [key]: createEmptyMonthRecord(key) },
  };
}
