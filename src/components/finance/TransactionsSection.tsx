'use client';

import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  Clock,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/Table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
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
  const { density, accountProfile, financeData, performancePrefs, isHydrated } = useLifeOs();
  const alertWindowDays = performancePrefs.dueAlertDays ?? 3;
  const rowPad = density === 'compact' ? 'py-2' : 'py-3.5';
  const defaultDateForMonth = () =>
    monthKey === getCurrentMonthKey(accountProfile.timezone)
      ? getTodayInTimezone(accountProfile.timezone)
      : `${monthKey}-01`;

  const [typeFilter, setTypeFilter] = useState<TypeFilter>('TODOS');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('TODOS');
  const [plannedFilter, setPlannedFilter] = useState<PlannedFilter>('TODOS');
  const [search, setSearch] = useState('');

  // Form de novo lançamento (data determinística no SSR)
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [kind, setKind] = useState<'INCOME' | 'EXPENSE'>('EXPENSE');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<IncomeCategory | ExpenseCategory>('Alimentação');
  const [amountInput, setAmountInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Pix');
  const [date, setDate] = useState(`${monthKey}-01`);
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
    ? calculateDueAlerts(expenses, todayIso, alertWindowDays)
    : {
        overdue: [],
        dueSoon: [],
        overdueTotal: 0,
        dueSoonTotal: 0,
        statusByExpenseId: {},
        todayIso,
        upcomingDays: alertWindowDays,
      };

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

  const maxInitialRows = density === 'compact' ? 18 : 12;
  const visibleRows = showAllRows ? filteredRows : filteredRows.slice(0, maxInitialRows);

  return (
    <Card>
      <CardHeader
        icon={<ArrowLeftRight />}
        title="Lançamentos, Contas Fixas e Gastos"
        description="Marque pagamentos como Pago ou Pendente, edite valores/datas ou adicione novos itens."
        actions={
          <Button
            variant={isFormOpen ? 'outline' : 'primary'}
            size="sm"
            className="w-full sm:w-auto"
            onClick={() => {
              setDate(defaultDateForMonth());
              setIsFormOpen((prev) => !prev);
            }}
            icon={
              isFormOpen ? (
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )
            }
          >
            {isFormOpen ? 'Fechar formulário' : 'Novo lançamento'}
          </Button>
        }
      />

      <CardContent className="space-y-4">
        {/* Formulário de Novo Lançamento */}
        {isFormOpen && (
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-2xl bg-[var(--bg-elevated)] p-4 sm:p-5"
          >
            <Tabs
              value={kind}
              onValueChange={(v) => handleKindChange(v as 'INCOME' | 'EXPENSE')}
              className="space-y-0"
            >
              <TabsList aria-label="Tipo de lançamento">
                <TabsTrigger value="EXPENSE">Saída / Gasto</TabsTrigger>
                <TabsTrigger value="INCOME">Entrada / Receita</TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="tx-new-desc"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Nome / Descrição
                </label>
                <Input
                  id="tx-new-desc"
                  inputSize="sm"
                  type="text"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ex: Supermercado, Freela, Consulta…"
                />
              </div>

              <div>
                <label
                  htmlFor="tx-new-cat"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Categoria
                </label>
                <Select
                  id="tx-new-cat"
                  selectSize="sm"
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as IncomeCategory | ExpenseCategory)
                  }
                >
                  {(kind === 'INCOME' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map(
                    (cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ),
                  )}
                </Select>
              </div>

              <div>
                <label
                  htmlFor="tx-new-amount"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Valor (R$)
                </label>
                <Input
                  id="tx-new-amount"
                  inputSize="sm"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="0,00"
                  className="font-mono"
                />
              </div>

              <div>
                <label
                  htmlFor="tx-new-pm"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Forma de Pagamento
                </label>
                <Select
                  id="tx-new-pm"
                  selectSize="sm"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                >
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm} value={pm}>
                      {pm}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label
                  htmlFor="tx-new-date"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Data (Vencimento / Pagamento)
                </label>
                <Input
                  id="tx-new-date"
                  inputSize="sm"
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
                {date && date.slice(0, 7) !== monthKey && (
                  <p className="mt-1 text-[11px] font-medium text-amber-600 dark:text-amber-300">
                    Data de outro mês ({date.slice(5, 7)}/{date.slice(0, 4)}): será salvo no mês correspondente.
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="tx-new-status"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Status
                </label>
                <Select
                  id="tx-new-status"
                  selectSize="sm"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TransactionStatus)}
                >
                  <option value="PAGO">Pago</option>
                  <option value="PENDENTE">Pendente</option>
                </Select>
              </div>

              <div>
                <label
                  htmlFor="tx-new-plan"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Planejamento
                </label>
                <Select
                  id="tx-new-plan"
                  selectSize="sm"
                  value={isPlanned ? 'PLANEJADO' : 'NAO_PLANEJADO'}
                  onChange={(e) => setIsPlanned(e.target.value === 'PLANEJADO')}
                >
                  <option value="PLANEJADO">Planejado</option>
                  <option value="NAO_PLANEJADO">Não planejado</option>
                </Select>
              </div>

              {kind === 'EXPENSE' && category === 'Reserva / Metas' && (
                <div>
                  <label
                    htmlFor="tx-new-goal"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Meta de destino
                  </label>
                  <Select
                    id="tx-new-goal"
                    selectSize="sm"
                    value={goalId || financeData.goals[0]?.id || ''}
                    onChange={(e) => setGoalId(e.target.value)}
                  >
                    {financeData.goals.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                    <option value="">Sem vínculo a meta</option>
                  </Select>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {kind === 'EXPENSE' ? (
                <div className="flex items-center gap-2.5">
                  <Switch
                    id="tx-new-fixed"
                    checked={isFixed}
                    onCheckedChange={setIsFixed}
                    label="Marcar como Conta Fixa"
                  />
                  <label
                    htmlFor="tx-new-fixed"
                    className="cursor-pointer text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Marcar como Conta Fixa
                  </label>
                </div>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setIsFormOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" variant="success" size="sm">
                  Salvar lançamento
                </Button>
              </div>
            </div>
          </form>
        )}

        {/* Barra de Alertas de Vencimento */}
        {(dueAlerts.overdue.length > 0 || dueAlerts.dueSoon.length > 0) && (
          <div
            role="status"
            className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-500/25 bg-amber-500/8 px-4 py-2.5 text-xs"
          >
            {dueAlerts.overdue.length > 0 && (
              <span className="inline-flex items-center gap-1.5 font-medium text-rose-700 dark:text-rose-300">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {dueAlerts.overdue.length}{' '}
                {dueAlerts.overdue.length === 1 ? 'conta vencida' : 'contas vencidas'} (
                {formatBRL(dueAlerts.overdueTotal)})
              </span>
            )}
            {dueAlerts.dueSoon.length > 0 && (
              <span className="inline-flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-300">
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

        {/* Barra de Filtros com Tabs + Select + Input */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <Tabs
            value={typeFilter}
            onValueChange={(v) => setTypeFilter(v as TypeFilter)}
            className="space-y-0"
          >
            <TabsList aria-label="Filtrar por tipo de lançamento" className="flex-wrap">
              <TabsTrigger value="TODOS">Todos</TabsTrigger>
              <TabsTrigger value="ENTRADAS">Entradas</TabsTrigger>
              <TabsTrigger value="SAIDAS">Saídas</TabsTrigger>
              <TabsTrigger value="FIXAS">Contas Fixas</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex flex-wrap items-center gap-2">
            <div className="w-36">
              <Select
                aria-label="Filtrar por status"
                selectSize="sm"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              >
                <option value="TODOS">Status: Todos</option>
                <option value="PAGO">Pago</option>
                <option value="PENDENTE">Pendente</option>
              </Select>
            </div>

            <div className="w-44">
              <Select
                aria-label="Filtrar por planejamento"
                selectSize="sm"
                value={plannedFilter}
                onChange={(e) => setPlannedFilter(e.target.value as PlannedFilter)}
              >
                <option value="TODOS">Planejamento: Todos</option>
                <option value="PLANEJADO">Planejado</option>
                <option value="NAO_PLANEJADO">Não planejado</option>
              </Select>
            </div>

            <div className="w-full sm:w-52">
              <Input
                inputSize="sm"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar descrição…"
                aria-label="Buscar lançamento"
              />
            </div>
          </div>
        </div>
      </CardContent>

      {/* Lista Mobile + Tabela Desktop */}
      <div className="border-t border-[var(--border-subtle)]">
        {filteredRows.length === 0 ? (
          <div className="py-12 text-center text-sm text-[var(--text-muted)]">
            Nenhum lançamento encontrado para os filtros selecionados.
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="divide-y divide-[var(--border-subtle)] md:hidden">
              {visibleRows.map((row) => {
                const isPaid = row.status === 'PAGO';
                const isIncome = row.kind === 'INCOME';
                return (
                  <div key={`mob-${row.kind}:${row.id}`} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {row.description}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                          {row.category} · {row.paymentMethod} · {formatDateBR(row.date)}
                        </p>
                        {row.kind === 'EXPENSE' &&
                          !isPaid &&
                          isHydrated &&
                          (() => {
                            const due = formatDueBadgeText(row.date, todayIso, 3);
                            if (due.status === 'ON_TRACK') return null;
                            return (
                              <Badge
                                tone={due.status === 'OVERDUE' ? 'rose' : 'amber'}
                                className="mt-1.5"
                              >
                                {due.status === 'OVERDUE' ? (
                                  <AlertTriangle aria-hidden="true" />
                                ) : (
                                  <Clock aria-hidden="true" />
                                )}
                                {due.label}
                              </Badge>
                            );
                          })()}
                      </div>
                      <span
                        className={cn(
                          'shrink-0 font-mono text-sm font-semibold tabular-nums',
                          isIncome
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-[var(--text-primary)]',
                        )}
                      >
                        {isIncome ? '+' : '−'} {formatBRL(row.amount)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onToggleStatus(row.kind, row.id)}
                          className="cursor-pointer rounded-full"
                        >
                          <Badge tone={isPaid ? 'emerald' : 'amber'}>
                            {isPaid ? 'Pago' : 'Pendente'}
                          </Badge>
                        </button>
                        <Badge tone={row.isPlanned ? 'neutral' : 'amber'}>
                          {row.isPlanned ? 'Planejado' : 'Não planejado'}
                        </Badge>
                      </div>

                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => onDeleteTransaction(row.kind, row.id)}
                        aria-label={`Excluir ${row.description}`}
                        className="text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400"
                        icon={<Trash2 className="h-4 w-4" />}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block">
              <Table className="min-w-[820px]">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Status</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead>Categoria</TableHead>
                    <TableHead>Pagamento</TableHead>
                    <TableHead>Data</TableHead>
                    <TableHead>Planejamento</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleRows.map((row) => {
                    const rowKey = `${row.kind}:${row.id}`;
                    const isEditing = editingKey === rowKey;
                    const isPaid = row.status === 'PAGO';
                    const isIncome = row.kind === 'INCOME';

                    return (
                      <TableRow
                        key={rowKey}
                        className={density === 'compact' ? 'text-xs' : 'text-sm'}
                      >
                        <TableCell className={rowPad}>
                          <button
                            type="button"
                            onClick={() => onToggleStatus(row.kind, row.id)}
                            className="cursor-pointer rounded-full"
                            title="Alternar status Pago / Pendente"
                          >
                            <Badge tone={isPaid ? 'emerald' : 'amber'}>
                              <span
                                className={cn(
                                  'h-1.5 w-1.5 rounded-full',
                                  isPaid ? 'bg-emerald-500' : 'bg-amber-500',
                                )}
                              />
                              {isPaid ? 'Pago' : 'Pendente'}
                            </Badge>
                          </button>
                        </TableCell>

                        <TableCell className={rowPad}>
                          <div className="flex items-center gap-2.5">
                            <span
                              className={cn(
                                'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
                                isIncome
                                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]',
                              )}
                              title={isIncome ? 'Entrada' : 'Saída'}
                            >
                              {isIncome ? (
                                <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </span>
                            <div className="min-w-0 flex-1">
                              {isEditing ? (
                                <div className="space-y-1.5">
                                  <Input
                                    inputSize="sm"
                                    type="text"
                                    value={editDescription}
                                    onChange={(e) => setEditDescription(e.target.value)}
                                    aria-label="Descrição do lançamento"
                                    className="min-w-[150px]"
                                  />
                                  {row.kind === 'EXPENSE' && (
                                    <div className="flex items-center gap-2">
                                      <Switch
                                        checked={editIsFixed}
                                        onCheckedChange={setEditIsFixed}
                                        label="Conta Fixa"
                                      />
                                      <span className="text-[11px] text-[var(--text-secondary)]">
                                        Conta Fixa
                                      </span>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <>
                                  <div className="font-medium text-[var(--text-primary)]">
                                    {row.description}
                                  </div>
                                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                    {row.isFixed && <Badge tone="cyan">Conta Fixa</Badge>}
                                    {row.kind === 'EXPENSE' &&
                                      !isPaid &&
                                      isHydrated &&
                                      (() => {
                                        const due = formatDueBadgeText(row.date, todayIso, 3);
                                        if (due.status === 'ON_TRACK') return null;
                                        return (
                                          <Badge
                                            tone={due.status === 'OVERDUE' ? 'rose' : 'amber'}
                                          >
                                            {due.status === 'OVERDUE' ? (
                                              <AlertTriangle aria-hidden="true" />
                                            ) : (
                                              <Clock aria-hidden="true" />
                                            )}
                                            {due.label}
                                          </Badge>
                                        );
                                      })()}
                                  </div>
                                </>
                              )}
                            </div>
                          </div>
                        </TableCell>

                        <TableCell className={cn(rowPad, 'text-xs text-[var(--text-secondary)]')}>
                          {isEditing ? (
                            <div className="space-y-1.5">
                              <Select
                                selectSize="sm"
                                value={editCategory}
                                onChange={(e) => setEditCategory(e.target.value)}
                                aria-label="Categoria do lançamento"
                              >
                                {(isIncome ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map(
                                  (cat) => (
                                    <option key={cat} value={cat}>
                                      {cat}
                                    </option>
                                  ),
                                )}
                              </Select>
                              {row.kind === 'EXPENSE' &&
                                (editCategory === 'Reserva / Metas' || row.goalId) && (
                                  <Select
                                    selectSize="sm"
                                    value={editGoalId}
                                    onChange={(e) => setEditGoalId(e.target.value)}
                                    aria-label="Meta vinculada"
                                  >
                                    <option value="">Sem vínculo a meta</option>
                                    {financeData.goals.map((g) => (
                                      <option key={g.id} value={g.id}>
                                        {g.name}
                                      </option>
                                    ))}
                                  </Select>
                                )}
                            </div>
                          ) : (
                            <span>{row.category}</span>
                          )}
                        </TableCell>

                        <TableCell className={rowPad}>
                          <Badge tone="neutral">{row.paymentMethod}</Badge>
                        </TableCell>

                        <TableCell
                          className={cn(
                            rowPad,
                            'font-mono text-xs text-[var(--text-muted)] whitespace-nowrap',
                          )}
                        >
                          {isEditing ? (
                            <Input
                              inputSize="sm"
                              type="date"
                              value={editDate}
                              onChange={(e) => setEditDate(e.target.value)}
                              aria-label="Data do lançamento"
                            />
                          ) : (
                            formatDateBR(row.date)
                          )}
                        </TableCell>

                        <TableCell className={rowPad}>
                          {isEditing ? (
                            <Select
                              selectSize="sm"
                              value={editPlanned ? 'PLANEJADO' : 'NAO_PLANEJADO'}
                              onChange={(e) =>
                                setEditPlanned(e.target.value === 'PLANEJADO')
                              }
                              aria-label="Planejamento do lançamento"
                            >
                              <option value="PLANEJADO">Planejado</option>
                              <option value="NAO_PLANEJADO">Não planejado</option>
                            </Select>
                          ) : (
                            <Badge tone={row.isPlanned ? 'neutral' : 'amber'}>
                              {row.isPlanned ? 'Planejado' : 'Não planejado'}
                            </Badge>
                          )}
                        </TableCell>

                        <TableCell
                          className={cn(
                            rowPad,
                            'text-right font-mono font-semibold whitespace-nowrap',
                          )}
                        >
                          {isEditing ? (
                            <Input
                              inputSize="sm"
                              type="number"
                              step="0.01"
                              min="0"
                              value={editAmount}
                              onChange={(e) => setEditAmount(e.target.value)}
                              aria-label="Valor do lançamento"
                              className="ml-auto w-28 text-right font-mono"
                            />
                          ) : (
                            <span
                              className={
                                isIncome
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-[var(--text-primary)]'
                              }
                            >
                              {isIncome ? '+' : '−'} {formatBRL(row.amount)}
                            </span>
                          )}
                        </TableCell>

                        <TableCell className={cn(rowPad, 'text-right')}>
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1">
                              <Button
                                variant="success"
                                size="icon-sm"
                                onClick={() => saveEdit(row)}
                                aria-label="Salvar edição"
                                title="Salvar"
                                icon={<Check className="h-3.5 w-3.5" />}
                              />
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => setEditingKey(null)}
                                aria-label="Cancelar edição"
                                title="Cancelar"
                                icon={<X className="h-3.5 w-3.5" />}
                              />
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => startEdit(row)}
                                aria-label={`Editar ${row.description}`}
                                title="Editar"
                                icon={<Pencil className="h-3.5 w-3.5" />}
                              />
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => onDeleteTransaction(row.kind, row.id)}
                                aria-label={`Excluir ${row.description}`}
                                title="Excluir"
                                className="text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                                icon={<Trash2 className="h-3.5 w-3.5" />}
                              />
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {filteredRows.length > maxInitialRows && (
              <div className="flex items-center justify-center border-t border-[var(--border-subtle)] p-4">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowAllRows((prev) => !prev)}
                >
                  {showAllRows
                    ? 'Mostrar menos'
                    : `Ver mais ${filteredRows.length - maxInitialRows} lançamentos`}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </Card>
  );
}
