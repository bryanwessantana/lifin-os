import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  calculateBudgetHealth,
  calculateCategoryAllocation,
  calculateCombinedWeeklyIndex,
  calculateConsolidatedFinancialGoals,
  calculateDailyHabitPercent,
  calculateDailyTasksWeeklyAverage,
  calculateGoalProgress,
  calculateMonthComparison,
  calculateMonthlySummary,
  calculatePaymentMethodBreakdown,
  calculatePerformanceGoalPercent,
  calculatePeriodAdherenceSnapshots,
  calculateTotalExpenses,
  calculateTotalIncomes,
  calculateWeeklyRoutineMetrics,
  calculateWeeklyTasksPercent,
  getPreviousMonthKey,
  rolloverUncompletedWeeklyTasks,
} from './calculations';
import { formatWeekRangeLabel, snapToWeekMonday } from './dateUtils';
import type { ExpenseItem, FinancialGoal, MonthlyFinanceRecord } from '../types/finance';
import type { DailyHabit, RoutineWeekData, WeeklyTask } from '../types/routine';

describe('Finance calculations', () => {
  const janRecord: MonthlyFinanceRecord = {
    monthKey: '2026-01',
    year: 2026,
    month: 1,
    label: 'Janeiro 2026',
    incomes: [
      {
        id: 'i1',
        monthKey: '2026-01',
        description: 'Salário',
        category: 'Salário',
        amount: 4200,
        date: '2026-01-05',
        paymentMethod: 'Pix',
        status: 'PAGO',
        isPlanned: true,
      },
      {
        id: 'i2',
        monthKey: '2026-01',
        description: 'Freela pendente',
        category: 'Freelance',
        amount: 800,
        date: '2026-01-25',
        paymentMethod: 'Pix',
        status: 'PENDENTE',
        isPlanned: false,
      },
    ],
    expenses: [
      {
        id: 'e1',
        monthKey: '2026-01',
        description: 'Aluguel / Contas',
        category: 'Moradia',
        amount: 1500,
        dueDate: '2026-01-10',
        paidDate: '2026-01-10',
        paymentMethod: 'Pix',
        status: 'PAGO',
        isPlanned: true,
        isFixed: true,
      },
      {
        id: 'e2',
        monthKey: '2026-01',
        description: 'Imprevisto',
        category: 'Imprevistos',
        amount: 500,
        dueDate: '2026-01-20',
        paymentMethod: 'Crédito',
        status: 'PENDENTE',
        isPlanned: false,
        isFixed: false,
      },
    ],
  };

  const febRecord: MonthlyFinanceRecord = {
    monthKey: '2026-02',
    year: 2026,
    month: 2,
    label: 'Fevereiro 2026',
    incomes: [
      {
        id: 'i3',
        monthKey: '2026-02',
        description: 'Salário',
        category: 'Salário',
        amount: 4200,
        date: '2026-02-05',
        paymentMethod: 'Pix',
        status: 'PAGO',
        isPlanned: true,
      },
    ],
    expenses: [
      {
        id: 'e3',
        monthKey: '2026-02',
        description: 'Despesas Fixas',
        category: 'Moradia',
        amount: 1800,
        dueDate: '2026-02-10',
        paidDate: '2026-02-10',
        paymentMethod: 'Pix',
        status: 'PAGO',
        isPlanned: true,
        isFixed: true,
      },
    ],
  };

  it('calculates total incomes and expenses with and without onlyPaid filter', () => {
    assert.equal(calculateTotalIncomes(janRecord.incomes), 5000);
    assert.equal(calculateTotalIncomes(janRecord.incomes, { onlyPaid: true }), 4200);
    assert.equal(calculateTotalExpenses(janRecord.expenses), 2000);
    assert.equal(calculateTotalExpenses(janRecord.expenses, { onlyPaid: true }), 1500);
  });

  it('calculates monthly summary and surplus correctly', () => {
    const summary = calculateMonthlySummary(janRecord);
    assert.equal(summary.totalIncomes, 5000);
    assert.equal(summary.totalExpenses, 2000);
    assert.equal(summary.surplus, 3000);
    assert.equal(summary.plannedExpenses, 1500);
    assert.equal(summary.unplannedExpenses, 500);
    assert.equal(summary.pendingExpenses, 500);
  });

  it('computes previous month key and month-over-month comparison', () => {
    assert.equal(getPreviousMonthKey('2026-02'), '2026-01');
    assert.equal(getPreviousMonthKey('2026-01'), '2025-12');

    const comp = calculateMonthComparison(febRecord, janRecord);
    assert.equal(comp.current.surplus, 2400);
    assert.equal(comp.previous?.surplus, 3000);
    assert.equal(comp.incomesDiff, -800);
    assert.equal(comp.expensesDiff, -200);
    assert.equal(comp.surplusDiff, -600);
    assert.equal(comp.surplusDiffPercent, -20);
  });

  it('handles goal contributions, withdrawals, and payments safely', () => {
    const goal: FinancialGoal = {
      id: 'g1',
      name: 'Reserva de Emergência',
      category: 'Segurança',
      targetAmount: 10000,
      initialBalance: 2000,
      priority: 'ALTA',
      color: '#10b981',
      movements: [
        {
          id: 'm1',
          goalId: 'g1',
          monthKey: '2026-01',
          date: '2026-01-05',
          type: 'APORTE',
          amount: 1500,
          description: 'Aporte',
        },
        {
          id: 'm2',
          goalId: 'g1',
          monthKey: '2026-02',
          date: '2026-02-10',
          type: 'RESGATE',
          amount: 500,
          description: 'Resgate',
        },
        {
          id: 'm3',
          goalId: 'g1',
          monthKey: '2026-03',
          date: '2026-03-10',
          type: 'PAGAMENTO',
          amount: 200,
          description: 'Pagamento direto',
        },
      ],
    };

    const progress = calculateGoalProgress(goal);
    assert.equal(progress.totalContributed, 1500);
    assert.equal(progress.totalWithdrawn, 700);
    assert.equal(progress.accumulated, 2800);
    assert.equal(progress.remaining, 7200);
    assert.equal(progress.percentAchieved, 28);
    assert.equal(progress.differenceFromTarget, -7200);
    assert.equal(progress.isGoalMet, false);
  });

  it('never produces negative accumulated balance if withdrawals exceed balance', () => {
    const overspentGoal: FinancialGoal = {
      id: 'g2',
      name: 'CNH',
      category: 'Mobilidade',
      targetAmount: 3000,
      initialBalance: 500,
      priority: 'MEDIA',
      color: '#f59e0b',
      movements: [
        {
          id: 'm1',
          goalId: 'g2',
          monthKey: '2026-01',
          date: '2026-01-10',
          type: 'PAGAMENTO',
          amount: 900,
          description: 'Taxa extra',
        },
      ],
    };

    const progress = calculateGoalProgress(overspentGoal);
    assert.equal(progress.rawBalance, -400);
    assert.equal(progress.accumulated, 0);
    assert.equal(progress.remaining, 3000);
    assert.equal(progress.percentAchieved, 0);
  });
});

