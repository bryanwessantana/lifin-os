import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ExpenseItem, FinancialGoal } from '@/types/finance';
import { syncGoalsWithExpense } from './goalSync';

const BASE_GOALS: FinancialGoal[] = [
  {
    id: 'goal-1',
    name: 'Reserva',
    category: 'Segurança',
    targetAmount: 5000,
    initialBalance: 1000,
    priority: 'ALTA',
    color: '#10b981',
    movements: [],
  },
  {
    id: 'goal-2',
    name: 'Viagem',
    category: 'Lazer',
    targetAmount: 3000,
    initialBalance: 500,
    priority: 'MEDIA',
    color: '#06b6d4',
    movements: [],
  },
];

const BASE_EXPENSE: ExpenseItem = {
  id: 'exp-1',
  monthKey: '2026-12',
  description: 'Aporte Reserva',
  category: 'Reserva / Metas',
  amount: 400,
  dueDate: '2026-12-10',
  paymentMethod: 'Pix',
  status: 'PENDENTE',
  isPlanned: true,
  isFixed: false,
  goalId: 'goal-1',
  goalMovementId: 'mov-tx-exp-1',
};

describe('syncGoalsWithExpense', () => {
  it('does not add goal movement while expense is PENDENTE, and adds on PAGO', () => {
    const pendingGoals = syncGoalsWithExpense(BASE_GOALS, BASE_EXPENSE);
    assert.equal(pendingGoals[0].movements.length, 0);

    const paidExpense: ExpenseItem = {
      ...BASE_EXPENSE,
      status: 'PAGO',
      paidDate: '2026-12-10',
    };
    const paidGoals = syncGoalsWithExpense(pendingGoals, paidExpense);
    assert.equal(paidGoals[0].movements.length, 1);
    assert.equal(paidGoals[0].movements[0].amount, 400);

    // Toggling back to PENDENTE removes the movement
    const revertedGoals = syncGoalsWithExpense(paidGoals, BASE_EXPENSE);
    assert.equal(revertedGoals[0].movements.length, 0);
  });

  it('updates movement amount/date and moves between goals when edited', () => {
    const paidExpense: ExpenseItem = {
      ...BASE_EXPENSE,
      status: 'PAGO',
      paidDate: '2026-12-10',
    };
    const afterAdd = syncGoalsWithExpense(BASE_GOALS, paidExpense);

    const editedExpense: ExpenseItem = {
      ...paidExpense,
      amount: 650,
      dueDate: '2027-01-05',
      goalId: 'goal-2',
    };
    const afterEdit = syncGoalsWithExpense(afterAdd, editedExpense, {
      previousGoalId: 'goal-1',
      previousMovementId: 'mov-tx-exp-1',
    });

    assert.equal(afterEdit[0].movements.length, 0);
    assert.equal(afterEdit[1].movements.length, 1);
    assert.equal(afterEdit[1].movements[0].amount, 650);
    assert.equal(afterEdit[1].movements[0].monthKey, '2027-01');
  });

  it('removes movement when expense is deleted', () => {
    const paidExpense: ExpenseItem = {
      ...BASE_EXPENSE,
      status: 'PAGO',
      paidDate: '2026-12-10',
    };
    const afterAdd = syncGoalsWithExpense(BASE_GOALS, paidExpense);
    const afterDelete = syncGoalsWithExpense(afterAdd, paidExpense, {
      remove: true,
    });
    assert.equal(afterDelete[0].movements.length, 0);
  });
});
