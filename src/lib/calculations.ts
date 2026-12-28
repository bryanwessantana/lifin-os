import type {
  ExpenseCategory,
  ExpenseItem,
  FinanceYearData,
  FinancialGoal,
  IncomeItem,
  MonthKey,
  MonthlyFinanceRecord,
  MonthString,
} from '../types/finance';
import {
  DAYS_OF_WEEK,
  type DailyHabit,
  type RoutineWeekData,
  type WeeklyTask,
} from '../types/routine';

export interface MonthlySummary {
  monthKey: MonthKey;
  totalIncomes: number;
  totalExpenses: number;
  surplus: number; // Entradas - Saídas
  paidIncomes: number;
  paidExpenses: number;
  pendingExpenses: number;
  plannedExpenses: number;
  unplannedExpenses: number;
}

export interface MonthlyComparison {
  current: MonthlySummary;
  previous: MonthlySummary | null;
  incomesDiff: number;
  expensesDiff: number;
  surplusDiff: number;
  surplusDiffPercent: number | null;
}

export interface GoalProgress {
  goalId: string;
  name: string;
  targetAmount: number;
  initialBalance: number;
  totalContributed: number;
  totalWithdrawn: number;
  rawBalance: number;
  accumulated: number; // Saldo atual seguro (>= 0)
  remaining: number; // Quanto falta para atingir a meta (>= 0)
  percentAchieved: number; // 0 a 100
  differenceFromTarget: number; // realizado - meta (negativo = faltou, positivo = sobrou)
  isGoalMet: boolean;
}

export interface WeeklyRoutineMetrics {
  weeklyTasksPercent: number;
  dailyTasksAveragePercent: number;
  combinedIndex: number;
}

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function roundPercent(value: number): number {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

/**
 * Soma o total de entradas. Por padrão considera todas as entradas do mês;
 * pode filtrar apenas itens com status 'PAGO' via `onlyPaid: true`.
 */
export function calculateTotalIncomes(
  incomes: IncomeItem[],
  options?: { onlyPaid?: boolean },
): number {
  const filtered = options?.onlyPaid
    ? incomes.filter((item) => item.status === 'PAGO')
    : incomes;

  const total = filtered.reduce((sum, item) => sum + Math.max(0, item.amount), 0);
  return roundCurrency(total);
}

/**
 * Soma o total de saídas/gastos. Por padrão considera todas as saídas do mês;
 * pode filtrar apenas itens com status 'PAGO' via `onlyPaid: true`.
 */
export function calculateTotalExpenses(
  expenses: ExpenseItem[],
  options?: { onlyPaid?: boolean },
): number {
  const filtered = options?.onlyPaid
    ? expenses.filter((item) => item.status === 'PAGO')
    : expenses;

  const total = filtered.reduce((sum, item) => sum + Math.max(0, item.amount), 0);
  return roundCurrency(total);
}

/**
 * Calcula o resumo financeiro completo de um mês:
 * Total de Entradas, Total de Saídas, Sobra (Entradas - Saídas) e quebras por status/planejamento.
 */
export function calculateMonthlySummary(
  record: MonthlyFinanceRecord,
  options?: { onlyPaid?: boolean },
): MonthlySummary {
  const totalIncomes = calculateTotalIncomes(record.incomes, options);
  const totalExpenses = calculateTotalExpenses(record.expenses, options);
  const paidIncomes = calculateTotalIncomes(record.incomes, { onlyPaid: true });
  const paidExpenses = calculateTotalExpenses(record.expenses, { onlyPaid: true });

  const pendingExpenses = roundCurrency(
    record.expenses
      .filter((e) => e.status === 'PENDENTE')
      .reduce((sum, e) => sum + Math.max(0, e.amount), 0),
  );

  const plannedExpenses = roundCurrency(
    record.expenses
      .filter((e) => e.isPlanned)
      .reduce((sum, e) => sum + Math.max(0, e.amount), 0),
  );

  const unplannedExpenses = roundCurrency(
    record.expenses
      .filter((e) => !e.isPlanned)
      .reduce((sum, e) => sum + Math.max(0, e.amount), 0),
  );

  return {
    monthKey: record.monthKey,
    totalIncomes,
    totalExpenses,
    surplus: roundCurrency(totalIncomes - totalExpenses),
    paidIncomes,
    paidExpenses,
    pendingExpenses,
    plannedExpenses,
    unplannedExpenses,
  };
}

/**
 * Retorna a chave do mês anterior (ex: '2026-03' -> '2026-02', '2026-01' -> '2025-12').
 */
export function getPreviousMonthKey(monthKey: MonthKey): MonthKey {
  const [yearStr, monthStr] = monthKey.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);

  if (month === 1) {
    return `${year - 1}-12`;
  }

  const prevMonthStr = String(month - 1).padStart(2, '0') as MonthString;
  return `${year}-${prevMonthStr}`;
}

