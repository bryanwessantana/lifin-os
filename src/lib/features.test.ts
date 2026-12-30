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
      assert.equal(res.description, 'Almoço');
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

  it('cleans orphan commas and extracts status from "internet do celular, serviços, 150, débito, pago"', () => {
    const res = parseQuickAddInput('internet do celular, serviços, 150, débito, pago', goals);
    assert.ok(res);
    assert.equal(res.kind, 'EXPENSE');
    if (res.kind === 'EXPENSE') {
      assert.equal(res.description, 'Internet do celular, serviços');
      assert.equal(res.amount, 150);
      assert.equal(res.category, 'Assinaturas');
      assert.equal(res.paymentMethod, 'Débito');
      assert.equal(res.status, 'PAGO');
    }
  });

  it('recognizes pending status and cleans description for "Fatura cartão, lazer, 920, crédito, pendente"', () => {
    const res = parseQuickAddInput('Fatura cartão, lazer, 920, crédito, pendente', goals);
    assert.ok(res);
    assert.equal(res.kind, 'EXPENSE');
    if (res.kind === 'EXPENSE') {
      assert.equal(res.description, 'Fatura cartão, lazer');
      assert.equal(res.amount, 920);
      assert.equal(res.category, 'Lazer');
      assert.equal(res.paymentMethod, 'Crédito');
      assert.equal(res.status, 'PENDENTE');
    }
  });

  it('maps reserva/metas and strips trailing prepositions in "Viagem europa, reserva/metas, 2027, pago por pix"', () => {
    const res = parseQuickAddInput('Viagem europa, reserva/metas, 2027, pago por pix', goals);
    assert.ok(res);
    assert.equal(res.kind, 'EXPENSE');
    if (res.kind === 'EXPENSE') {
      assert.equal(res.description, 'Viagem europa, reserva/metas');
      assert.equal(res.amount, 2027);
      assert.equal(res.category, 'Reserva / Metas');
      assert.equal(res.paymentMethod, 'Pix');
      assert.equal(res.status, 'PAGO');
    }
  });

  it('handles status phrases ("a pagar", "em aberto", "recebido") and trailing prepositions', () => {
    const aPagar = parseQuickAddInput('Aluguel, 1500, no boleto, a pagar', goals);
    assert.ok(aPagar && aPagar.kind === 'EXPENSE');
    assert.equal(aPagar.description, 'Aluguel');
    assert.equal(aPagar.status, 'PENDENTE');
    assert.equal(aPagar.paymentMethod, 'Boleto');

    const emAberto = parseQuickAddInput('Conta de luz 220 com pix em aberto', goals);
    assert.ok(emAberto && emAberto.kind === 'EXPENSE');
    assert.equal(emAberto.description, 'Conta de luz');
    assert.equal(emAberto.status, 'PENDENTE');
    assert.equal(emAberto.paymentMethod, 'Pix');

    const recebido = parseQuickAddInput('Freela site, 1200, em pix, recebido', goals);
    assert.ok(recebido && recebido.kind === 'INCOME');
    assert.equal(recebido.description, 'Site');
    assert.equal(recebido.status, 'PAGO');
    assert.equal(recebido.category, 'Freelance');

    const aporteWithoutGoals = parseQuickAddInput('Aporte meta carro, 600, de pix', []);
    assert.ok(aporteWithoutGoals && aporteWithoutGoals.kind === 'EXPENSE');
    assert.equal(aporteWithoutGoals.description, 'Meta carro');
    assert.equal(aporteWithoutGoals.category, 'Reserva / Metas');
    assert.equal(aporteWithoutGoals.paymentMethod, 'Pix');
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
          hasTarget: true,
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
            hasTarget: true,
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
            hasTarget: true,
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
