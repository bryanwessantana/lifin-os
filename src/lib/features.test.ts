import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { generateCoachInsights } from './coachInsights';
import { parseQuickAddInput } from './quickAddParser';
import type { FinancialGoal } from '../types/finance';

describe('Smart Quick Add parser', () => {
  const goals: FinancialGoal[] = [
    {
      id: 'goal-reserva',
      name: 'Reserva de Emergência',
      category: 'Segurança',
      targetAmount: 15000,
      initialBalance: 4000,
      priority: 'ALTA',
      color: '#10b981',
      movements: [],
    },
  ];

  it('parses expense expression like "almoço 35 vr"', () => {
    const res = parseQuickAddInput('almoço 35 vr', goals);
    assert.ok(res);
    assert.equal(res.kind, 'EXPENSE');
    if (res.kind === 'EXPENSE') {
      assert.equal(res.amount, 35);
      assert.equal(res.paymentMethod, 'VR');
      assert.equal(res.category, 'Alimentação');
    }
  });

  it('parses goal contribution expression like "aporte 500 reserva"', () => {
    const res = parseQuickAddInput('aporte 500 reserva', goals);
    assert.ok(res);
    assert.equal(res.kind, 'GOAL_MOVEMENT');
    if (res.kind === 'GOAL_MOVEMENT') {
      assert.equal(res.goalId, 'goal-reserva');
      assert.equal(res.movementType, 'APORTE');
      assert.equal(res.amount, 500);
    }
  });

  it('parses routine expression like "ler 20min"', () => {
    const res = parseQuickAddInput('ler 20min', goals);
    assert.ok(res);
    assert.equal(res.kind, 'ROUTINE_TASK');
    if (res.kind === 'ROUTINE_TASK') {
      assert.equal(res.category, 'ESTUDOS');
    }
  });
});

describe('Local Coach insights engine', () => {
  it('generates deterministic insights for pending expenses and routine gap', () => {
    const insights = generateCoachInsights({
      monthLabel: 'Dezembro 2026',
      consistencyTarget: 85,
      comparison: {
        current: {
          monthKey: '2026-12',
          totalIncomes: 5000,
          totalExpenses: 4000,
          surplus: 1000,
          paidIncomes: 5000,
          paidExpenses: 3200,
          pendingExpenses: 800,
          plannedExpenses: 3500,
          unplannedExpenses: 500,
        },
        previous: null,
        incomesDiff: 0,
        expensesDiff: 0,
        surplusDiff: 0,
        surplusDiffPercent: null,
      },
      consolidatedGoals: {
        monthlyFlowRow: {
          id: 'monthly-surplus',
          name: 'Meta de Sobra Mensal',
          subtitle: 'Fluxo do mês',
          kind: 'MONTHLY_SURPLUS',
          planned: 1000,
          achieved: 1200,
          percentAchieved: 120,
          difference: 200,
          isMet: true,
        },
        goalRows: [
          {
            id: 'goal-reserva',
            name: 'Reserva de Emergência',
            subtitle: 'Segurança',
            kind: 'GOAL',
            planned: 15000,
            achieved: 9000,
            percentAchieved: 60,
            difference: -6000,
            isMet: false,
          },
        ],
        rows: [
          {
            id: 'goal-reserva',
            name: 'Reserva de Emergência',
            subtitle: 'Segurança',
            kind: 'GOAL',
            planned: 15000,
            achieved: 9000,
            percentAchieved: 60,
            difference: -6000,
            isMet: false,
          },
        ],
        metCount: 0,
        unmetCount: 1,
        totalPlanned: 15000,
        totalAchieved: 9000,
        overallPercent: 60,
        overallDifference: -6000,
      },
      adherence: {
        weeklyPercent: 70,
        dailyPercent: 80,
        combinedIndex: 75,
        weeklySeries: [],
        quarterlySeries: [],
        semiannualSeries: [],
        annualPercent: 78,
      },
    });

    assert.ok(insights.some((i) => i.id === 'pending-expenses'));
    assert.ok(insights.some((i) => i.id === 'unplanned-expenses'));
    assert.ok(insights.some((i) => i.id === 'routine-below-target'));
    assert.ok(insights.some((i) => i.id === 'goal-closest'));
  });
});