/**
 * Compara o mês atual com o mês anterior (Entradas, Saídas e Sobra).
 */
export function calculateMonthComparison(
  currentRecord: MonthlyFinanceRecord,
  previousRecord?: MonthlyFinanceRecord | null,
  options?: { onlyPaid?: boolean },
): MonthlyComparison {
  const current = calculateMonthlySummary(currentRecord, options);

  if (!previousRecord) {
    return {
      current,
      previous: null,
      incomesDiff: current.totalIncomes,
      expensesDiff: current.totalExpenses,
      surplusDiff: current.surplus,
      surplusDiffPercent: null,
    };
  }

  const previous = calculateMonthlySummary(previousRecord, options);
  const incomesDiff = roundCurrency(current.totalIncomes - previous.totalIncomes);
  const expensesDiff = roundCurrency(current.totalExpenses - previous.totalExpenses);
  const surplusDiff = roundCurrency(current.surplus - previous.surplus);

  const surplusDiffPercent =
    previous.surplus !== 0
      ? roundPercent(((current.surplus - previous.surplus) / Math.abs(previous.surplus)) * 100)
      : null;

  return {
    current,
    previous,
    incomesDiff,
    expensesDiff,
    surplusDiff,
    surplusDiffPercent,
  };
}

/**
 * Calcula o progresso de uma meta financeira suportando aportes (APORTE)
 * e resgates/pagamentos (RESGATE / PAGAMENTO) sem quebrar saldos.
 */
export function calculateGoalProgress(goal: FinancialGoal): GoalProgress {
  let totalContributed = 0;
  let totalWithdrawn = 0;

  for (const mov of goal.movements) {
    const value = Math.max(0, mov.amount);
    if (mov.type === 'APORTE') {
      totalContributed += value;
    } else {
      totalWithdrawn += value;
    }
  }

  totalContributed = roundCurrency(totalContributed);
  totalWithdrawn = roundCurrency(totalWithdrawn);

  const rawBalance = roundCurrency(
    goal.initialBalance + totalContributed - totalWithdrawn,
  );
  const accumulated = Math.max(0, rawBalance);
  const targetAmount = Math.max(0, goal.targetAmount);
  const remaining = roundCurrency(Math.max(0, targetAmount - accumulated));
  const differenceFromTarget = roundCurrency(accumulated - targetAmount);

  const percentAchieved =
    targetAmount > 0
      ? Math.min(100, Math.max(0, roundPercent((accumulated / targetAmount) * 100)))
      : 100;

  return {
    goalId: goal.id,
    name: goal.name,
    targetAmount,
    initialBalance: goal.initialBalance,
    totalContributed,
    totalWithdrawn,
    rawBalance,
    accumulated,
    remaining,
    percentAchieved,
    differenceFromTarget,
    isGoalMet: accumulated >= targetAmount,
  };
}

/**
 * Calcula a porcentagem concluída de uma lista de Weekly Tasks (0 a 100).
 */
