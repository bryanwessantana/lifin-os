'use client';

import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  Clock,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useLifeOs } from '@/context/LifeOsContext';
import { getCurrentMonthKey, getTodayInTimezone } from '@/lib/dateUtils';
import { calculateDueAlerts, formatDueBadgeText } from '@/lib/dueAlerts';
import { formatBRL, formatDateBR } from '@/lib/format';
import type {
  ExpenseCategory,
  ExpenseItem,
  IncomeCategory,
  IncomeItem,
  MonthKey,
  PaymentMethod,
  TransactionStatus,
} from '@/types/finance';

const PAYMENT_METHODS: PaymentMethod[] = [
  'Pix',
  'Débito',
  'Crédito',
  'Boleto',
  'VR',
  'VT',
  'Cofrinho',
];

const INCOME_CATEGORIES: IncomeCategory[] = [
  'Salário',
  'Benefício',
  '13º Salário',
  'Freelance',
  'Reembolso',
  'Rendimentos',
  'Outros',
];

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Dízimo e Ofertas',
  'Educação',
  'Assinaturas',
  'Saúde e Academia',
  'Alimentação',
  'Suplementos',
  'Transporte',
  'Moradia',
  'Cartão de Crédito',
  'Lazer',
  'Reserva / Metas',
  'Imprevistos',
  'Outros',
];

type TypeFilter = 'TODOS' | 'ENTRADAS' | 'SAIDAS' | 'FIXAS';
type StatusFilter = 'TODOS' | TransactionStatus;
type PlannedFilter = 'TODOS' | 'PLANEJADO' | 'NAO_PLANEJADO';

export interface NewTransactionPayload {
  kind: 'INCOME' | 'EXPENSE';
  description: string;
  category: IncomeCategory | ExpenseCategory;
  amount: number;
  paymentMethod: PaymentMethod;
  date: string;
  status: TransactionStatus;
  isPlanned: boolean;
  isFixed: boolean;
  goalId?: string;
}

interface TransactionsSectionProps {
  monthKey: MonthKey;
  incomes: IncomeItem[];
  expenses: ExpenseItem[];
  onAddTransaction: (payload: NewTransactionPayload) => void;
  onToggleStatus: (kind: 'INCOME' | 'EXPENSE', id: string) => void;
  onUpdateTransaction: (
    kind: 'INCOME' | 'EXPENSE',
    id: string,
    updates: {
      amount: number;
      date: string;
      isPlanned: boolean;
      description?: string;
      category?: IncomeCategory | ExpenseCategory;
      isFixed?: boolean;
      goalId?: string;
    },
  ) => void;
  onDeleteTransaction: (kind: 'INCOME' | 'EXPENSE', id: string) => void;
}

interface UnifiedRow {
  id: string;
  kind: 'INCOME' | 'EXPENSE';
  description: string;
  category: string;
  amount: number;
  paymentMethod: PaymentMethod;
  date: string;
  status: TransactionStatus;
  isPlanned: boolean;
  isFixed: boolean;
  goalId?: string;
  notes?: string;
}

