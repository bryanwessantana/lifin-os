'use client';

import { Check, Minus, Pencil, PiggyBank, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useLifeOs } from '@/context/LifeOsContext';
import { calculateGoalProgress } from '@/lib/calculations';
import { formatBRL, formatPercent, formatSignedBRL } from '@/lib/format';
import type {
  FinancialGoal,
  GoalCategory,
  GoalMovementType,
  GoalPriority,
  MonthKey,
  PaymentMethod,
} from '@/types/finance';

const GOAL_CATEGORIES: GoalCategory[] = [
  'Segurança',
  'Missão / Propósito',
  'Mobilidade',
  'Educação',
  'Patrimônio',
  'Lazer',
];

export interface NewGoalMovementPayload {
  goalId: string;
  monthKey: MonthKey;
  type: GoalMovementType;
  amount: number;
  description: string;
  paymentMethod: PaymentMethod;
}

interface GoalsSectionProps {
  monthKey: MonthKey;
  goals: FinancialGoal[];
  onAddGoalMovement: (payload: NewGoalMovementPayload) => void;
}

export function GoalsSection({
  monthKey,
  goals,
  onAddGoalMovement,
}: GoalsSectionProps) {
  const { addGoal, updateGoal, deleteGoal } = useLifeOs();
  const [activeGoalId, setActiveGoalId] = useState<string | null>(null);
  const [movementType, setMovementType] = useState<GoalMovementType>('APORTE');
  const [amountInput, setAmountInput] = useState('');
  const [description, setDescription] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cofrinho');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [isNewGoalOpen, setIsNewGoalOpen] = useState(false);
  const [newGoalName, setNewGoalName] = useState('');
  const [newGoalCategory, setNewGoalCategory] = useState<GoalCategory>('Segurança');
  const [newGoalTarget, setNewGoalTarget] = useState('');
  const [newGoalPriority, setNewGoalPriority] = useState<GoalPriority>('ALTA');

  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [editGoalName, setEditGoalName] = useState('');
  const [editGoalCategory, setEditGoalCategory] = useState<GoalCategory>('Segurança');
  const [editGoalTarget, setEditGoalTarget] = useState('');
  const [editGoalPriority, setEditGoalPriority] = useState<GoalPriority>('ALTA');
  const [confirmDeleteGoalId, setConfirmDeleteGoalId] = useState<string | null>(null);

  const openMovementForm = (goalId: string, defaultType: GoalMovementType) => {
    setActiveGoalId(goalId);
    setMovementType(defaultType);
    setAmountInput('');
    setDescription('');
    setPaymentMethod(defaultType === 'APORTE' ? 'Cofrinho' : 'Pix');
    setErrorMsg(null);
  };

  const handleSubmit = (
    e: React.FormEvent,
    goal: FinancialGoal,
    currentAccumulated: number,
  ) => {
    e.preventDefault();
    const parsedAmount = Number(amountInput.replace(',', '.'));

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg('Informe um valor maior que zero.');
      return;
    }

    if (movementType !== 'APORTE' && parsedAmount > currentAccumulated) {
      setErrorMsg(
        `O resgate/uso não pode exceder o saldo acumulado (${formatBRL(currentAccumulated)}).`,
      );
      return;
    }

    onAddGoalMovement({
      goalId: goal.id,
      monthKey,
      type: movementType,
      amount: parsedAmount,
      description:
        description.trim() ||
        (movementType === 'APORTE'
          ? `Aporte em ${goal.name}`
          : `Resgate/Uso de ${goal.name}`),
      paymentMethod,
    });

    setActiveGoalId(null);
    setErrorMsg(null);
  };

  const handleCreateGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const target = Number(newGoalTarget.replace(',', '.'));
    if (!newGoalName.trim() || !Number.isFinite(target) || target <= 0) return;
    addGoal({
      name: newGoalName.trim(),
      category: newGoalCategory,
      targetAmount: target,
      priority: newGoalPriority,
    });
    setNewGoalName('');
    setNewGoalTarget('');
    setIsNewGoalOpen(false);
  };

  const startEditGoal = (goal: FinancialGoal) => {
    setEditingGoalId(goal.id);
    setEditGoalName(goal.name);
    setEditGoalCategory(goal.category);
    setEditGoalTarget(String(goal.targetAmount));
    setEditGoalPriority(goal.priority);
    setConfirmDeleteGoalId(null);
  };

  const handleSaveGoalEdit = (e: React.FormEvent, goalId: string) => {
    e.preventDefault();
    const target = Number(editGoalTarget.replace(',', '.'));
    if (!editGoalName.trim() || !Number.isFinite(target) || target <= 0) return;
    updateGoal(goalId, {
      name: editGoalName.trim(),
      category: editGoalCategory,
      targetAmount: target,
      priority: editGoalPriority,
    });
    setEditingGoalId(null);
  };

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-lg shadow-black/20">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
            <PiggyBank className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
            Reservas, Investimentos e Metas
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Acompanhe o acumulado real, o reservado no mês selecionado e registre aportes ou resgates/usos.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsNewGoalOpen((prev) => !prev)}
          className="inline-flex items-center gap-1.5 self-start rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-cyan-500 dark:bg-cyan-500 dark:text-slate-950"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Nova meta
        </button>
      </div>

      {isNewGoalOpen && (
        <form
          onSubmit={handleCreateGoal}
          className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 sm:grid-cols-2 lg:grid-cols-5"
        >
          <input
            type="text"
            required
            value={newGoalName}
            onChange={(e) => setNewGoalName(e.target.value)}
            placeholder="Nome da meta (ex.: Viagem)"
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
          />
          <select
            value={newGoalCategory}
            onChange={(e) => setNewGoalCategory(e.target.value as GoalCategory)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
          >
            {GOAL_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            type="number"
            step="0.01"
            min="1"
            required
            value={newGoalTarget}
            onChange={(e) => setNewGoalTarget(e.target.value)}
            placeholder="Valor-alvo (R$)"
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
          />
          <select
            value={newGoalPriority}
            onChange={(e) => setNewGoalPriority(e.target.value as GoalPriority)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
          >
            <option value="ALTA">Prioridade Alta</option>
            <option value="MEDIA">Prioridade Média</option>
            <option value="BAIXA">Prioridade Baixa</option>
          </select>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="flex-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              Criar meta
            </button>
            <button
              type="button"
              onClick={() => setIsNewGoalOpen(false)}
              aria-label="Cancelar nova meta"
              className="rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
      )}

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        {goals.map((goal) => {
          const progress = calculateGoalProgress(goal);

          // Movimentação líquida no mês selecionado
          const monthMovements = goal.movements.filter(
            (m) => m.monthKey === monthKey,
          );
          const monthNet = monthMovements.reduce((sum, m) => {
            return m.type === 'APORTE' ? sum + m.amount : sum - m.amount;
          }, 0);

          const isFormOpen = activeGoalId === goal.id;

          return (
            <div
              key={goal.id}
              className="flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 transition-colors hover:border-[var(--border-subtle)]"
            >
              <div>
                {/* Header do Card */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                      {goal.category}
                    </span>
                    <h3 className="truncate text-base font-semibold text-[var(--text-primary)]">
                      {goal.name}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        progress.isGoalMet
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                      }`}
                    >
                      {formatPercent(progress.percentAchieved)}
                    </span>
                    <button
                      type="button"
                      onClick={() => startEditGoal(goal)}
                      aria-label={`Editar meta ${goal.name}`}
                      title="Editar meta"
                      className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    {confirmDeleteGoalId === goal.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            deleteGoal(goal.id);
                            setConfirmDeleteGoalId(null);
                          }}
                          className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-rose-500"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteGoalId(null)}
                          aria-label="Cancelar exclusão"
                          className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteGoalId(goal.id)}
                        aria-label={`Excluir meta ${goal.name}`}
                        title="Excluir meta"
                        className="rounded-md p-1 text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {editingGoalId === goal.id && (
                  <form
                    onSubmit={(e) => handleSaveGoalEdit(e, goal.id)}
                    className="mt-3 space-y-2 rounded-lg border border-cyan-500/30 bg-[var(--bg-surface)] p-2.5 text-xs"
                  >
                    <input
                      type="text"
                      required
                      value={editGoalName}
                      onChange={(e) => setEditGoalName(e.target.value)}
                      aria-label="Nome da meta"
                      className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs text-[var(--text-primary)]"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={editGoalCategory}
                        onChange={(e) =>
                          setEditGoalCategory(e.target.value as GoalCategory)
                        }
                        aria-label="Categoria da meta"
                        className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs text-[var(--text-primary)]"
                      >
                        {GOAL_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        min="1"
                        required
                        value={editGoalTarget}
                        onChange={(e) => setEditGoalTarget(e.target.value)}
                        aria-label="Valor-alvo da meta"
                        className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs text-[var(--text-primary)]"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <select
                        value={editGoalPriority}
                        onChange={(e) =>
                          setEditGoalPriority(e.target.value as GoalPriority)
                        }
                        aria-label="Prioridade da meta"
                        className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs text-[var(--text-primary)]"
                      >
                        <option value="ALTA">Alta</option>
                        <option value="MEDIA">Média</option>
                        <option value="BAIXA">Baixa</option>
                      </select>
                      <div className="flex items-center gap-1">
                        <button
                          type="submit"
                          aria-label="Salvar edição da meta"
                          className="inline-flex items-center gap-1 rounded bg-emerald-500 px-2 py-1 text-[11px] font-semibold text-slate-950 hover:bg-emerald-400"
                        >
                          <Check className="h-3 w-3" /> Salvar
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingGoalId(null)}
                          className="rounded border border-[var(--border-subtle)] px-2 py-1 text-[11px] text-[var(--text-secondary)]"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {/* Barra de Progresso */}
                <div className="mt-3">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, progress.percentAchieved)}%`,
                        backgroundColor: goal.color || '#06b6d4',
                      }}
                    />
                  </div>
                </div>

                {/* Métricas: Reservado no mês, Acumulado real e Faltante */}
                <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-xs">
                  <div>
                    <span className="block text-[10px] uppercase text-[var(--text-secondary)]">
                      No mês
                    </span>
                    <span
                      className={`mt-0.5 block font-mono font-semibold ${
                        monthNet > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : monthNet < 0
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {formatSignedBRL(monthNet)}
                    </span>
                  </div>

                  <div>
                    <span className="block text-[10px] uppercase text-[var(--text-secondary)]">
                      Acumulado
                    </span>
                    <span className="mt-0.5 block font-mono font-semibold text-[var(--text-primary)]">
                      {formatBRL(progress.accumulated)}
                    </span>
                  </div>

                  <div>
                    <span className="block text-[10px] uppercase text-[var(--text-secondary)]">
                      {progress.isGoalMet ? 'Excedente' : 'Faltante'}
                    </span>
                    <span
                      className={`mt-0.5 block font-mono font-semibold ${
                        progress.isGoalMet
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-cyan-700 dark:text-cyan-300'
                      }`}
                    >
                      {progress.isGoalMet
                        ? formatSignedBRL(progress.differenceFromTarget)
                        : formatBRL(progress.remaining)}
                    </span>
                  </div>
                </div>

                <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                  <span>Meta: {formatBRL(progress.targetAmount)}</span>
                  <span>
                    Aportes: {formatBRL(progress.totalContributed)} · Resgates:{' '}
                    {formatBRL(progress.totalWithdrawn)}
                  </span>
                </div>
              </div>

              {/* Ações de Aporte / Resgate */}
              <div className="mt-4 pt-3 border-t border-[var(--border-subtle)]">
                {!isFormOpen ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openMovementForm(goal.id, 'APORTE')}
                      className="flex-1 rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/30 transition-colors hover:bg-emerald-500/25"
                    >
                      <Plus className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />
                      Aporte
                    </button>
                    <button
                      type="button"
                      onClick={() => openMovementForm(goal.id, 'RESGATE')}
                      disabled={progress.accumulated <= 0}
                      className="flex-1 rounded-lg bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/30 transition-colors hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Minus className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />
                      Resgate / Uso
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => handleSubmit(e, goal, progress.accumulated)}
                    className="space-y-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
                  >
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setMovementType('APORTE');
                          setErrorMsg(null);
                        }}
                        className={`flex-1 rounded py-1 text-[11px] font-semibold ${
                          movementType === 'APORTE'
                            ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/40'
                            : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                        }`}
                      >
                        Aporte
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMovementType('RESGATE');
                          setErrorMsg(null);
                        }}
                        className={`flex-1 rounded py-1 text-[11px] font-semibold ${
                          movementType === 'RESGATE'
                            ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/40'
                            : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                        }`}
                      >
                        Resgate
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMovementType('PAGAMENTO');
                          setErrorMsg(null);
                        }}
                        className={`flex-1 rounded py-1 text-[11px] font-semibold ${
                          movementType === 'PAGAMENTO'
                            ? 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 ring-1 ring-cyan-500/40'
                            : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                        }`}
                      >
                        Uso / Pagto
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={amountInput}
                        onChange={(e) => {
                          setAmountInput(e.target.value);
                          setErrorMsg(null);
                        }}
                        placeholder="Valor (R$)"
                        className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
                      />
                      <select
                        value={paymentMethod}
                        onChange={(e) =>
                          setPaymentMethod(e.target.value as PaymentMethod)
                        }
                        className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
                      >
                        <option value="Cofrinho">Cofrinho</option>
                        <option value="Pix">Pix</option>
                        <option value="Débito">Débito</option>
                        <option value="Crédito">Crédito</option>
                      </select>
                    </div>

                    <input
                      type="text"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Descrição (opcional)"
                      className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
                    />

                    {errorMsg && (
                      <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        {errorMsg}
                      </p>
                    )}

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveGoalId(null)}
                        className="rounded px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="rounded bg-cyan-500 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
                      >
                        Confirmar
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