export function calculateWeeklyTasksPercent(tasks: WeeklyTask[]): number {
  if (tasks.length === 0) {
    return 0;
  }

  const totalPercent = tasks.reduce((sum, task) => {
    if (task.isCompleted) {
      return sum + 100;
    }

    if (task.targetCount > 0) {
      const ratio = (Math.max(0, task.completedCount) / task.targetCount) * 100;
      return sum + Math.min(100, ratio);
    }

    return sum + Math.min(100, Math.max(0, task.progressPercent));
  }, 0);

  return roundPercent(totalPercent / tasks.length);
}

/**
 * Calcula a porcentagem semanal de um hábito diário (marcações Seg-Dom / 7 dias).
 */
export function calculateDailyHabitPercent(habit: DailyHabit): number {
  const checkedDays = DAYS_OF_WEEK.reduce(
    (count, day) => (habit.days[day] ? count + 1 : count),
    0,
  );

  return roundPercent((checkedDays / DAYS_OF_WEEK.length) * 100);
}

/**
 * Calcula a média semanal (%) de todas as Daily Tasks.
 */
export function calculateDailyTasksWeeklyAverage(habits: DailyHabit[]): number {
  if (habits.length === 0) {
    return 0;
  }

  const sum = habits.reduce(
    (acc, habit) => acc + calculateDailyHabitPercent(habit),
    0,
  );

  return roundPercent(sum / habits.length);
}

/**
 * Calcula o Índice Combinado da semana a partir das Weekly Tasks e Daily Tasks.
 * Por padrão utiliza peso igual (50% Weekly Tasks + 50% Daily Tasks).
 */
export function calculateCombinedWeeklyIndex(
  weeklyTasksPercent: number,
  dailyTasksAveragePercent: number,
  weights: { weekly: number; daily: number } = { weekly: 0.5, daily: 0.5 },
): number {
  const totalWeight = weights.weekly + weights.daily;
  if (totalWeight <= 0) {
    return 0;
  }

  const weighted =
    (weeklyTasksPercent * weights.weekly +
      dailyTasksAveragePercent * weights.daily) /
    totalWeight;

  return Math.min(100, Math.max(0, roundPercent(weighted)));
}

/**
 * Calcula todas as métricas de rotina da semana em uma única chamada.
 */
export function calculateWeeklyRoutineMetrics(
  weeklyTasks: WeeklyTask[],
  dailyTasks: DailyHabit[],
  weights: { weekly: number; daily: number } = { weekly: 0.5, daily: 0.5 },
): WeeklyRoutineMetrics {
  const weeklyTasksPercent = calculateWeeklyTasksPercent(weeklyTasks);
  const dailyTasksAveragePercent = calculateDailyTasksWeeklyAverage(dailyTasks);
  const combinedIndex = calculateCombinedWeeklyIndex(
    weeklyTasksPercent,
    dailyTasksAveragePercent,
    weights,
  );

  return {
    weeklyTasksPercent,
    dailyTasksAveragePercent,
    combinedIndex,
  };
}

export interface BudgetHealth {
  totalIncomes: number;
  totalExpenses: number;
  remainingToSpend: number;
  spentPercent: number;
  remainingPercent: number;
  isOverBudget: boolean;
}

/**
 * Calcula saúde do orçamento do mês (quanto já foi gasto vs. restante para gastar).
 */
export function calculateBudgetHealth(summary: MonthlySummary): BudgetHealth {
  const totalIncomes = Math.max(0, summary.totalIncomes);
  const totalExpenses = Math.max(0, summary.totalExpenses);
  const remainingToSpend = roundCurrency(totalIncomes - totalExpenses);
  const isOverBudget = totalExpenses > totalIncomes;

  if (totalIncomes <= 0) {
    return {
      totalIncomes: 0,
      totalExpenses,
      remainingToSpend,
      spentPercent: totalExpenses > 0 ? 100 : 0,
      remainingPercent: 0,
      isOverBudget,
    };
  }

  const rawSpentPct = (totalExpenses / totalIncomes) * 100;
  const spentPercent = Math.min(100, Math.max(0, roundPercent(rawSpentPct)));
  const remainingPercent = Math.max(0, roundPercent(100 - spentPercent));

  return {
    totalIncomes,
    totalExpenses,
    remainingToSpend,
    spentPercent,
    remainingPercent,
    isOverBudget,
  };
}