export function TransactionsSection({
  monthKey,
  incomes,
  expenses,
  onAddTransaction,
  onToggleStatus,
  onUpdateTransaction,
  onDeleteTransaction,
}: TransactionsSectionProps) {
  const { density, accountProfile, financeData, isHydrated } = useLifeOs();
  const rowPad = density === 'compact' ? 'py-1.5' : 'py-2.5';
  const defaultDateForMonth = () =>
    monthKey === getCurrentMonthKey(accountProfile.timezone)
      ? getTodayInTimezone(accountProfile.timezone)
      : `${monthKey}-01`;

  const [typeFilter, setTypeFilter] = useState<TypeFilter>('TODOS');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('TODOS');
  const [plannedFilter, setPlannedFilter] = useState<PlannedFilter>('TODOS');
  const [search, setSearch] = useState('');

  // Form de novo lançamento
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [kind, setKind] = useState<'INCOME' | 'EXPENSE'>('EXPENSE');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<IncomeCategory | ExpenseCategory>('Alimentação');
  const [amountInput, setAmountInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Pix');
  const [date, setDate] = useState(() => defaultDateForMonth());
  const [status, setStatus] = useState<TransactionStatus>('PAGO');
  const [isPlanned, setIsPlanned] = useState(true);
  const [isFixed, setIsFixed] = useState(false);

  // Edição inline
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editPlanned, setEditPlanned] = useState(true);
  const [editDescription, setEditDescription] = useState('');
  const [editCategory, setEditCategory] = useState<string>('');
  const [editIsFixed, setEditIsFixed] = useState(false);
  const [goalId, setGoalId] = useState<string>('');
  const [editGoalId, setEditGoalId] = useState<string>('');
  const [showAllRows, setShowAllRows] = useState(false);

  const handleKindChange = (nextKind: 'INCOME' | 'EXPENSE') => {
    setKind(nextKind);
    setCategory(nextKind === 'INCOME' ? 'Salário' : 'Alimentação');
    if (nextKind === 'INCOME') {
      setIsFixed(false);
      setGoalId('');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = Number(amountInput.replace(',', '.'));
    if (!description.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return;
    }

    onAddTransaction({
      kind,
      description: description.trim(),
      category,
      amount: parsedAmount,
      paymentMethod,
      date: date || `${monthKey}-15`,
      status,
      isPlanned,
      isFixed: kind === 'EXPENSE' ? isFixed : false,
      goalId:
        kind === 'EXPENSE' && category === 'Reserva / Metas'
          ? goalId || financeData.goals[0]?.id || ''
          : undefined,
    });

    setDescription('');
    setAmountInput('');
    setGoalId('');
    setIsFormOpen(false);
  };

  const startEdit = (row: UnifiedRow) => {
    setEditingKey(`${row.kind}:${row.id}`);
    setEditDescription(row.description);
    setEditCategory(row.category);
    setEditIsFixed(row.isFixed);
    setEditAmount(String(row.amount));
    setEditDate(row.date);
    setEditPlanned(row.isPlanned);
    setEditGoalId(row.goalId ?? '');
  };

  const saveEdit = (row: UnifiedRow) => {
    const parsed = Number(editAmount.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 0) return;

    onUpdateTransaction(row.kind, row.id, {
      amount: parsed,
      date: editDate || row.date,
      isPlanned: editPlanned,
      description: editDescription.trim() || row.description,
      category: editCategory as IncomeCategory | ExpenseCategory,
      ...(row.kind === 'EXPENSE' ? { isFixed: editIsFixed } : {}),
      ...(row.kind === 'EXPENSE' &&
      (editCategory === 'Reserva / Metas' || row.goalId)
        ? { goalId: editGoalId }
        : {}),
    });
    setEditingKey(null);
  };

  const todayIso = isHydrated
    ? getTodayInTimezone(accountProfile.timezone)
    : `${monthKey}-01`;
  const dueAlerts = isHydrated
    ? calculateDueAlerts(expenses, todayIso, 3)
    : { overdue: [], dueSoon: [], overdueTotal: 0, dueSoonTotal: 0, statusByExpenseId: {}, todayIso, upcomingDays: 3 };

  const unifiedRows: UnifiedRow[] = [
    ...incomes.map((inc) => ({
      id: inc.id,
      kind: 'INCOME' as const,
      description: inc.description,
      category: inc.category,
      amount: inc.amount,
      paymentMethod: inc.paymentMethod,
      date: inc.date,
      status: inc.status,
      isPlanned: inc.isPlanned,
      isFixed: false,
      notes: inc.notes,
    })),
    ...expenses.map((exp) => ({
      id: exp.id,
      kind: 'EXPENSE' as const,
      description: exp.description,
      category: exp.category,
      amount: exp.amount,
      paymentMethod: exp.paymentMethod,
      date: exp.dueDate,
      status: exp.status,
      isPlanned: exp.isPlanned,
      isFixed: exp.isFixed,
      goalId: exp.goalId,
      notes: exp.notes,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  const filteredRows = unifiedRows.filter((row) => {
    if (typeFilter === 'ENTRADAS' && row.kind !== 'INCOME') return false;
    if (typeFilter === 'SAIDAS' && row.kind !== 'EXPENSE') return false;
    if (typeFilter === 'FIXAS' && (!row.isFixed || row.kind !== 'EXPENSE')) return false;

    if (statusFilter !== 'TODOS' && row.status !== statusFilter) return false;
    if (plannedFilter === 'PLANEJADO' && !row.isPlanned) return false;
    if (plannedFilter === 'NAO_PLANEJADO' && row.isPlanned) return false;

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const match =
        row.description.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q) ||
        row.paymentMethod.toLowerCase().includes(q);
      if (!match) return false;
    }

    return true;
  });

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-lg shadow-black/20">
      {/* Cabeçalho e Botão Novo Lançamento */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
            <ArrowLeftRight className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
            Lançamentos, Contas Fixas e Gastos
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Marque pagamentos como Pago/Pendente, edite valores/datas ou adicione novos itens.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setDate(defaultDateForMonth());
            setIsFormOpen((prev) => !prev);
          }}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 shadow-sm shadow-cyan-500/25 transition-colors hover:bg-cyan-400"
        >
          {isFormOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
          {isFormOpen ? 'Fechar formulário' : 'Novo lançamento'}
        </button>
      </div>

      {/* Formulário de Novo Lançamento */}
      {isFormOpen && (
        <form
          onSubmit={handleSubmit}
          className="mt-4 rounded-xl border border-cyan-500/30 bg-[var(--bg-elevated)] p-4 space-y-4"
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleKindChange('EXPENSE')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                kind === 'EXPENSE'
                  ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300 ring-1 ring-rose-500/40'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Saída / Gasto
            </button>
            <button
              type="button"
              onClick={() => handleKindChange('INCOME')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                kind === 'INCOME'
                  ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/40'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Entrada / Receita
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Nome / Descrição
              </label>
              <input
                type="text"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ex: Supermercado, Freela, Consulta..."
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Categoria
              </label>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as IncomeCategory | ExpenseCategory)
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
              >
                {(kind === 'INCOME' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map(
                  (cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ),
                )}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Valor (R$)
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0,00"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Forma de Pagamento
              </label>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as PaymentMethod)
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Data (Vencimento / Pagamento)
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
              />
              {date && date.slice(0, 7) !== monthKey && (
                <p className="mt-1 text-[11px] font-medium text-amber-600 dark:text-amber-300">
                  Data de outro mês ({date.slice(5, 7)}/{date.slice(0, 4)}): será salvo no mês correspondente.
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TransactionStatus)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
              >
                <option value="PAGO">Pago</option>
                <option value="PENDENTE">Pendente</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Planejamento
              </label>
              <select
                value={isPlanned ? 'PLANEJADO' : 'NAO_PLANEJADO'}
                onChange={(e) => setIsPlanned(e.target.value === 'PLANEJADO')}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
              >
                <option value="PLANEJADO">Planejado</option>
                <option value="NAO_PLANEJADO">Não planejado</option>
              </select>
            </div>

            {kind === 'EXPENSE' && category === 'Reserva / Metas' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Meta de destino
                </label>
                <select
                  value={goalId || financeData.goals[0]?.id || ''}
                  onChange={(e) => setGoalId(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
                >
                  {financeData.goals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                  <option value="">Sem vínculo a meta</option>
                </select>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {kind === 'EXPENSE' ? (
              <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isFixed}
                  onChange={(e) => setIsFixed(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-600 bg-[var(--bg-subtle)] text-cyan-500 focus:ring-cyan-500"
                />
                Marcar como Conta Fixa
              </label>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                Salvar lançamento
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Barra de Alertas de Vencimento */}
      {(dueAlerts.overdue.length > 0 || dueAlerts.dueSoon.length > 0) && (
        <div
          role="status"
          className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs"
        >
          {dueAlerts.overdue.length > 0 && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-rose-700 dark:text-rose-300">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {dueAlerts.overdue.length}{' '}
              {dueAlerts.overdue.length === 1 ? 'conta vencida' : 'contas vencidas'} (
              {formatBRL(dueAlerts.overdueTotal)})
            </span>
          )}
          {dueAlerts.dueSoon.length > 0 && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300">
              <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
              {dueAlerts.dueSoon.length}{' '}
              {dueAlerts.dueSoon.length === 1
                ? 'conta vence em até 3 dias'
                : 'contas vencem em até 3 dias'}{' '}
              ({formatBRL(dueAlerts.dueSoonTotal)})
            </span>
          )}
        </div>
      )}

      {/* Barra de Filtros */}
      <div className="mt-4 flex flex-col gap-3 border-y border-[var(--border-subtle)] py-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'TODOS', label: 'Todos' },
              { id: 'ENTRADAS', label: 'Entradas' },
              { id: 'SAIDAS', label: 'Saídas' },
              { id: 'FIXAS', label: 'Contas Fixas' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTypeFilter(tab.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                typeFilter === tab.id
                  ? 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 ring-1 ring-cyan-500/40'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filtrar por status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
          >
            <option value="TODOS">Status: Todos</option>
            <option value="PAGO">Pago</option>
            <option value="PENDENTE">Pendente</option>
          </select>

          <select
            aria-label="Filtrar por planejamento"
            value={plannedFilter}
            onChange={(e) => setPlannedFilter(e.target.value as PlannedFilter)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
          >
            <option value="TODOS">Planejamento: Todos</option>
            <option value="PLANEJADO">Planejado</option>
            <option value="NAO_PLANEJADO">Não planejado</option>
          </select>

          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar descrição..."
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-cyan-500 focus:outline-none sm:w-48"
          />
        </div>
      </div>

      {/* Lista Mobile + Tabela Desktop */}
      <div className="mt-3">
        {filteredRows.length === 0 ? (
          <div className="py-10 text-center text-sm text-[var(--text-muted)]">
            Nenhum lançamento encontrado para os filtros selecionados.
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="space-y-2.5 md:hidden">
              {(showAllRows
                ? filteredRows
                : filteredRows.slice(0, density === 'compact' ? 18 : 12)
              ).map((row) => {
                const isPaid = row.status === 'PAGO';
                return (
                  <div
                    key={`mob-${row.kind}:${row.id}`}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {row.description}
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          {row.category} · {row.paymentMethod} · {formatDateBR(row.date)}
                        </p>
                        {row.kind === 'EXPENSE' &&
                          !isPaid &&
                          isHydrated &&
                          (() => {
                            const due = formatDueBadgeText(row.date, todayIso, 3);
                            if (due.status === 'ON_TRACK') return null;
                            return (
                              <span
                                className={`mt-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                  due.status === 'OVERDUE'
                                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                }`}
                              >
                                {due.status === 'OVERDUE' ? (
                                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                ) : (
                                  <Clock className="h-3 w-3" aria-hidden="true" />
                                )}
                                {due.label}
                              </span>
                            );
                          })()}
                      </div>
                      <span
                        className={`shrink-0 font-mono text-sm font-semibold ${
                          row.kind === 'INCOME'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {row.kind === 'INCOME' ? '+' : '−'} {formatBRL(row.amount)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onToggleStatus(row.kind, row.id)}
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            isPaid
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {isPaid ? 'Pago' : 'Pendente'}
                        </button>
                        <span className="rounded bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]">
                          {row.isPlanned ? 'Planejado' : 'Não planejado'}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onDeleteTransaction(row.kind, row.id)}
                        aria-label={`Excluir ${row.description}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                <th className="py-2.5 pr-3 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium">Descrição</th>
                <th className="px-3 py-2.5 font-medium">Categoria</th>
                <th className="px-3 py-2.5 font-medium">Pagamento</th>
                <th className="px-3 py-2.5 font-medium">Data</th>
                <th className="px-3 py-2.5 font-medium">Planejamento</th>
                <th className="px-3 py-2.5 text-right font-medium">Valor</th>
                <th className="py-2.5 pl-3 text-right font-medium">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {(showAllRows
                ? filteredRows
                : filteredRows.slice(0, density === 'compact' ? 18 : 12)
              ).map((row) => {
                const rowKey = `${row.kind}:${row.id}`;
                const isEditing = editingKey === rowKey;
                const isPaid = row.status === 'PAGO';

                return (
                  <tr
                    key={rowKey}
                    className={`group transition-colors hover:bg-slate-800/30 ${
                      density === 'compact' ? 'text-xs' : 'text-sm'
                    }`}
                  >
                    <td className={`${rowPad} pr-3`}>
                      <button
                        type="button"
                        onClick={() => onToggleStatus(row.kind, row.id)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                          isPaid
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/30 hover:bg-emerald-500/25'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/30 hover:bg-amber-500/25'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isPaid ? 'bg-emerald-400' : 'bg-amber-400'
                          }`}
                        />
                        {isPaid ? 'Pago' : 'Pendente'}
                      </button>
                    </td>

                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            row.kind === 'INCOME' ? 'bg-emerald-400' : 'bg-rose-400'
                          }`}
                          title={row.kind === 'INCOME' ? 'Entrada' : 'Saída'}
                        />
                        <div className="min-w-0 flex-1">
                          {isEditing ? (
                            <div className="space-y-1">
                              <input
                                type="text"
                                value={editDescription}
                                onChange={(e) => setEditDescription(e.target.value)}
                                aria-label="Descrição do lançamento"
                                className="w-full min-w-[140px] rounded border border-cyan-500/50 bg-[var(--bg-elevated)] px-2 py-1 text-xs text-[var(--text-primary)] focus:outline-none"
                              />
                              {row.kind === 'EXPENSE' && (
                                <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)] cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={editIsFixed}
                                    onChange={(e) => setEditIsFixed(e.target.checked)}
                                    className="h-3.5 w-3.5 rounded border-slate-600 text-cyan-500"
                                  />
                                  Conta Fixa
                                </label>
                              )}
                            </div>
                          ) : (
                            <>
                              <div className="font-medium text-[var(--text-primary)]">
                                {row.description}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                {row.isFixed && (
                                  <span className="inline-block rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-cyan-700 dark:text-cyan-300">
                                    Conta Fixa
                                  </span>
                                )}
                                {row.kind === 'EXPENSE' &&
                                  !isPaid &&
                                  isHydrated &&
                                  (() => {
                                    const due = formatDueBadgeText(row.date, todayIso, 3);
                                    if (due.status === 'ON_TRACK') return null;
                                    return (
                                      <span
                                        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                          due.status === 'OVERDUE'
                                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                        }`}
                                      >
                                        {due.status === 'OVERDUE' ? (
                                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                        ) : (
                                          <Clock className="h-3 w-3" aria-hidden="true" />
                                        )}
                                        {due.label}
                                      </span>
                                    );
                                  })()}
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="px-3 py-2.5 text-xs text-[var(--text-secondary)]">
                      {isEditing ? (
                        <select
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value)}
                          aria-label="Categoria do lançamento"
                          className="w-full rounded border border-cyan-500/50 bg-[var(--bg-elevated)] px-2 py-1 text-xs text-[var(--text-primary)] focus:outline-none"
                        >
                          {(row.kind === 'INCOME'
                            ? INCOME_CATEGORIES
                            : EXPENSE_CATEGORIES
                          ).map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <div>{row.category}</div>
                      )}
                      {isEditing &&
                        row.kind === 'EXPENSE' &&
                        (editCategory === 'Reserva / Metas' || row.goalId) && (
                          <select
                            value={editGoalId}
                            onChange={(e) => setEditGoalId(e.target.value)}
                            className="mt-1 w-full rounded border border-cyan-500/50 bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[11px] text-[var(--text-primary)] focus:outline-none"
                          >
                            <option value="">Sem vínculo a meta</option>
                            {financeData.goals.map((g) => (
                              <option key={g.id} value={g.id}>
                                {g.name}
                              </option>
                            ))}
                          </select>
                        )}
                    </td>

                    <td className="px-3 py-2.5">
                      <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-xs text-[var(--text-secondary)]">
                        {row.paymentMethod}
                      </span>
                    </td>

                    <td className="px-3 py-2.5 text-xs text-[var(--text-secondary)]">
                      {isEditing ? (
                        <input
                          type="date"
                          value={editDate}
                          onChange={(e) => setEditDate(e.target.value)}
                          className="rounded border border-cyan-500/50 bg-[var(--bg-elevated)] px-2 py-1 text-xs text-[var(--text-primary)] focus:outline-none"
                        />
                      ) : (
                        formatDateBR(row.date)
                      )}
                    </td>

                    <td className="px-3 py-2.5">
                      {isEditing ? (
                        <select
                          value={editPlanned ? 'PLANEJADO' : 'NAO_PLANEJADO'}
                          onChange={(e) =>
                            setEditPlanned(e.target.value === 'PLANEJADO')
                          }
                          className="rounded border border-cyan-500/50 bg-[var(--bg-elevated)] px-2 py-1 text-xs text-[var(--text-primary)] focus:outline-none"
                        >
                          <option value="PLANEJADO">Planejado</option>
                          <option value="NAO_PLANEJADO">Não planejado</option>
                        </select>
                      ) : (
                        <span
                          className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-medium ${
                            row.isPlanned
                              ? 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/30'
                          }`}
                        >
                          {row.isPlanned ? 'Planejado' : 'Não planejado'}
                        </span>
                      )}
                    </td>

                    <td className="px-3 py-2.5 text-right font-mono font-semibold">
                      {isEditing ? (
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={editAmount}
                          onChange={(e) => setEditAmount(e.target.value)}
                          className="w-28 rounded border border-cyan-500/50 bg-[var(--bg-elevated)] px-2 py-1 text-right font-mono text-xs text-[var(--text-primary)] focus:outline-none"
                        />
                      ) : (
                        <span
                          className={
                            row.kind === 'INCOME'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-[var(--text-primary)]'
                          }
                        >
                          {row.kind === 'INCOME' ? '+' : '−'}{' '}
                          {formatBRL(row.amount)}
                        </span>
                      )}
                    </td>

                    <td className="py-2.5 pl-3 text-right">
                      {isEditing ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => saveEdit(row)}
                            aria-label="Salvar edição"
                            title="Salvar"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-300"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingKey(null)}
                            aria-label="Cancelar edição"
                            title="Cancelar"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEdit(row)}
                            aria-label={`Editar ${row.description}`}
                            title="Editar"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-cyan-700 dark:hover:text-cyan-300"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTransaction(row.kind, row.id)}
                            aria-label={`Excluir ${row.description}`}
                            title="Excluir"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-rose-500/15 hover:text-rose-700 dark:hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
            </div>

            {filteredRows.length > (density === 'compact' ? 18 : 12) && (
              <div className="mt-3 flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => setShowAllRows((prev) => !prev)}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                >
                  {showAllRows
                    ? 'Mostrar menos'
                    : `Ver mais ${filteredRows.length - (density === 'compact' ? 18 : 12)} lançamentos`}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