describe('Routine calculations', () => {
  const weeklyTasks: WeeklyTask[] = [
    {
      id: 'w1',
      title: 'Treinos',
      category: 'TREINO_SAUDE',
      targetCount: 4,
      completedCount: 4,
      progressPercent: 100,
      isCompleted: true,
      priority: 'ALTA',
    },
    {
      id: 'w2',
      title: 'Alura',
      category: 'ESTUDOS',
      targetCount: 4,
      completedCount: 2,
      progressPercent: 50,
      isCompleted: false,
      priority: 'MEDIA',
    },
  ];

  const dailyTasks: DailyHabit[] = [
    {
      id: 'd1',
      order: 1,
      title: 'Escrituras',
      category: 'ESPIRITUAL',
      targetDaysPerWeek: 7,
      days: { SEG: true, TER: true, QUA: true, QUI: true, SEX: true, SAB: true, DOM: true },
    },
    {
      id: 'd2',
      order: 2,
      title: 'Água 3L',
      category: 'TREINO_SAUDE',
      targetDaysPerWeek: 7,
      days: { SEG: true, TER: true, QUA: true, QUI: false, SEX: false, SAB: false, DOM: false },
    },
  ];

  it('calculates weekly tasks completion percent', () => {
    assert.equal(calculateWeeklyTasksPercent(weeklyTasks), 75);
    assert.equal(calculateWeeklyTasksPercent([]), 0);
  });

  it('calculates daily habit percent and weekly average', () => {
    assert.equal(calculateDailyHabitPercent(dailyTasks[0]), 100);
    assert.equal(calculateDailyHabitPercent(dailyTasks[1]), 42.9);
    assert.equal(calculateDailyTasksWeeklyAverage(dailyTasks), 71.5);
  });

  it('calculates combined weekly index', () => {
    const combined = calculateCombinedWeeklyIndex(75, 71.5);
    assert.equal(combined, 73.3);

    const metrics = calculateWeeklyRoutineMetrics(weeklyTasks, dailyTasks);
    assert.equal(metrics.weeklyTasksPercent, 75);
    assert.equal(metrics.dailyTasksAveragePercent, 71.5);
    assert.equal(metrics.combinedIndex, 73.3);
  });

  it('handles empty habits, custom index weights, and rollover of uncompleted weekly tasks', () => {
    assert.equal(calculateDailyTasksWeeklyAverage([]), 0);
    assert.equal(
      calculateCombinedWeeklyIndex(80, 60, { weekly: 0.7, daily: 0.3 }),
      74,
    );

    const carriedOver = rolloverUncompletedWeeklyTasks(weeklyTasks);
    assert.equal(carriedOver.length, 1);
    assert.equal(carriedOver[0].id, 'w2');
    assert.equal(carriedOver[0].isCompleted, false);

    assert.equal(calculatePerformanceGoalPercent(11, 12), 91.7);
    assert.equal(calculatePerformanceGoalPercent(15, 12), 100);
    assert.equal(calculatePerformanceGoalPercent(5, 0), 0);
  });
});

