import type { ExpenseItem, FinancialGoal, GoalMovement, MonthKey } from '@/types/finance';

/**
 * Sincroniza a lista de metas com o estado atual de uma despesa vinculada.
 * - Se `expense` está PAGO e possui `goalId`, garante o movimento correspondente na meta.
 * - Se `expense` está PENDENTE, sem `goalId` ou foi removida (`remove = true`),
 *   remove qualquer movimento anteriormente vinculado a ela.
 */
export function syncGoalsWithExpense(
  goals: FinancialGoal[],
  expense: ExpenseItem,
  options?: { previousGoalId?: string; previousMovementId?: string; remove?: boolean },
): FinancialGoal[] {
  const prevGoalId = options?.previousGoalId ?? expense.goalId;
  const prevMovId = options?.previousMovementId ?? expense.goalMovementId;
  const shouldRemove = options?.remove === true;

  const targetGoalId = shouldRemove ? undefined : expense.goalId;
  const targetMovId =
    targetGoalId ? (expense.goalMovementId ?? `mov-tx-${expense.id}`) : undefined;
  const isPaid = !shouldRemove && expense.status === 'PAGO' && Boolean(targetGoalId);

  const monthCandidate = expense.dueDate.slice(0, 7);
  const movementMonthKey: MonthKey = /^\d{4}-\d{2}$/.test(monthCandidate)
    ? (monthCandidate as MonthKey)
    : expense.monthKey;

  return goals.map((goal) => {
    let movements = goal.movements;

    // Remove movimento antigo caso tenha mudado de meta, virado pendente ou sido excluído
    if (prevMovId && (goal.id === prevGoalId || goal.id === targetGoalId)) {
      if (!isPaid || goal.id !== targetGoalId || prevMovId !== targetMovId) {
        movements = movements.filter((m) => m.id !== prevMovId);
      }
    }

    if (isPaid && goal.id === targetGoalId && targetMovId) {
      const nextMovement: GoalMovement = {
        id: targetMovId,
        goalId: goal.id,
        monthKey: movementMonthKey,
        date: expense.dueDate,
        type: 'APORTE',
        amount: expense.amount,
        description: expense.description,
        paymentMethod: expense.paymentMethod,
      };
      const exists = movements.some((m) => m.id === targetMovId);
      movements = exists
        ? movements.map((m) => (m.id === targetMovId ? nextMovement : m))
        : [...movements, nextMovement];
    }

    if (movements === goal.movements) return goal;
    return { ...goal, movements };
  });
}
