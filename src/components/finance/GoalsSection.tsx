'use client';

import { Check, Minus, Pencil, PiggyBank, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { useLifeOs } from '@/context/LifeOsContext';
import { calculateGoalProgress } from '@/lib/calculations';
import { cn } from '@/lib/cn';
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
    <Card>
      <CardHeader
        icon={<PiggyBank />}
        title="Reservas, Investimentos e Metas"
        description="Acompanhe o acumulado real, o reservado no mês selecionado e registre aportes ou resgates."
        actions={
          <Button
            variant={isNewGoalOpen ? 'outline' : 'primary'}
            size="sm"
            className="w-full sm:w-auto"
            onClick={() => setIsNewGoalOpen((prev) => !prev)}
            icon={
              isNewGoalOpen ? (
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )
            }
          >
            {isNewGoalOpen ? 'Fechar' : 'Nova meta'}
          </Button>
        }
      />

      <CardContent className="space-y-5">
        {isNewGoalOpen && (
          <form
            onSubmit={handleCreateGoal}
            className="grid grid-cols-1 gap-3 rounded-2xl bg-[var(--bg-elevated)] p-4 sm:grid-cols-2 lg:grid-cols-5"
          >
            <Input
              inputSize="sm"
              type="text"
              required
              value={newGoalName}
              onChange={(e) => setNewGoalName(e.target.value)}
              placeholder="Nome da meta (ex.: Viagem)"
              aria-label="Nome da nova meta"
            />
            <Select
              selectSize="sm"
              value={newGoalCategory}
              onChange={(e) => setNewGoalCategory(e.target.value as GoalCategory)}
              aria-label="Categoria da nova meta"
            >
              {GOAL_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
            <Input
              inputSize="sm"
              type="number"
              step="0.01"
              min="1"
              required
              value={newGoalTarget}
              onChange={(e) => setNewGoalTarget(e.target.value)}
              placeholder="Valor-alvo (R$)"
              aria-label="Valor-alvo da nova meta"
              className="font-mono"
            />
            <Select
              selectSize="sm"
              value={newGoalPriority}
              onChange={(e) => setNewGoalPriority(e.target.value as GoalPriority)}
              aria-label="Prioridade da nova meta"
            >
              <option value="ALTA">Prioridade Alta</option>
              <option value="MEDIA">Prioridade Média</option>
              <option value="BAIXA">Prioridade Baixa</option>
            </Select>
            <div className="flex items-center gap-2">
              <Button type="submit" variant="success" size="sm" className="flex-1">
                Criar meta
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setIsNewGoalOpen(false)}
                aria-label="Cancelar nova meta"
                icon={<X className="h-3.5 w-3.5" />}
              />
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {goals.map((goal) => {
            const progress = calculateGoalProgress(goal);
            const monthMovements = goal.movements.filter((m) => m.monthKey === monthKey);
            const monthNet = monthMovements.reduce(
              (sum, m) => (m.type === 'APORTE' ? sum + m.amount : sum - m.amount),
              0,
            );
            const isFormOpen = activeGoalId === goal.id;

            return (
              <div
                key={goal.id}
                className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]"
              >
                <div>
                  {/* Header do Card */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] font-medium text-[var(--text-muted)]">
                        {goal.category}
                      </span>
                      <h3 className="truncate text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
                        {goal.name}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1">
                      <Badge tone={progress.isGoalMet ? 'emerald' : 'cyan'} className="font-mono">
                        {formatPercent(progress.percentAchieved)}
                      </Badge>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => startEditGoal(goal)}
                        aria-label={`Editar meta ${goal.name}`}
                        title="Editar meta"
                        icon={<Pencil className="h-3.5 w-3.5" />}
                      />
                      {confirmDeleteGoalId === goal.id ? (
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="danger"
                            size="xs"
                            onClick={() => {
                              deleteGoal(goal.id);
                              setConfirmDeleteGoalId(null);
                            }}
                          >
                            Confirmar
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => setConfirmDeleteGoalId(null)}
                            aria-label="Cancelar exclusão"
                            icon={<X className="h-3 w-3" />}
                          />
                        </div>
                      ) : (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => setConfirmDeleteGoalId(goal.id)}
                          aria-label={`Excluir meta ${goal.name}`}
                          title="Excluir meta"
                          className="text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                          icon={<Trash2 className="h-3.5 w-3.5" />}
                        />
                      )}
                    </div>
                  </div>

                  {editingGoalId === goal.id && (
                    <form
                      onSubmit={(e) => handleSaveGoalEdit(e, goal.id)}
                      className="mt-3 space-y-2.5 rounded-xl bg-[var(--bg-elevated)] p-3"
                    >
                      <Input
                        inputSize="sm"
                        type="text"
                        required
                        value={editGoalName}
                        onChange={(e) => setEditGoalName(e.target.value)}
                        aria-label="Nome da meta"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <Select
                          selectSize="sm"
                          value={editGoalCategory}
                          onChange={(e) => setEditGoalCategory(e.target.value as GoalCategory)}
                          aria-label="Categoria da meta"
                        >
                          {GOAL_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </Select>
                        <Input
                          inputSize="sm"
                          type="number"
                          step="0.01"
                          min="1"
                          required
                          value={editGoalTarget}
                          onChange={(e) => setEditGoalTarget(e.target.value)}
                          aria-label="Valor-alvo da meta"
                          className="font-mono"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="w-28">
                          <Select
                            selectSize="sm"
                            value={editGoalPriority}
                            onChange={(e) => setEditGoalPriority(e.target.value as GoalPriority)}
                            aria-label="Prioridade da meta"
                          >
                            <option value="ALTA">Alta</option>
                            <option value="MEDIA">Média</option>
                            <option value="BAIXA">Baixa</option>
                          </Select>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="submit"
                            variant="success"
                            size="xs"
                            aria-label="Salvar edição da meta"
                            icon={<Check className="h-3 w-3" />}
                          >
                            Salvar
                          </Button>
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() => setEditingGoalId(null)}
                          >
                            Cancelar
                          </Button>
                        </div>
                      </div>
                    </form>
                  )}

                  {/* Barra de Progresso suave */}
                  <div className="mt-4">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.min(100, progress.percentAchieved)}%`,
                          backgroundColor: goal.color || '#0891b2',
                        }}
                      />
                    </div>
                  </div>

                  {/* Métricas sem borda duplicada */}
                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-[var(--bg-elevated)] p-3 text-xs">
                    <div>
                      <span className="block text-[10px] font-medium uppercase text-[var(--text-muted)]">
                        No mês
                      </span>
                      <span
                        className={cn(
                          'mt-0.5 block font-mono font-semibold tabular-nums',
                          monthNet > 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : monthNet < 0
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-[var(--text-secondary)]',
                        )}
                      >
                        {formatSignedBRL(monthNet)}
                      </span>
                    </div>

                    <div>
                      <span className="block text-[10px] font-medium uppercase text-[var(--text-muted)]">
                        Acumulado
                      </span>
                      <span className="mt-0.5 block font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                        {formatBRL(progress.accumulated)}
                      </span>
                    </div>

                    <div>
                      <span className="block text-[10px] font-medium uppercase text-[var(--text-muted)]">
                        {progress.isGoalMet ? 'Excedente' : 'Faltante'}
                      </span>
                      <span
                        className={cn(
                          'mt-0.5 block font-mono font-semibold tabular-nums',
                          progress.isGoalMet
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-[var(--text-primary)]',
                        )}
                      >
                        {progress.isGoalMet
                          ? formatSignedBRL(progress.differenceFromTarget)
                          : formatBRL(progress.remaining)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                    <span>Meta: {formatBRL(progress.targetAmount)}</span>
                    <span>
                      Aportes: {formatBRL(progress.totalContributed)} · Resgates:{' '}
                      {formatBRL(progress.totalWithdrawn)}
                    </span>
                  </div>
                </div>

                {/* Ações de Aporte / Resgate */}
                <div className="mt-4 border-t border-[var(--border-subtle)] pt-3.5">
                  {!isFormOpen ? (
                    <div className="flex items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        className="flex-1"
                        onClick={() => openMovementForm(goal.id, 'APORTE')}
                        icon={<Plus className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />}
                      >
                        Aporte
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        disabled={progress.accumulated <= 0}
                        onClick={() => openMovementForm(goal.id, 'RESGATE')}
                        icon={<Minus className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />}
                      >
                        Resgate / Uso
                      </Button>
                    </div>
                  ) : (
                    <form
                      onSubmit={(e) => handleSubmit(e, goal, progress.accumulated)}
                      className="space-y-3 rounded-xl bg-[var(--bg-elevated)] p-3"
                    >
                      <Tabs
                        value={movementType}
                        onValueChange={(v) => {
                          setMovementType(v as GoalMovementType);
                          setErrorMsg(null);
                        }}
                        className="space-y-0"
                      >
                        <TabsList className="grid w-full grid-cols-3">
                          <TabsTrigger value="APORTE">Aporte</TabsTrigger>
                          <TabsTrigger value="RESGATE">Resgate</TabsTrigger>
                          <TabsTrigger value="PAGAMENTO">Uso</TabsTrigger>
                        </TabsList>
                      </Tabs>

                      <div className="grid grid-cols-2 gap-2">
                        <Input
                          inputSize="sm"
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
                          className="font-mono"
                        />
                        <Select
                          selectSize="sm"
                          value={paymentMethod}
                          onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                        >
                          <option value="Cofrinho">Cofrinho</option>
                          <option value="Pix">Pix</option>
                          <option value="Débito">Débito</option>
                          <option value="Crédito">Crédito</option>
                        </Select>
                      </div>

                      <Input
                        inputSize="sm"
                        type="text"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Descrição (opcional)"
                      />

                      {errorMsg && (
                        <p role="alert" className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                          {errorMsg}
                        </p>
                      )}

                      <div className="flex justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() => setActiveGoalId(null)}
                        >
                          Cancelar
                        </Button>
                        <Button type="submit" variant="primary" size="xs">
                          Confirmar
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