export interface PaymentMethodSlice {
  id: 'debito' | 'credito' | 'vrvt' | 'pixOutros';
  label: string;
  amount: number;
  percent: number;
  color: string;
}

/**
 * Agrupa saídas do mês por meio de pagamento: Débito, Crédito, VR+VT e Pix/Outros.
 */
export function calculatePaymentMethodBreakdown(
  expenses: ExpenseItem[],
): PaymentMethodSlice[] {
  const totals = expenses.reduce(
    (acc, item) => {
      const value = Math.max(0, item.amount);
      if (item.paymentMethod === 'Débito') {
        acc.debito += value;
      } else if (item.paymentMethod === 'Crédito') {
        acc.credito += value;
      } else if (item.paymentMethod === 'VR' || item.paymentMethod === 'VT') {
        acc.vrvt += value;
      } else {
        acc.pixOutros += value;
      }
      return acc;
    },
    { debito: 0, credito: 0, vrvt: 0, pixOutros: 0 },
  );

  const grandTotal =
    totals.debito + totals.credito + totals.vrvt + totals.pixOutros;

  const toPct = (v: number) =>
    grandTotal > 0 ? roundPercent((v / grandTotal) * 100) : 0;

  return [
    {
      id: 'debito',
      label: 'Débito',
      amount: roundCurrency(totals.debito),
      percent: toPct(totals.debito),
      color: '#22d3ee', // cyan-400
    },
    {
      id: 'credito',
      label: 'Crédito',
      amount: roundCurrency(totals.credito),
      percent: toPct(totals.credito),
      color: '#fbbf24', // amber-400
    },
    {
      id: 'vrvt',
      label: 'VR + VT',
      amount: roundCurrency(totals.vrvt),
      percent: toPct(totals.vrvt),
      color: '#34d399', // emerald-400
    },
    {
      id: 'pixOutros',
      label: 'Pix / Outros',
      amount: roundCurrency(totals.pixOutros),
      percent: toPct(totals.pixOutros),
      color: '#818cf8', // indigo-400
    },
  ];
}

export interface CategoryAllocationItem {
  category: ExpenseCategory;
  amount: number;
  percent: number;
  color: string;
}

const CATEGORY_PALETTE = [
  '#22d3ee', // cyan
  '#34d399', // emerald
  '#fbbf24', // amber
  '#818cf8', // indigo
  '#f472b6', // pink
  '#fb7185', // rose
  '#38bdf8', // sky
  '#a78bfa', // violet
  '#2dd4bf', // teal
  '#facc15', // yellow
];

/**
 * Agrupa e ordena os gastos do mês por categoria.
 */
export function calculateCategoryAllocation(
  expenses: ExpenseItem[],
): CategoryAllocationItem[] {
  const byCategory = new Map<ExpenseCategory, number>();

  for (const exp of expenses) {
    const prev = byCategory.get(exp.category) ?? 0;
    byCategory.set(exp.category, prev + Math.max(0, exp.amount));
  }

  const total = Array.from(byCategory.values()).reduce((a, b) => a + b, 0);

  return Array.from(byCategory.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([category, amount], index) => ({
      category,
      amount: roundCurrency(amount),
      percent: total > 0 ? roundPercent((amount / total) * 100) : 0,
      color: CATEGORY_PALETTE[index % CATEGORY_PALETTE.length],
    }));
}

export interface AnnualMonthPoint {
  monthKey: MonthKey;
  shortLabel: string;
  incomes: number;
  expenses: number;
  surplus: number;
}

