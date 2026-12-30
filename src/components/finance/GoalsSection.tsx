'use client';

import {
  Check,
  ChevronDown,
  ChevronUp,
  Pencil,
  Percent,
  PiggyBank,
  Plus,
  Target,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { useLifeOs } from '@/context/LifeOsContext';
import { calculateGoalProgress } from '@/lib/calculations';
import {
  DEFAULT_CDI_ANNUAL_RATE,
  DEFAULT_GOAL_CDB_CONFIG,
  IR_RATE_OPTIONS,
  calculateCdbMonthlyYield,
  type GoalCdbConfig,
  type IrRatePercent,
} from '@/lib/cdbYield';
import { cn } from '@/lib/cn';
import { formatBRL, formatDateBR, formatPercent } from '@/lib/format';
import { t } from '@/lib/i18n';
import {
  buildPaymentMethodOptions,
  resolvePaymentMethodSelection,
} from '@/lib/paymentMethods';
import type {
  FinancialGoal,
  GoalCategory,
  GoalMovementType,
  GoalPriority,
  MonthKey,
  PaymentMethod,
} from '@/types/finance';

export interface NewGoalMovementPayload {
  goalId: string;
  monthKey: MonthKey;
  type: GoalMovementType;
  amount: number;
  description: string;
  paymentMethod: PaymentMethod;
  /** Quando true e type === 'APORTE', também cria saída 'Reserva / Metas' no mês selecionado. */
  alsoCreateExpense?: boolean;
}

interface GoalsSectionProps {
  monthKey: MonthKey;
  goals: FinancialGoal[];
  onAddGoalMovement: (payload: NewGoalMovementPayload) => void;
}

const STANDARD_GOAL_CATEGORIES: readonly string[] = [
  'Segurança',
  'Educação',
  'Patrimônio',
  'Viagem',
  'Mobilidade',
  'Lazer',
  'Missão / Propósito',
];

const OTHER_CATEGORY_SENTINEL = '__OTHER__';

const GOAL_COLORS = ['#0891b2', '#10b981', '#0ea5e9', '#6366f1', '#d97706', '#e11d48'];

function isStandardCategory(cat: string): boolean {
  return STANDARD_GOAL_CATEGORIES.includes(cat);
}

export function GoalsSection({ monthKey, goals, onAddGoalMovement }: GoalsSectionProps) {
  const {
    addGoal,
    updateGoal,
    deleteGoal,
    performancePrefs,
    updatePerformancePrefs,
    accountProfile,
  } = useLifeOs();
  const lang = accountProfile.language;

  const [activeGoalId, setActiveGoalId] = useState<string | null>(null);
  const [movementType, setMovementType] = useState<GoalMovementType>('APORTE');
  const [amountInput, setAmountInput] = useState('');
  const [description, setDescription] = useState('');
  const [paymentMethodValue, setPaymentMethodValue] = useState<string>('std:Cofrinho');
  const [alsoCreateExpense, setAlsoCreateExpense] = useState(true);

  // Criar nova meta
  const [isCreatingGoal, setIsCreatingGoal] = useState(false);
  const [newGoalName, setNewGoalName] = useState('');
  const [newGoalCategory, setNewGoalCategory] = useState<string>('Patrimônio');
  const [newGoalCustomCategory, setNewGoalCustomCategory] = useState('');
  const [newGoalTarget, setNewGoalTarget] = useState('');
  const [newGoalInitial, setNewGoalInitial] = useState('0');
  const [newGoalPriority, setNewGoalPriority] = useState<GoalPriority>('MEDIA');
  const [newGoalColor, setNewGoalColor] = useState(GOAL_COLORS[0]);
  const [newGoalCdbEnabled, setNewGoalCdbEnabled] = useState(false);
  const [newGoalCdiPercent, setNewGoalCdiPercent] = useState('100');
  const [newGoalCdiAnnual, setNewGoalCdiAnnual] = useState(String(DEFAULT_CDI_ANNUAL_RATE));
  const [newGoalIrRate, setNewGoalIrRate] = useState<IrRatePercent>(22.5);

  // Editar meta
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editTarget, setEditTarget] = useState('');
  const [editCategory, setEditCategory] = useState<string>('Patrimônio');
  const [editCustomCategory, setEditCustomCategory] = useState('');
  const [editPriority, setEditPriority] = useState<GoalPriority>('MEDIA');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Painel CDB / Caixinha aberto por meta
  const [openCdbGoalId, setOpenCdbGoalId] = useState<string | null>(null);

  const yieldConfigs = performancePrefs.goalYieldConfigs ?? {};

  const getGoalCdbConfig = (goalId: string): GoalCdbConfig => ({
    ...DEFAULT_GOAL_CDB_CONFIG,
    ...(yieldConfigs[goalId] ?? {}),
  });

  const saveGoalCdbConfig = (goalId: string, patch: Partial<GoalCdbConfig>) => {
    const current = getGoalCdbConfig(goalId);
    const nextCfg: GoalCdbConfig = {
      ...current,
      ...patch,
    };
    updatePerformancePrefs({
      goalYieldConfigs: {
        ...yieldConfigs,
        [goalId]: nextCfg,
      },
    });
  };

  const handleCreateGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const target = Number(newGoalTarget.replace(',', '.'));
    const initial = Number(newGoalInitial.replace(',', '.')) || 0;
    if (!newGoalName.trim() || !Number.isFinite(target) || target <= 0) return;

    const resolvedCategory: GoalCategory =
      newGoalCategory === OTHER_CATEGORY_SENTINEL
        ? newGoalCustomCategory.trim() || 'Outros'
        : newGoalCategory;

    const createdId = addGoal({
      name: newGoalName.trim(),
      category: resolvedCategory,
      targetAmount: target,
      initialBalance: Math.max(0, initial),
      priority: newGoalPriority,
      color: newGoalColor,
    });

    if (newGoalCdbEnabled && createdId) {
      saveGoalCdbConfig(createdId, {
        enabled: true,
        cdiPercent: Math.max(0, Number(newGoalCdiPercent.replace(',', '.')) || 100),
        cdiAnnualRate: Math.max(
          0,
          Number(newGoalCdiAnnual.replace(',', '.')) || DEFAULT_CDI_ANNUAL_RATE,
        ),
        irRatePercent: newGoalIrRate,
      });
    }

    setNewGoalName('');
    setNewGoalCategory('Patrimônio');
    setNewGoalCustomCategory('');
    setNewGoalTarget('');
    setNewGoalInitial('0');
    setNewGoalCdbEnabled(false);
    setNewGoalCdiPercent('100');
    setNewGoalCdiAnnual(String(DEFAULT_CDI_ANNUAL_RATE));
    setNewGoalIrRate(22.5);
    setIsCreatingGoal(false);
  };

  const startEditGoal = (goal: FinancialGoal) => {
    setEditingGoalId(goal.id);
    setEditName(goal.name);
    setEditTarget(String(goal.targetAmount));
    if (isStandardCategory(goal.category)) {
      setEditCategory(goal.category);
      setEditCustomCategory('');
    } else {
      setEditCategory(OTHER_CATEGORY_SENTINEL);
      setEditCustomCategory(goal.category);
    }
    setEditPriority(goal.priority);
  };

  const handleSaveEditGoal = (e: React.FormEvent, goalId: string) => {
    e.preventDefault();
    const target = Number(editTarget.replace(',', '.'));
    if (!editName.trim() || !Number.isFinite(target) || target <= 0) return;

    const resolvedCategory: GoalCategory =
      editCategory === OTHER_CATEGORY_SENTINEL
        ? editCustomCategory.trim() || 'Outros'
        : editCategory;

    updateGoal(goalId, {
      name: editName.trim(),
      targetAmount: target,
      category: resolvedCategory,
      priority: editPriority,
    });
    setEditingGoalId(null);
  };

  const handleSubmit = (e: React.FormEvent, goalId: string) => {
    e.preventDefault();
    const amount = Number(amountInput.replace(',', '.'));
    if (!Number.isFinite(amount) || amount <= 0) return;

    const customMethods = performancePrefs.customPaymentMethods ?? [];
    const resolvedPm = resolvePaymentMethodSelection(paymentMethodValue, customMethods);

    onAddGoalMovement({
      goalId,
      monthKey,
      type: movementType,
      amount,
      description:
        description.trim() ||
        (movementType === 'APORTE'
          ? 'Aporte manual'
          : movementType === 'RESGATE'
            ? 'Resgate parcial'
            : 'Pagamento da meta'),
      paymentMethod: resolvedPm.paymentMethod,
      alsoCreateExpense: movementType === 'APORTE' ? alsoCreateExpense : false,
    });

    setAmountInput('');
    setDescription('');
    setActiveGoalId(null);
  };

  return (
    <Card>
      <CardHeader
        icon={<PiggyBank />}
        title={t(lang, 'goals.title')}
        description={t(lang, 'goals.description')}
        actions={
          <Button
            variant={isCreatingGoal ? 'outline' : 'primary'}
            size="sm"
            className="w-full sm:w-auto"
            onClick={() => setIsCreatingGoal((prev) => !prev)}
            icon={
              isCreatingGoal ? (
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )
            }
          >
            {isCreatingGoal ? t(lang, 'common.close') : t(lang, 'goals.newGoal')}
          </Button>
        }
      />

      <CardContent className="space-y-5">
        {isCreatingGoal && (
          <form
            onSubmit={handleCreateGoal}
            className="space-y-4 rounded-2xl bg-[var(--bg-elevated)] p-4 sm:p-5"
          >
            <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
              Criar nova reserva ou meta financeira
            </h3>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label
                  htmlFor="goal-new-name"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Nome da meta
                </label>
                <Input
                  id="goal-new-name"
                  inputSize="sm"
                  type="text"
                  required
                  value={newGoalName}
                  onChange={(e) => setNewGoalName(e.target.value)}
                  placeholder="Ex.: Reserva de Emergência, Viagem…"
                />
              </div>

              <div>
                <label
                  htmlFor="goal-new-cat"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Tipo / Categoria
                </label>
                <Select
                  id="goal-new-cat"
                  selectSize="sm"
                  value={newGoalCategory}
                  onChange={(e) => setNewGoalCategory(e.target.value)}
                >
                  {STANDARD_GOAL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value={OTHER_CATEGORY_SENTINEL}>Outro…</option>
                </Select>
                {newGoalCategory === OTHER_CATEGORY_SENTINEL && (
                  <Input
                    inputSize="sm"
                    type="text"
                    required
                    maxLength={60}
                    value={newGoalCustomCategory}
                    onChange={(e) => setNewGoalCustomCategory(e.target.value)}
                    placeholder="Digite o tipo personalizado…"
                    aria-label="Tipo personalizado da meta"
                    className="mt-2"
                  />
                )}
              </div>

              <div>
                <label
                  htmlFor="goal-new-target"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Valor alvo (R$)
                </label>
                <Input
                  id="goal-new-target"
                  inputSize="sm"
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={newGoalTarget}
                  onChange={(e) => setNewGoalTarget(e.target.value)}
                  placeholder="Ex.: 10000"
                  className="font-mono"
                />
              </div>

              <div>
                <label
                  htmlFor="goal-new-initial"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Saldo inicial (R$)
                </label>
                <Input
                  id="goal-new-initial"
                  inputSize="sm"
                  type="number"
                  step="0.01"
                  min="0"
                  value={newGoalInitial}
                  onChange={(e) => setNewGoalInitial(e.target.value)}
                  className="font-mono"
                />
              </div>

              <div>
                <label
                  htmlFor="goal-new-prio"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Prioridade
                </label>
                <Select
                  id="goal-new-prio"
                  selectSize="sm"
                  value={newGoalPriority}
                  onChange={(e) => setNewGoalPriority(e.target.value as GoalPriority)}
                >
                  <option value="ALTA">Alta</option>
                  <option value="MEDIA">Média</option>
                  <option value="BAIXA">Baixa</option>
                </Select>
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  Cor do indicador
                </span>
                <div className="flex h-9 items-center gap-2">
                  {GOAL_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setNewGoalColor(color)}
                      aria-label={`Cor ${color}`}
                      className={cn(
                        'h-6 w-6 cursor-pointer rounded-full border-2 transition-transform',
                        newGoalColor === color
                          ? 'scale-110 border-[var(--text-primary)]'
                          : 'border-transparent opacity-70 hover:opacity-100',
                      )}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Bloco opcional: Rendimento / CDB (Caixinha) */}
            <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                    <TrendingUp className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    Rendimento / CDB (Caixinha)
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Estima rendimento líquido mensal composto com desconto regressivo de IR.
                  </p>
                </div>
                <Switch
                  checked={newGoalCdbEnabled}
                  onCheckedChange={setNewGoalCdbEnabled}
                  label="Ativar rendimento CDB nesta meta"
                />
              </div>

              {newGoalCdbEnabled && (
                <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="new-goal-cdi-pct"
                      className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]"
                    >
                      % do CDI
                    </label>
                    <Input
                      id="new-goal-cdi-pct"
                      inputSize="sm"
                      type="number"
                      step="0.5"
                      min="1"
                      max="500"
                      value={newGoalCdiPercent}
                      onChange={(e) => setNewGoalCdiPercent(e.target.value)}
                      placeholder="100"
                      className="font-mono"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="new-goal-cdi-annual"
                      className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]"
                    >
                      CDI anual de referência (%)
                    </label>
                    <Input
                      id="new-goal-cdi-annual"
                      inputSize="sm"
                      type="number"
                      step="0.05"
                      min="0"
                      max="100"
                      value={newGoalCdiAnnual}
                      onChange={(e) => setNewGoalCdiAnnual(e.target.value)}
                      placeholder="10.65"
                      className="font-mono"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="new-goal-ir-rate"
                      className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]"
                    >
                      Prazo / Alíquota IR
                    </label>
                    <Select
                      id="new-goal-ir-rate"
                      selectSize="sm"
                      value={String(newGoalIrRate)}
                      onChange={(e) => setNewGoalIrRate(Number(e.target.value) as IrRatePercent)}
                    >
                      {IR_RATE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setIsCreatingGoal(false)}>
                Cancelar
              </Button>
              <Button type="submit" variant="success" size="sm">
                Criar meta
              </Button>
            </div>
          </form>
        )}

        {goals.length === 0 ? (
          <EmptyState
            icon={<Target />}
            title="Nenhuma reserva ou meta cadastrada"
            description="Crie metas de emergência, viagem, educação ou investimentos e acompanhe aportes e rendimento em CDB."
            action={
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsCreatingGoal(true)}
                icon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Criar primeira meta
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {goals.map((goal) => {
              const goalProg = calculateGoalProgress(goal);
              const balance = goalProg.accumulated;
              const progress = goalProg.percentAchieved;
              const remaining = goalProg.remaining;
              const isOpen = activeGoalId === goal.id;
              const isEditing = editingGoalId === goal.id;
              const cdbConfig = getGoalCdbConfig(goal.id);
              const isCdbOpen = openCdbGoalId === goal.id;

              const cdbResult = cdbConfig.enabled
                ? calculateCdbMonthlyYield({
                    principal: balance,
                    cdiPercent: cdbConfig.cdiPercent,
                    cdiAnnualRate: cdbConfig.cdiAnnualRate,
                    irRatePercent: cdbConfig.irRatePercent,
                    targetAmount: goal.targetAmount,
                  })
                : null;

              const recentMovements = [...goal.movements]
                .sort((a, b) => b.date.localeCompare(a.date))
                .slice(0, 3);

              return (
                <div
                  key={goal.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 transition-colors hover:border-[var(--border-strong)]"
                >
                  <div className="space-y-3.5">
                    {isEditing ? (
                      <form
                        onSubmit={(e) => handleSaveEditGoal(e, goal.id)}
                        className="space-y-2.5 rounded-xl bg-[var(--bg-elevated)] p-3.5"
                      >
                        <Input
                          inputSize="sm"
                          type="text"
                          required
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder="Nome da meta"
                          aria-label="Nome da meta"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <Input
                            inputSize="sm"
                            type="number"
                            step="0.01"
                            min="1"
                            required
                            value={editTarget}
                            onChange={(e) => setEditTarget(e.target.value)}
                            placeholder="Alvo (R$)"
                            aria-label="Valor alvo"
                            className="font-mono"
                          />
                          <Select
                            selectSize="sm"
                            value={editCategory}
                            onChange={(e) => setEditCategory(e.target.value)}
                            aria-label="Categoria da meta"
                          >
                            {STANDARD_GOAL_CATEGORIES.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                            <option value={OTHER_CATEGORY_SENTINEL}>Outro…</option>
                          </Select>
                        </div>
                        {editCategory === OTHER_CATEGORY_SENTINEL && (
                          <Input
                            inputSize="sm"
                            type="text"
                            required
                            maxLength={60}
                            value={editCustomCategory}
                            onChange={(e) => setEditCustomCategory(e.target.value)}
                            placeholder="Digite o tipo personalizado…"
                            aria-label="Tipo personalizado da meta"
                          />
                        )}
                        <div className="flex items-center justify-between gap-2">
                          <div className="w-36">
                            <Select
                              selectSize="sm"
                              value={editPriority}
                              onChange={(e) => setEditPriority(e.target.value as GoalPriority)}
                              aria-label="Prioridade da meta"
                            >
                              <option value="ALTA">Prioridade Alta</option>
                              <option value="MEDIA">Prioridade Média</option>
                              <option value="BAIXA">Prioridade Baixa</option>
                            </Select>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="submit"
                              variant="success"
                              size="xs"
                              icon={<Check className="h-3 w-3" />}
                            >
                              Salvar
                            </Button>
                            <Button
                              variant="ghost"
                              size="xs"
                              onClick={() => setEditingGoalId(null)}
                            >
                              Cancelar
                            </Button>
                          </div>
                        </div>
                      </form>
                    ) : (
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: goal.color }}
                            />
                            <h3 className="truncate text-[15px] font-semibold text-[var(--text-primary)]">
                              {goal.name}
                            </h3>
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <Badge tone="neutral">{goal.category}</Badge>
                            <Badge
                              tone={
                                goal.priority === 'ALTA'
                                  ? 'rose'
                                  : goal.priority === 'MEDIA'
                                    ? 'amber'
                                    : 'neutral'
                              }
                            >
                              Prioridade {goal.priority.toLowerCase()}
                            </Badge>
                            {cdbConfig.enabled && (
                              <Badge tone="emerald">
                                <Percent className="h-2.5 w-2.5" aria-hidden="true" />
                                {cdbConfig.cdiPercent}% CDI
                              </Badge>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <span className="mr-1 font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                            {formatPercent(progress)}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => startEditGoal(goal)}
                            aria-label={`Editar meta ${goal.name}`}
                            title="Editar meta"
                            icon={<Pencil className="h-3.5 w-3.5" />}
                          />
                          {confirmDeleteId === goal.id ? (
                            <Button
                              variant="danger"
                              size="xs"
                              onClick={() => {
                                deleteGoal(goal.id);
                                setConfirmDeleteId(null);
                              }}
                            >
                              Confirmar
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => setConfirmDeleteId(goal.id)}
                              aria-label={`Excluir meta ${goal.name}`}
                              title="Excluir meta"
                              className="text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                              icon={<Trash2 className="h-3.5 w-3.5" />}
                            />
                          )}
                        </div>
                      </div>
                    )}

                    {/* Barra de progresso suave */}
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.min(100, progress)}%`,
                          backgroundColor: goal.color,
                        }}
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-3 text-xs">
                      <div>
                        <span className="block text-[11px] text-[var(--text-muted)]">
                          Acumulado
                        </span>
                        <span className="mt-0.5 block font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                          {formatBRL(balance)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[11px] text-[var(--text-muted)]">Meta</span>
                        <span className="mt-0.5 block font-mono font-medium text-[var(--text-secondary)] tabular-nums">
                          {formatBRL(goal.targetAmount)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="block text-[11px] text-[var(--text-muted)]">
                          {remaining === 0 ? 'Status' : 'Faltante'}
                        </span>
                        <span
                          className={cn(
                            'mt-0.5 block font-mono font-medium tabular-nums',
                            remaining === 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-[var(--text-secondary)]',
                          )}
                        >
                          {remaining === 0 ? 'Alcançada' : formatBRL(remaining)}
                        </span>
                      </div>
                    </div>

                    {/* Resumo de Rendimento CDB / Caixinha quando ativo */}
                    {cdbResult && (
                      <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/6 p-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-300">
                            <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            Rendimento líquido est./mês
                          </span>
                          <span className="font-mono font-semibold text-emerald-700 tabular-nums dark:text-emerald-300">
                            +{formatBRL(cdbResult.netMonthlyYield)}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-[var(--text-secondary)]">
                          <span>
                            {cdbConfig.cdiPercent}% CDI ({cdbConfig.cdiAnnualRate.toFixed(2).replace('.', ',')}% a.a.) · IR{' '}
                            {String(cdbConfig.irRatePercent).replace('.', ',')}%
                          </span>
                          <span className="font-mono tabular-nums">
                            {remaining === 0
                              ? 'Meta já atingida'
                              : cdbResult.projectedMonthsToTarget !== null &&
                                  cdbResult.projectedMonthsToTarget > 0
                                ? `Falta ~${formatBRL(cdbResult.remainingAfterNextMonthYield)} próx. mês · ~${cdbResult.projectedMonthsToTarget} ${cdbResult.projectedMonthsToTarget === 1 ? 'mês' : 'meses'} só rendendo`
                                : `Falta ~${formatBRL(cdbResult.remainingAfterNextMonthYield)} após próx. mês`}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Configurador inline de Rendimento / CDB (Caixinha) */}
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45">
                      <button
                        type="button"
                        onClick={() => setOpenCdbGoalId(isCdbOpen ? null : goal.id)}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <TrendingUp className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                          Rendimento / CDB (Caixinha)
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                          {cdbConfig.enabled ? 'Ativo' : 'Opcional'}
                          {isCdbOpen ? (
                            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </span>
                      </button>

                      {isCdbOpen && (
                        <div className="space-y-3 border-t border-[var(--border-subtle)] px-3 py-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-[var(--text-primary)]">
                              Rendimento ativo?
                            </span>
                            <Switch
                              checked={cdbConfig.enabled}
                              onCheckedChange={(checked) =>
                                saveGoalCdbConfig(goal.id, { enabled: checked })
                              }
                              label={`Ativar rendimento CDB em ${goal.name}`}
                            />
                          </div>

                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                            <div>
                              <label
                                htmlFor={`cdb-pct-${goal.id}`}
                                className="mb-1 block text-[11px] text-[var(--text-muted)]"
                              >
                                % do CDI
                              </label>
                              <Input
                                id={`cdb-pct-${goal.id}`}
                                inputSize="sm"
                                type="number"
                                step="0.5"
                                min="0"
                                max="500"
                                value={cdbConfig.cdiPercent}
                                onChange={(e) =>
                                  saveGoalCdbConfig(goal.id, {
                                    cdiPercent: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="font-mono"
                              />
                            </div>
                            <div>
                              <label
                                htmlFor={`cdb-annual-${goal.id}`}
                                className="mb-1 block text-[11px] text-[var(--text-muted)]"
                              >
                                CDI anual (%)
                              </label>
                              <Input
                                id={`cdb-annual-${goal.id}`}
                                inputSize="sm"
                                type="number"
                                step="0.05"
                                min="0"
                                max="100"
                                value={cdbConfig.cdiAnnualRate}
                                onChange={(e) =>
                                  saveGoalCdbConfig(goal.id, {
                                    cdiAnnualRate: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="font-mono"
                              />
                            </div>
                            <div>
                              <label
                                htmlFor={`cdb-ir-${goal.id}`}
                                className="mb-1 block text-[11px] text-[var(--text-muted)]"
                              >
                                Alíquota IR
                              </label>
                              <Select
                                id={`cdb-ir-${goal.id}`}
                                selectSize="sm"
                                value={String(cdbConfig.irRatePercent)}
                                onChange={(e) =>
                                  saveGoalCdbConfig(goal.id, {
                                    irRatePercent: Number(e.target.value) as IrRatePercent,
                                  })
                                }
                              >
                                {IR_RATE_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </Select>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Últimas movimentações */}
                    {recentMovements.length > 0 && (
                      <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
                        <span className="text-[11px] font-medium text-[var(--text-muted)]">
                          Últimas movimentações
                        </span>
                        {recentMovements.map((mov) => (
                          <div
                            key={mov.id}
                            className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]"
                          >
                            <span className="truncate">
                              {formatDateBR(mov.date)} · {mov.description}
                            </span>
                            <span
                              className={cn(
                                'shrink-0 font-mono font-semibold tabular-nums',
                                mov.type === 'APORTE'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400',
                              )}
                            >
                              {mov.type === 'APORTE' ? '+' : '−'} {formatBRL(mov.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Ação / Formulário inline */}
                  <div className="border-t border-[var(--border-subtle)] pt-3.5">
                    {!isOpen ? (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="secondary"
                          size="xs"
                          onClick={() => {
                            setActiveGoalId(goal.id);
                            setMovementType('APORTE');
                          }}
                          className="text-emerald-700 dark:text-emerald-300"
                        >
                          + Aportar
                        </Button>
                        <Button
                          variant="secondary"
                          size="xs"
                          onClick={() => {
                            setActiveGoalId(goal.id);
                            setMovementType('RESGATE');
                          }}
                          className="text-amber-700 dark:text-amber-300"
                        >
                          Resgatar
                        </Button>
                        <Button
                          variant="secondary"
                          size="xs"
                          onClick={() => {
                            setActiveGoalId(goal.id);
                            setMovementType('PAGAMENTO');
                          }}
                          className="text-rose-700 dark:text-rose-300"
                        >
                          Pagamento
                        </Button>
                      </div>
                    ) : (
                      <form
                        onSubmit={(e) => handleSubmit(e, goal.id)}
                        className="space-y-3 rounded-xl bg-[var(--bg-elevated)] p-3.5"
                      >
                        <div className="flex items-center justify-between">
                          <Badge tone="cyan">{movementType}</Badge>
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={() => setActiveGoalId(null)}
                          >
                            Fechar
                          </Button>
                        </div>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <Input
                            inputSize="sm"
                            type="number"
                            step="0.01"
                            min="0.01"
                            required
                            value={amountInput}
                            onChange={(e) => setAmountInput(e.target.value)}
                            placeholder="Valor (R$)"
                            aria-label="Valor da movimentação"
                            className="font-mono"
                          />
                          {(() => {
                            const customMethods = performancePrefs.customPaymentMethods ?? [];
                            const allOpts = buildPaymentMethodOptions(customMethods);
                            return (
                              <Select
                                selectSize="sm"
                                value={paymentMethodValue}
                                onChange={(e) => setPaymentMethodValue(e.target.value)}
                                aria-label="Forma de pagamento"
                              >
                                {allOpts.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </Select>
                            );
                          })()}
                        </div>

                        <Input
                          inputSize="sm"
                          type="text"
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          placeholder="Descrição (ex: Aporte mensal, Pagamento etapa…)"
                          aria-label="Descrição da movimentação"
                        />

                        {movementType === 'APORTE' && (
                          <div className="flex items-center gap-2.5">
                            <Switch
                              id={`goal-sync-${goal.id}`}
                              checked={alsoCreateExpense}
                              onCheckedChange={setAlsoCreateExpense}
                              label="Registrar saída vinculada no mês"
                            />
                            <label
                              htmlFor={`goal-sync-${goal.id}`}
                              className="cursor-pointer text-[11px] text-[var(--text-secondary)]"
                            >
                              Registrar também como saída no mês selecionado
                            </label>
                          </div>
                        )}

                        <div className="flex justify-end">
                          <Button type="submit" variant="primary" size="xs">
                            Confirmar {movementType.toLowerCase()}
                          </Button>
                        </div>
                      </form>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