describe('Dashboard aggregation calculations', () => {
  it('computes budget health percentages and remaining balance', () => {
    const health = calculateBudgetHealth({
      monthKey: '2026-05',
      totalIncomes: 5000,
      totalExpenses: 3500,
      surplus: 1500,
      paidIncomes: 5000,
      paidExpenses: 3500,
      pendingExpenses: 0,
      plannedExpenses: 3500,
      unplannedExpenses: 0,
    });

    assert.equal(health.remainingToSpend, 1500);
    assert.equal(health.spentPercent, 70);
    assert.equal(health.remainingPercent, 30);
    assert.equal(health.isOverBudget, false);
  });

  it('groups expenses by payment method and category allocation', () => {
    const sampleExpenses: ExpenseItem[] = [
      {
        id: '1',
        monthKey: '2026-01',
        description: 'Mercado',
        category: 'Alimentação',
        amount: 600,
        dueDate: '2026-01-10',
        paymentMethod: 'VR',
        status: 'PAGO',
        isPlanned: true,
        isFixed: false,
      },
      {
        id: '2',
        monthKey: '2026-01',
        description: 'Cartão',
        category: 'Cartão de Crédito',
        amount: 300,
        dueDate: '2026-01-20',
        paymentMethod: 'Crédito',
        status: 'PAGO',
        isPlanned: true,
        isFixed: false,
      },
      {
        id: '3',
        monthKey: '2026-01',
        description: 'Dízimo',
        category: 'Dízimo e Ofertas',
        amount: 100,
        dueDate: '2026-01-05',
        paymentMethod: 'Pix',
        status: 'PAGO',
        isPlanned: true,
        isFixed: true,
      },
    ];

    const pm = calculatePaymentMethodBreakdown(sampleExpenses);
    assert.equal(pm.find((s) => s.id === 'vrvt')?.amount, 600);
    assert.equal(pm.find((s) => s.id === 'credito')?.amount, 300);
    assert.equal(pm.find((s) => s.id === 'pixOutros')?.amount, 100);

    const cats = calculateCategoryAllocation(sampleExpenses);
    assert.equal(cats[0].category, 'Alimentação');
    assert.equal(cats[0].percent, 60);
    assert.equal(cats.length, 3);
  });
});