const SHORT_MONTH_LABELS: Record<MonthString, string> = {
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

const ORDERED_MONTHS: readonly MonthString[] = [
  '01',
  '02',
  '03',
  '04',
  '05',
  '06',
  '07',
  '08',
  '09',
  '10',
  '11',
  '12',
];

/**
 * Gera a série anual (Jan-Dez) de Entradas, Saídas e Sobra para o ano selecionado.
 */
export function calculateAnnualEvolution(
  yearData: FinanceYearData,
  year: number = yearData.year,
): AnnualMonthPoint[] {
  return ORDERED_MONTHS.map((mCode) => {
    const key: MonthKey = `${year}-${mCode}`;
    const rec = yearData.months[key];
    if (!rec) {
      return {
        monthKey: key,
        shortLabel: SHORT_MONTH_LABELS[mCode],
        incomes: 0,
        expenses: 0,
        surplus: 0,
      };
    }

    const summary = calculateMonthlySummary(rec);
    return {
      monthKey: key,
      shortLabel: SHORT_MONTH_LABELS[mCode],
      incomes: summary.totalIncomes,
      expenses: summary.totalExpenses,
      surplus: summary.surplus,
    };
  });
}

export interface GoalsSummaryForMonth {
  reservedInMonth: number;
  totalAccumulated: number;
  totalTarget: number;
}

/**
 * Calcula o valor líquido reservado em metas no mês selecionado e o acumulado total.
 */
export function calculateGoalsMonthAndTotal(
  goals: FinancialGoal[],
  monthKey: MonthKey,
): GoalsSummaryForMonth {
  let reservedInMonth = 0;
  let totalAccumulated = 0;
  let totalTarget = 0;

  for (const goal of goals) {
    const progress = calculateGoalProgress(goal);
    totalAccumulated += progress.accumulated;
    totalTarget += progress.targetAmount;

    for (const mov of goal.movements) {
      if (mov.monthKey === monthKey) {
        reservedInMonth +=
          mov.type === 'APORTE' ? mov.amount : -mov.amount;
      }
    }
  }

  return {
    reservedInMonth: roundCurrency(reservedInMonth),
    totalAccumulated: roundCurrency(totalAccumulated),
    totalTarget: roundCurrency(totalTarget),
  };
}

/**
 * Calcula o percentual de progresso de uma meta de performance (0 a 100).
 */
export function calculatePerformanceGoalPercent(
  currentValue: number,
  targetValue: number,
): number {
  if (targetValue <= 0) {
    return 0;
  }
  return Math.min(100, Math.max(0, roundPercent((currentValue / targetValue) * 100)));
}

/**
 * Prepara a lista de Weekly Tasks ao avançar para a semana seguinte:
 * mantém apenas as tarefas não concluídas (resetando progresso parcial opcionalmente ou mantendo),
 * descartando as já concluídas.
 */
export function rolloverUncompletedWeeklyTasks(tasks: WeeklyTask[]): WeeklyTask[] {
  return tasks
    .filter((task) => !task.isCompleted)
    .map((task) => ({
      ...task,
      completedCount: Math.min(task.completedCount, task.targetCount),
    }));
}

export interface ConsolidatedGoalRow {
  id: string;
  name: string;
  subtitle: string;
  kind: 'GOAL' | 'MONTHLY_SURPLUS';
  planned: number;
  achieved: number;
  percentAchieved: number;
  difference: number; // Alcançado - Meta (negativo = faltou, positivo = sobrou/superou)
  isMet: boolean;
}

export interface ConsolidatedFinancialSummary {
  rows: ConsolidatedGoalRow[];
  monthlyFlowRow: ConsolidatedGoalRow;
  goalRows: ConsolidatedGoalRow[];
  metCount: number;
  unmetCount: number;
  totalPlanned: number;
  totalAchieved: number;
  overallPercent: number;
  overallDifference: number;
}

/**
 * Consolida o atingimento das metas financeiras acumuladas e da meta de sobra mensal.
 * Os totais consolidados (`totalPlanned`, `totalAchieved`, `overallPercent`, `overallDifference`)
 * consideram exclusivamente as metas acumuláveis (`goalRows`) para não misturar fluxo mensal com saldo acumulado.
 */
export function calculateConsolidatedFinancialGoals(
  goals: FinancialGoal[],
  monthRecord: MonthlyFinanceRecord,
  monthlySavingsTarget: number,
): ConsolidatedFinancialSummary {
  const monthSummary = calculateMonthlySummary(monthRecord);
  const safeMonthlyTarget = Math.max(0, monthlySavingsTarget);
  const monthlySurplusPercent =
    safeMonthlyTarget > 0
      ? Math.min(100, Math.max(0, roundPercent((monthSummary.surplus / safeMonthlyTarget) * 100)))
      : monthSummary.surplus >= 0
        ? 100
        : 0;

  const monthlyRow: ConsolidatedGoalRow = {
    id: `surplus-${monthRecord.monthKey}`,
    name: `Meta de Sobra (${monthRecord.label})`,
    subtitle: 'Fluxo Mensal (Entradas − Saídas)',
    kind: 'MONTHLY_SURPLUS',
    planned: roundCurrency(safeMonthlyTarget),
    achieved: monthSummary.surplus,
    percentAchieved: monthlySurplusPercent,
    difference: roundCurrency(monthSummary.surplus - safeMonthlyTarget),
    isMet: monthSummary.surplus >= safeMonthlyTarget,
  };

  const goalRows: ConsolidatedGoalRow[] = goals.map((goal) => {
    const progress = calculateGoalProgress(goal);
    return {
      id: goal.id,
      name: goal.name,
      subtitle: `${goal.category} (Acumulado)`,
      kind: 'GOAL',
      planned: progress.targetAmount,
      achieved: progress.accumulated,
      percentAchieved: progress.percentAchieved,
      difference: progress.differenceFromTarget,
      isMet: progress.isGoalMet,
    };
  });

  const rows = [monthlyRow, ...goalRows];
  const metCount = goalRows.filter((r) => r.isMet).length;
  const unmetCount = goalRows.length - metCount;
  const totalPlanned = roundCurrency(
    goalRows.reduce((sum, r) => sum + Math.max(0, r.planned), 0),
  );
  const totalAchieved = roundCurrency(
    goalRows.reduce((sum, r) => sum + r.achieved, 0),
  );
  const overallPercent =
    totalPlanned > 0
      ? Math.min(100, Math.max(0, roundPercent((totalAchieved / totalPlanned) * 100)))
      : 100;
  const overallDifference = roundCurrency(totalAchieved - totalPlanned);

  return {
    rows,
    monthlyFlowRow: monthlyRow,
    goalRows,
    metCount,
    unmetCount,
    totalPlanned,
    totalAchieved,
    overallPercent,
    overallDifference,
  };
}

export interface AdherencePeriodPoint {
  label: string;
  percent: number;
}

export interface PeriodAdherenceSnapshots {
  weeklyPercent: number;
  dailyPercent: number;
  combinedIndex: number;
  weeklySeries: AdherencePeriodPoint[];
  quarterlySeries: AdherencePeriodPoint[];
  semiannualSeries: AdherencePeriodPoint[];
  annualPercent: number;
}

/**
 * Calcula aderência combinada da semana com pesos customizáveis e
 * consolida visões semanal, trimestral, semestral e anual a partir da rotina e roadmap.
 */
export function calculatePeriodAdherenceSnapshots(
  routineData: RoutineWeekData,
  weights: { weekly: number; daily: number } = { weekly: 50, daily: 50 },
): PeriodAdherenceSnapshots {
  const weeklyPercent = calculateWeeklyTasksPercent(routineData.weeklyTasks);
  const dailyPercent = calculateDailyTasksWeeklyAverage(routineData.dailyTasks);
  const combinedIndex = calculateCombinedWeeklyIndex(
    weeklyPercent,
    dailyPercent,
    weights,
  );

  // Série semanal (Seg-Dom) com base nos hábitos diários marcados
  const weeklySeries: AdherencePeriodPoint[] = DAYS_OF_WEEK.map((day) => {
    const total = routineData.dailyTasks.length;
    if (total === 0) return { label: day, percent: 0 };
    const done = routineData.dailyTasks.filter((h) => h.days[day]).length;
    return {
      label: day,
      percent: roundPercent((done / total) * 100),
    };
  });

  // Série trimestral (Q1-Q4): usa histórico real de semanas quando disponível,
  // com fallback seguro para o roadmap / índice atual.
  const historyEntries = Object.values(routineData.weekHistory ?? {});
  const quarterBuckets: Record<number, number[]> = { 1: [], 2: [], 3: [], 4: [] };
  for (const snap of historyEntries) {
    const monthNum = Number(snap.weekStartDate.slice(5, 7));
    if (monthNum >= 1 && monthNum <= 12) {
      const q = Math.ceil(monthNum / 3);
      const snapCombined = calculateCombinedWeeklyIndex(
        snap.weeklyPercent,
        snap.dailyPercent,
        weights,
      );
      quarterBuckets[q].push(snapCombined);
    }
  }

  const hasHistory = historyEntries.length > 0;
  const quarterlySeries: AdherencePeriodPoint[] =
    routineData.roadmap.length > 0
      ? routineData.roadmap.map((phase, idx, arr) => {
          const bucket = quarterBuckets[idx + 1] ?? [];
          if (hasHistory && bucket.length > 0) {
            const avgQ = roundPercent(
              bucket.reduce((s, v) => s + v, 0) / bucket.length,
            );
            return {
              label: phase.phase,
              percent: avgQ,
            };
          }
          const totalMs = phase.milestones.length;
          const doneMs = phase.milestones.filter((m) => m.completed).length;
          const milestonePct =
            totalMs > 0 ? roundPercent((doneMs / totalMs) * 100) : combinedIndex;
          // No último trimestre em curso, pondera marcos com o índice combinado atual
          const pct =
            idx === arr.length - 1
              ? roundPercent((milestonePct + combinedIndex) / 2)
              : milestonePct;
          return {
            label: phase.phase,
            percent: pct,
          };
        })
      : hasHistory
        ? ([1, 2, 3, 4] as const)
            .filter((q) => quarterBuckets[q].length > 0)
            .map((q) => ({
              label: `Q${q}`,
              percent: roundPercent(
                quarterBuckets[q].reduce((s, v) => s + v, 0) /
                  quarterBuckets[q].length,
              ),
            }))
        : [{ label: 'Q1–Q4', percent: combinedIndex }];

  // Série semestral (S1 e S2)
  const firstHalf = quarterlySeries.slice(0, 2);
  const secondHalf = quarterlySeries.slice(2);
  const avg = (pts: AdherencePeriodPoint[]) =>
    pts.length > 0
      ? roundPercent(pts.reduce((s, p) => s + p.percent, 0) / pts.length)
      : combinedIndex;

  const semiannualSeries: AdherencePeriodPoint[] = [
    { label: '1º Semestre', percent: avg(firstHalf) },
    {
      label: '2º Semestre',
      percent: secondHalf.length > 0 ? avg(secondHalf) : combinedIndex,
    },
  ];

  // Média anual consolidada
  const perfGoalPcts = routineData.performanceGoals.map((g) =>
    calculatePerformanceGoalPercent(g.currentValue, g.targetValue),
  );
  const perfAvg =
    perfGoalPcts.length > 0
      ? perfGoalPcts.reduce((a, b) => a + b, 0) / perfGoalPcts.length
      : combinedIndex;
  const semesterAvg = avg(semiannualSeries);
  const annualPercent = roundPercent((semesterAvg + perfAvg) / 2);

  return {
    weeklyPercent,
    dailyPercent,
    combinedIndex,
    weeklySeries,
    quarterlySeries,
    semiannualSeries,
    annualPercent,
  };
}