describe('Consolidated performance calculations', () => {
  it('computes consolidated financial goal attainment and difference (achieved - target)', () => {
    const monthRec: MonthlyFinanceRecord = {
      monthKey: '2026-04',
      year: 2026,
      month: 4,
      label: 'Abril 2026',
      incomes: [
        {
          id: 'inc-1',
          monthKey: '2026-04',
          description: 'Salário',
          category: 'Salário',
          amount: 4000,
          date: '2026-04-05',
          paymentMethod: 'Pix',
          status: 'PAGO',
          isPlanned: true,
        },
      ],
      expenses: [
        {
          id: 'exp-1',
          monthKey: '2026-04',
          description: 'Contas',
          category: 'Moradia',
          amount: 2500,
          dueDate: '2026-04-10',
          paymentMethod: 'Pix',
          status: 'PAGO',
          isPlanned: true,
          isFixed: true,
        },
      ],
    };

    const goals: FinancialGoal[] = [
      {
        id: 'g-1',
        name: 'Reserva',
        category: 'Segurança',
        targetAmount: 5000,
        initialBalance: 3500,
        priority: 'ALTA',
        color: '#10b981',
        movements: [],
      },
      {
        id: 'g-2',
        name: 'Cumorah',
        category: 'Missão / Propósito',
        targetAmount: 2000,
        initialBalance: 2200,
        priority: 'MEDIA',
        color: '#6366f1',
        movements: [],
      },
    ];

    const summary = calculateConsolidatedFinancialGoals(goals, monthRec, 1200);
    assert.equal(summary.rows.length, 3);
    // Monthly surplus: 1500 vs 1200 target -> +300 (met)
    assert.equal(summary.rows[0].achieved, 1500);
    assert.equal(summary.rows[0].difference, 300);
    assert.equal(summary.rows[0].isMet, true);
    // Reserva: 3500 vs 5000 -> -1500 (unmet)
    assert.equal(summary.rows[1].difference, -1500);
    assert.equal(summary.rows[1].isMet, false);
    // Cumorah: 2200 vs 2000 -> +200 (met)
    assert.equal(summary.rows[2].difference, 200);
    assert.equal(summary.rows[2].isMet, true);

    assert.equal(summary.metCount, 1);
    assert.equal(summary.unmetCount, 1);

    // Monthly surplus row is separated in monthlyFlowRow and NOT mixed into cumulative goal totals
    const deficitMonth: MonthlyFinanceRecord = {
      ...monthRec,
      expenses: [
        {
          ...monthRec.expenses[0],
          amount: 4866.79, // surplus = 4000 - 4866.79 = -866.79
        },
      ],
    };
    const deficitGoals: FinancialGoal[] = [
      {
        ...goals[0],
        initialBalance: 2666.19,
      },
    ];
    const deficitSummary = calculateConsolidatedFinancialGoals(
      deficitGoals,
      deficitMonth,
      1200,
    );
    assert.equal(deficitSummary.monthlyFlowRow?.achieved, -866.79);
    assert.equal(deficitSummary.goalRows.length, 1);
    assert.equal(deficitSummary.totalAchieved, 2666.19);
    assert.equal(deficitSummary.totalPlanned, 5000);
    assert.equal(deficitSummary.metCount, 0);
    assert.equal(deficitSummary.unmetCount, 1);
  });

  it('treats zero-target goals and zero monthly savings target as neutral (not 100% achieved)', () => {
    const emptyMonth: MonthlyFinanceRecord = {
      monthKey: '2026-12',
      year: 2026,
      month: 12,
      label: 'Dezembro 2026',
      incomes: [],
      expenses: [],
    };
    const zeroGoal: FinancialGoal = {
      id: 'g-zero',
      name: 'Meta sem alvo',
      category: 'Segurança',
      targetAmount: 0,
      initialBalance: 0,
      priority: 'MEDIA',
      color: '#06b6d4',
      movements: [],
    };

    const progress = calculateGoalProgress(zeroGoal);
    assert.equal(progress.percentAchieved, 0);
    assert.equal(progress.isGoalMet, false);

    const summary = calculateConsolidatedFinancialGoals([zeroGoal], emptyMonth, 0);
    assert.equal(summary.monthlyFlowRow.hasTarget, false);
    assert.equal(summary.monthlyFlowRow.percentAchieved, 0);
    assert.equal(summary.monthlyFlowRow.isMet, false);
    assert.equal(summary.goalRows[0].hasTarget, false);
    assert.equal(summary.goalRows[0].percentAchieved, 0);
    assert.equal(summary.goalRows[0].isMet, false);
    assert.equal(summary.metCount, 0);
    assert.equal(summary.unmetCount, 0);
    assert.equal(summary.overallPercent, 0);
  });

  it('computes period adherence snapshots with custom weights', () => {
    const mockRoutine: RoutineWeekData = {
      weekLabel: 'Semana Teste',
      categories: {} as RoutineWeekData['categories'],
      blocks: [],
      weeklyTasks: [
        {
          id: 'w1',
          title: 'Task 1',
          category: 'ESTUDOS',
          targetCount: 1,
          completedCount: 1,
          progressPercent: 100,
          isCompleted: true,
          priority: 'ALTA',
        },
        {
          id: 'w2',
          title: 'Task 2',
          category: 'ESTUDOS',
          targetCount: 1,
          completedCount: 0,
          progressPercent: 0,
          isCompleted: false,
          priority: 'MEDIA',
        },
      ],
      dailyTasks: [
        {
          id: 'd1',
          order: 1,
          title: 'Hábito',
          category: 'TREINO_SAUDE',
          targetDaysPerWeek: 7,
          days: {
            SEG: true,
            TER: true,
            QUA: true,
            QUI: true,
            SEX: true,
            SAB: true,
            DOM: true,
          },
        },
      ],
      trainingAndStudyPlans: [],
      performanceGoals: [
        {
          id: 'pg1',
          title: 'Treinos',
          area: 'SAUDE',
          metricLabel: 'Sessões',
          currentValue: 80,
          targetValue: 100,
          unit: 'treinos',
          deadline: '2026-12-31',
          status: 'EM_ANDAMENTO',
        },
      ],
      roadmap: [
        {
          id: 'rm1',
          phase: 'Q1 2026',
          title: 'Fase 1',
          period: 'Jan-Mar',
          milestones: [
            { id: 'm1', title: 'Marco 1', completed: true, category: 'ESTUDOS' },
          ],
        },
      ],
    };

    const snapQ1 = calculatePeriodAdherenceSnapshots(
      mockRoutine,
      { weekly: 50, daily: 50 },
      { referenceDate: '2026-02-15' },
    );
    assert.equal(snapQ1.weeklyPercent, 50);
    assert.equal(snapQ1.dailyPercent, 100);
    assert.equal(snapQ1.combinedIndex, 75);
    assert.equal(snapQ1.weeklySeries.length, 7);
    assert.deepEqual(
      snapQ1.quarterlySeries.map((q) => q.label),
      ['Q1'],
    );
    assert.equal(snapQ1.semiannualSeries.length, 2);

    // Em Q2 (Abr–Jun) sem dados futuros, mostra Q1 e Q2
    const snapQ2 = calculatePeriodAdherenceSnapshots(
      mockRoutine,
      { weekly: 50, daily: 50 },
      { referenceDate: '2026-05-10' },
    );
    assert.deepEqual(
      snapQ2.quarterlySeries.map((q) => q.label),
      ['Q1', 'Q2'],
    );

    // Com dados planejados/reportados em quarter futuro (Q3), exibe o ano todo (Q1–Q4)
    const snapWithFuture = calculatePeriodAdherenceSnapshots(
      {
        ...mockRoutine,
        roadmap: [
          ...mockRoutine.roadmap,
          {
            id: 'rm-q3',
            phase: 'Q3 2026',
            title: 'Fase 3',
            period: 'Jul-Set',
            milestones: [{ id: 'm3', title: 'Marco futuro', completed: false, category: 'ESTUDOS' }],
          },
        ],
      },
      { weekly: 50, daily: 50 },
      { referenceDate: '2026-02-15' },
    );
    assert.deepEqual(
      snapWithFuture.quarterlySeries.map((q) => q.label),
      ['Q1', 'Q2', 'Q3', 'Q4'],
    );
  });

  it('formats Monday-to-Sunday week range label cleanly across month boundaries', () => {
    assert.equal(snapToWeekMonday('2026-12-30'), '2026-12-28');
    assert.equal(formatWeekRangeLabel('2026-12-28', 'pt-BR'), 'Seg 28 até Dom 3');
    assert.equal(formatWeekRangeLabel('2026-12-30', 'pt-BR'), 'Seg 28 até Dom 3');
    assert.equal(formatWeekRangeLabel('2026-12-28', 'en'), 'Mon 28 to Sun 3');
  });
});
