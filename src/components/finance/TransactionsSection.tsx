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
  Upload,
  X,
} from 'lucide-react';
import { Fragment, useCallback, useState, type ReactNode } from 'react';
import { ImportDataModal } from './ImportDataModal';
import { RecurrenceScopeDialog } from './RecurrenceScopeDialog';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { DatePicker } from '@/components/ui/DatePicker';
import { EmptyState } from '@/components/ui/EmptyState';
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
import {
  SUGGESTED_COST_CENTERS,
  encodeCostCenterNote,
  extractCostCenter,
} from '@/lib/costCenters';
import { calculateDueAlerts, formatDueBadgeText } from '@/lib/dueAlerts';
import {
  FORECAST_FLAGS,
  getPlanningLabel,
  getPlanningValue,
  isForecastFlag,
  resolvePlanning,
  type PlanningValue,
} from '@/lib/forecast';
import { formatBRL, formatDateBR } from '@/lib/format';
import {
  CURRENT_PAYMENT_VALUE,
  buildPaymentMethodOptions,
  encodeCustomPaymentNote,
  extractCustomPaymentName,
  formatPaymentMethodDisplay,
  getPaymentMethodSelectValue,
  resolvePaymentMethodSelection,
} from '@/lib/paymentMethods';
import {
  RECURRENCE_HORIZON_MONTHS,
  applyExpenseUpdates,
  planExpenseEdit,
  planForwardDelete,
  type RecurrenceChanges,
  type RecurrenceScope,
  type TransactionUpdates,
} from '@/lib/recurrence';
import type {
  ExpenseCategory,
  ExpenseItem,
  IncomeCategory,
  IncomeItem,
  MonthKey,
  PaymentMethod,
  TransactionStatus,
} from '@/types/finance';
import type { CustomPaymentMethod } from '@/types/performance';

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

const OTHER_PAYMENT_SENTINEL = '__OTHER__';
const BASE_PAYMENT_METHODS: PaymentMethod[] = [
  'Pix',
  'Débito',
  'Crédito',
  'Boleto',
  'VR',
  'VT',
  'Cofrinho',
];

type TypeFilter = 'TODOS' | 'ENTRADAS' | 'SAIDAS' | 'FIXAS';
type StatusFilter = 'TODOS' | TransactionStatus;
type PlannedFilter = 'TODOS' | PlanningValue;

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
  notes?: string;
  /** Série de Conta Fixa à qual o lançamento pertence (ex.: ao desfazer uma exclusão). */
  fixedBillId?: string;
  /** `false` evita projetar a Conta Fixa nos próximos meses. */
  projectRecurrence?: boolean;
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
    updates: TransactionUpdates,
    scope?: RecurrenceScope,
  ) => void;
  onDeleteTransaction: (
    kind: 'INCOME' | 'EXPENSE',
    id: string,
    scope?: RecurrenceScope,
  ) => void;
}

/** Ação sobre uma Conta Fixa aguardando a escolha de escopo. */
interface PendingScopeAction {
  row: UnifiedRow;
  /** Ausente quando a ação é excluir. */
  updates?: TransactionUpdates;
  forwardChanges: RecurrenceChanges;
}

function PaymentMethodOptions({
  customMethods,
}: {
  customMethods: CustomPaymentMethod[];
}) {
  const allOpts = buildPaymentMethodOptions(customMethods);
  const renderOptions = (prefix: string) =>
    allOpts
      .filter((opt) => opt.value.startsWith(prefix))
      .map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ));
  const customOptions = renderOptions('custom:');
  if (customOptions.length === 0) return renderOptions('std:');
  return (
    <>
      <optgroup label="Padrão">{renderOptions('std:')}</optgroup>
      <optgroup label="Personalizadas">{customOptions}</optgroup>
    </>
  );
}

/** Estimativa e Standby só fazem sentido enquanto o lançamento está pendente. */
function PlanningOptions({ isEn, withForecast = true }: { isEn: boolean; withForecast?: boolean }) {
  const values: PlanningValue[] = [
    'PLANEJADO',
    'NAO_PLANEJADO',
    ...(withForecast ? FORECAST_FLAGS : []),
  ];
  return values.map((value) => (
    <option key={value} value={value}>
      {getPlanningLabel(value, isEn)}
    </option>
  ));
}

const PLANNING_TONES: Record<PlanningValue, BadgeTone> = {
  PLANEJADO: 'neutral',
  NAO_PLANEJADO: 'amber',
  ESTIMATIVA: 'cyan',
  STANDBY: 'violet',
};

function PlanningBadge({ value, isEn }: { value: PlanningValue; isEn: boolean }) {
  return <Badge tone={PLANNING_TONES[value]}>{getPlanningLabel(value, isEn)}</Badge>;
}

/** Badge de nome livre: corta com reticências em vez de alargar a linha ou a tabela. */
function NameBadge({ name, tone }: { name: string; tone: BadgeTone }) {
  return (
    <Badge tone={tone} className="max-w-[130px]" title={name}>
      <span className="truncate">{name}</span>
    </Badge>
  );
}

function DueBadge({ row, todayIso }: { row: UnifiedRow; todayIso: string }) {
  if (row.kind !== 'EXPENSE' || row.status === 'PAGO') return null;
  const due = formatDueBadgeText(row.date, todayIso, 3);
  if (due.status === 'ON_TRACK') return null;
  const isOverdue = due.status === 'OVERDUE';
  return (
    <Badge tone={isOverdue ? 'rose' : 'amber'}>
      {isOverdue ? <AlertTriangle aria-hidden="true" /> : <Clock aria-hidden="true" />}
      {due.label}
    </Badge>
  );
}

/** Controle secundário da edição inline, com label discreto ao lado. */
function EditField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="whitespace-nowrap text-[11px] font-medium text-[var(--text-muted)]">
        {label}
      </span>
      {children}
    </div>
  );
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
  costCenter?: string | null;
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
  const {
    density,
    accountProfile,
    financeData,
    performancePrefs,
    updatePerformancePrefs,
    activeWorkspace,
    isHydrated,
  } = useLifeOs();
  const isEn = accountProfile.language === 'en';
  const isBusinessWorkspace = activeWorkspace.type === 'business';
  const alertWindowDays = performancePrefs.dueAlertDays ?? 3;
  const rowPad = density === 'compact' ? 'py-2' : 'py-3.5';
  const defaultDateForMonth = () =>
    monthKey === getCurrentMonthKey(accountProfile.timezone)
      ? getTodayInTimezone(accountProfile.timezone)
      : `${monthKey}-01`;

  const [typeFilter, setTypeFilter] = useState<TypeFilter>('TODOS');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('TODOS');
  const [plannedFilter, setPlannedFilter] = useState<PlannedFilter>('TODOS');
  const [costCenterFilter, setCostCenterFilter] = useState<string>('TODOS');
  const [search, setSearch] = useState('');

  // Form de novo lançamento (data determinística no SSR)
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [kind, setKind] = useState<'INCOME' | 'EXPENSE'>('EXPENSE');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<IncomeCategory | ExpenseCategory>('Alimentação');
  const [customCategoryName, setCustomCategoryName] = useState('');
  const [saveCustomCategoryPref, setSaveCustomCategoryPref] = useState(false);
  const [amountInput, setAmountInput] = useState('');
  const [paymentMethodValue, setPaymentMethodValue] = useState<string>('std:Pix');
  const [customPaymentName, setCustomPaymentName] = useState('');
  const [customPaymentBase, setCustomPaymentBase] = useState<PaymentMethod>('Débito');
  const [saveCustomPaymentPref, setSaveCustomPaymentPref] = useState(false);
  const [date, setDate] = useState(`${monthKey}-01`);
  const [status, setStatus] = useState<TransactionStatus>('PAGO');
  const [planning, setPlanning] = useState<PlanningValue>('PLANEJADO');
  const [isFixed, setIsFixed] = useState(false);
  const [costCenter, setCostCenter] = useState('');

  // Edição inline
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const headPad = editingKey ? 'px-2!' : undefined;
  const [editAmount, setEditAmount] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editPlanning, setEditPlanning] = useState<PlanningValue>('PLANEJADO');
  const [editDescription, setEditDescription] = useState('');
  const [editCategory, setEditCategory] = useState<string>('');
  const [editCustomCategory, setEditCustomCategory] = useState('');
  const [editPaymentValue, setEditPaymentValue] = useState('std:Pix');
  const [editIsFixed, setEditIsFixed] = useState(false);
  const [pendingScope, setPendingScope] = useState<PendingScopeAction | null>(null);
  const closeScopeDialog = useCallback(() => setPendingScope(null), []);
  const [editCostCenter, setEditCostCenter] = useState('');
  const [goalId, setGoalId] = useState<string>('');
  const [editGoalId, setEditGoalId] = useState<string>('');
  const [showAllRows, setShowAllRows] = useState(false);

  const fixedHint = isEn
    ? `Repeats as pending for the next ${RECURRENCE_HORIZON_MONTHS} months.`
    : `Será repetida como pendente nos próximos ${RECURRENCE_HORIZON_MONTHS} meses.`;

  const handleKindChange = (nextKind: 'INCOME' | 'EXPENSE') => {
    setKind(nextKind);
    setCategory(nextKind === 'INCOME' ? 'Salário' : 'Alimentação');
    setCustomCategoryName('');
    setSaveCustomCategoryPref(false);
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

    const customMethods = performancePrefs.customPaymentMethods ?? [];
    const customCategories = performancePrefs.customCategories ?? [];

    let resolvedCategory: IncomeCategory | ExpenseCategory = category;
    if (category === 'Outros' && customCategoryName.trim()) {
      resolvedCategory = customCategoryName.trim();
      if (
        saveCustomCategoryPref &&
        !customCategories.some(
          (c) =>
            c.kind === kind &&
            c.name.toLowerCase() === resolvedCategory.toLowerCase(),
        )
      ) {
        updatePerformancePrefs({
          customCategories: [
            ...customCategories,
            {
              id: `cat-${Date.now()}`,
              name: resolvedCategory,
              kind,
              color: kind === 'INCOME' ? '#10b981' : '#0891b2',
            },
          ],
        });
      }
    }

    let finalPaymentMethod: PaymentMethod;
    let finalCustomPmName: string | undefined;

    if (paymentMethodValue === OTHER_PAYMENT_SENTINEL) {
      finalPaymentMethod = customPaymentBase;
      finalCustomPmName = customPaymentName.trim() || undefined;
      if (
        saveCustomPaymentPref &&
        finalCustomPmName &&
        !customMethods.some(
          (m) => m.name.toLowerCase() === finalCustomPmName!.toLowerCase(),
        )
      ) {
        updatePerformancePrefs({
          customPaymentMethods: [
            ...customMethods,
            {
              id: `pm-${Date.now()}`,
              name: finalCustomPmName,
              category: customPaymentBase,
            },
          ],
        });
      }
    } else {
      const resolvedPm = resolvePaymentMethodSelection(paymentMethodValue, customMethods);
      finalPaymentMethod = resolvedPm.paymentMethod;
      finalCustomPmName = resolvedPm.customName;
    }

    const pmNote = encodeCustomPaymentNote(finalCustomPmName);
    const plan = resolvePlanning(
      planning,
      isBusinessWorkspace ? encodeCostCenterNote(costCenter, pmNote) : pmNote,
    );

    onAddTransaction({
      kind,
      description: description.trim(),
      category: resolvedCategory,
      amount: parsedAmount,
      paymentMethod: finalPaymentMethod,
      date: date || `${monthKey}-15`,
      status,
      isPlanned: plan.isPlanned,
      isFixed: kind === 'EXPENSE' ? isFixed : false,
      goalId:
        kind === 'EXPENSE' && resolvedCategory === 'Reserva / Metas'
          ? goalId || financeData.goals[0]?.id || ''
          : undefined,
      notes: plan.notes,
    });

    setDescription('');
    setAmountInput('');
    setCustomCategoryName('');
    setSaveCustomCategoryPref(false);
    setCustomPaymentName('');
    setSaveCustomPaymentPref(false);
    setGoalId('');
    setCostCenter('');
    setPlanning('PLANEJADO');
    setIsFormOpen(false);
  };

  const startEdit = (row: UnifiedRow) => {
    setEditingKey(`${row.kind}:${row.id}`);
    setEditDescription(row.description);
    setEditCategory(row.category);
    setEditCustomCategory('');
    setEditPaymentValue(
      getPaymentMethodSelectValue(
        row.paymentMethod,
        row.notes,
        performancePrefs.customPaymentMethods,
      ),
    );
    setEditIsFixed(row.isFixed);
    setEditAmount(String(row.amount));
    setEditDate(row.date);
    setEditPlanning(getPlanningValue(row));
    setEditGoalId(row.goalId ?? '');
    setEditCostCenter(row.costCenter ?? '');
  };

  const saveEdit = (row: UnifiedRow) => {
    const parsed = Number(editAmount.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 0) return;

    const customMethods = performancePrefs.customPaymentMethods ?? [];
    const paymentChanged =
      editPaymentValue !==
      getPaymentMethodSelectValue(row.paymentMethod, row.notes, customMethods);
    const payment = paymentChanged
      ? resolvePaymentMethodSelection(editPaymentValue, customMethods)
      : undefined;

    let nextNotes = row.notes;
    if (payment) nextNotes = encodeCustomPaymentNote(payment.customName, nextNotes);
    if (isBusinessWorkspace) nextNotes = encodeCostCenterNote(editCostCenter, nextNotes);
    if (editPlanning !== getPlanningValue(row)) {
      nextNotes = resolvePlanning(editPlanning, nextNotes).notes;
    }

    const resolvedEditCat =
      editCategory === 'Outros' && editCustomCategory.trim()
        ? editCustomCategory.trim()
        : editCategory;

    const updates: TransactionUpdates = {
      amount: parsed,
      date: editDate || row.date,
      isPlanned: editPlanning !== 'NAO_PLANEJADO',
      description: editDescription.trim() || row.description,
      category: resolvedEditCat as IncomeCategory | ExpenseCategory,
      ...(row.kind === 'EXPENSE' ? { isFixed: editIsFixed } : {}),
      ...(row.kind === 'EXPENSE' &&
      (resolvedEditCat === 'Reserva / Metas' || row.goalId)
        ? { goalId: editGoalId }
        : {}),
      ...(payment ? { paymentMethod: payment.paymentMethod } : {}),
      ...(nextNotes !== row.notes ? { notes: nextNotes ?? '' } : {}),
    };

    const expense = expenses.find((exp) => exp.id === row.id);
    if (row.kind === 'EXPENSE' && row.isFixed && expense) {
      const { changes } = planExpenseEdit(
        financeData,
        expense,
        applyExpenseUpdates(expense, updates),
        'forward',
        {
          currentMonth: getCurrentMonthKey(accountProfile.timezone),
          makeId: () => 'preview',
        },
      );
      setPendingScope({ row, updates, forwardChanges: changes });
      return;
    }
    onUpdateTransaction(row.kind, row.id, updates);
    setEditingKey(null);
  };

  const requestDelete = (row: UnifiedRow) => {
    const expense = expenses.find((exp) => exp.id === row.id);
    if (row.kind === 'EXPENSE' && row.isFixed && expense) {
      setPendingScope({ row, forwardChanges: planForwardDelete(financeData, expense) });
      return;
    }
    onDeleteTransaction(row.kind, row.id);
  };

  const confirmScope = (scope: RecurrenceScope) => {
    if (!pendingScope) return;
    const { row, updates } = pendingScope;
    if (updates) {
      onUpdateTransaction(row.kind, row.id, updates, scope);
      setEditingKey(null);
    } else {
      onDeleteTransaction(row.kind, row.id, scope);
    }
    setPendingScope(null);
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
      costCenter: extractCostCenter(inc.notes),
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
      costCenter: extractCostCenter(exp.notes),
    })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  const usedCostCenters = Array.from(
    new Set(
      unifiedRows
        .map((r) => r.costCenter)
        .filter((cc): cc is string => Boolean(cc)),
    ),
  ).sort((a, b) => a.localeCompare(b, 'pt-BR'));

  const costCenterSuggestions = Array.from(
    new Set([...SUGGESTED_COST_CENTERS, ...usedCostCenters]),
  );

  const filteredRows = unifiedRows.filter((row) => {
    if (typeFilter === 'ENTRADAS' && row.kind !== 'INCOME') return false;
    if (typeFilter === 'SAIDAS' && row.kind !== 'EXPENSE') return false;
    if (typeFilter === 'FIXAS' && (!row.isFixed || row.kind !== 'EXPENSE')) return false;

    if (statusFilter !== 'TODOS' && row.status !== statusFilter) return false;
    if (plannedFilter !== 'TODOS') {
      const matches =
        plannedFilter === 'PLANEJADO' ? row.isPlanned : getPlanningValue(row) === plannedFilter;
      if (!matches) return false;
    }

    if (isBusinessWorkspace && costCenterFilter !== 'TODOS') {
      if (costCenterFilter === '__NONE__') {
        if (row.costCenter) return false;
      } else if (row.costCenter !== costCenterFilter) {
        return false;
      }
    }

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const match =
        row.description.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q) ||
        row.paymentMethod.toLowerCase().includes(q) ||
        (row.costCenter?.toLowerCase().includes(q) ?? false);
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
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <Button
              variant="secondary"
              size="sm"
              className="w-full sm:w-auto"
              onClick={() => setIsImportModalOpen(true)}
              icon={<Upload className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Importar
            </Button>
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
          </div>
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
                  {(performancePrefs.customCategories ?? [])
                    .filter((c) => c.kind === kind)
                    .map((cat) => (
                      <option key={cat.id} value={cat.name}>
                        {cat.name}
                      </option>
                    ))}
                </Select>
                {category === 'Outros' && (
                  <div className="mt-2 space-y-1.5">
                    <Input
                      inputSize="sm"
                      type="text"
                      maxLength={48}
                      value={customCategoryName}
                      onChange={(e) => setCustomCategoryName(e.target.value)}
                      placeholder="Qual categoria? Ex.: Pet, Presentes…"
                      aria-label="Especificar outra categoria"
                    />
                    <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                      <input
                        type="checkbox"
                        checked={saveCustomCategoryPref}
                        onChange={(e) => setSaveCustomCategoryPref(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-[var(--border-strong)] accent-cyan-600"
                      />
                      Salvar nas categorias personalizadas
                    </label>
                  </div>
                )}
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
                  value={paymentMethodValue}
                  onChange={(e) => setPaymentMethodValue(e.target.value)}
                >
                  <PaymentMethodOptions
                    customMethods={performancePrefs.customPaymentMethods ?? []}
                  />
                  <option value={OTHER_PAYMENT_SENTINEL}>Outros…</option>
                </Select>
                {paymentMethodValue === OTHER_PAYMENT_SENTINEL && (
                  <div className="mt-2 space-y-1.5">
                    <Input
                      inputSize="sm"
                      type="text"
                      maxLength={48}
                      value={customPaymentName}
                      onChange={(e) => setCustomPaymentName(e.target.value)}
                      placeholder="Qual forma? Ex.: Cartão Inter, Vale…"
                      aria-label="Especificar outra forma de pagamento"
                    />
                    <Select
                      selectSize="sm"
                      value={customPaymentBase}
                      onChange={(e) =>
                        setCustomPaymentBase(e.target.value as PaymentMethod)
                      }
                      aria-label="Tipo base da forma de pagamento"
                    >
                      {BASE_PAYMENT_METHODS.map((pm) => (
                        <option key={pm} value={pm}>
                          Base: {pm}
                        </option>
                      ))}
                    </Select>
                    <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                      <input
                        type="checkbox"
                        checked={saveCustomPaymentPref}
                        onChange={(e) => setSaveCustomPaymentPref(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-[var(--border-strong)] accent-cyan-600"
                      />
                      Salvar nas preferências
                    </label>
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="tx-new-date"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Data (Vencimento / Pagamento)
                </label>
                <DatePicker
                  id="tx-new-date"
                  size="sm"
                  value={date}
                  onChange={setDate}
                  ariaLabel="Data de vencimento ou pagamento"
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
                  onChange={(e) => {
                    const next = e.target.value as TransactionStatus;
                    setStatus(next);
                    // Lançamento pago não é mais uma previsão
                    if (next === 'PAGO' && isForecastFlag(planning)) setPlanning('PLANEJADO');
                  }}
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
                  value={planning}
                  onChange={(e) => {
                    const next = e.target.value as PlanningValue;
                    setPlanning(next);
                    if (isForecastFlag(next)) setStatus('PENDENTE');
                  }}
                >
                  <PlanningOptions isEn={isEn} />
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

              {isBusinessWorkspace && (
                <div className="sm:col-span-2">
                  <label
                    htmlFor="tx-new-cc"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Projeto / Centro de Custo (opcional)
                  </label>
                  <Input
                    id="tx-new-cc"
                    inputSize="sm"
                    type="text"
                    list="business-cost-centers"
                    maxLength={60}
                    value={costCenter}
                    onChange={(e) => setCostCenter(e.target.value)}
                    placeholder="Ex.: Operacional, Marketing, Projeto Cliente…"
                  />
                  <datalist id="business-cost-centers">
                    {costCenterSuggestions.map((cc) => (
                      <option key={cc} value={cc} />
                    ))}
                  </datalist>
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
                    {isFixed && (
                      <span className="block font-normal text-[var(--text-muted)]">
                        {fixedHint}
                      </span>
                    )}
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
            className="w-full space-y-0 lg:w-auto"
          >
            <TabsList
              aria-label="Filtrar por tipo de lançamento"
              className="flex w-full items-center justify-between gap-0.5 sm:inline-flex sm:w-auto sm:justify-start"
            >
              <TabsTrigger value="TODOS" className="flex-1 justify-center px-2 text-xs sm:flex-none sm:px-3">
                Todos
              </TabsTrigger>
              <TabsTrigger value="ENTRADAS" className="flex-1 justify-center px-2 text-xs sm:flex-none sm:px-3">
                Entradas
              </TabsTrigger>
              <TabsTrigger value="SAIDAS" className="flex-1 justify-center px-2 text-xs sm:flex-none sm:px-3">
                Saídas
              </TabsTrigger>
              <TabsTrigger value="FIXAS" className="flex-1 justify-center whitespace-nowrap px-2 text-xs sm:flex-none sm:px-3">
                Contas Fixas
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
              <div className="min-w-0 w-full sm:w-40">
                <Select
                  aria-label="Filtrar por status"
                  selectSize="sm"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                  className="w-full min-w-0 truncate pl-2.5 pr-7 text-xs"
                >
                  <option value="TODOS">Status: Todos</option>
                  <option value="PAGO">Pago</option>
                  <option value="PENDENTE">Pendente</option>
                </Select>
              </div>

              <div className="min-w-0 w-full sm:w-48">
                <Select
                  aria-label="Filtrar por planejamento"
                  selectSize="sm"
                  value={plannedFilter}
                  onChange={(e) => setPlannedFilter(e.target.value as PlannedFilter)}
                  className="w-full min-w-0 truncate pl-2.5 pr-7 text-xs"
                >
                  <option value="TODOS">{isEn ? 'Planning: All' : 'Planejamento: Todos'}</option>
                  <PlanningOptions isEn={isEn} />
                </Select>
              </div>
            </div>

            {isBusinessWorkspace && (
              <div className="w-full sm:w-44">
                <Select
                  aria-label="Filtrar por centro de custo"
                  selectSize="sm"
                  value={costCenterFilter}
                  onChange={(e) => setCostCenterFilter(e.target.value)}
                  className="w-full min-w-0 truncate pl-2.5 pr-7 text-xs"
                >
                  <option value="TODOS">Centro de custo: Todos</option>
                  <option value="__NONE__">Sem centro de custo</option>
                  {usedCostCenters.map((cc) => (
                    <option key={cc} value={cc}>
                      {cc}
                    </option>
                  ))}
                </Select>
              </div>
            )}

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
          <div className="p-5">
            <EmptyState
              compact
              icon={<ArrowLeftRight />}
              title={
                unifiedRows.length === 0
                  ? 'Nenhum lançamento cadastrado neste mês'
                  : 'Nenhum lançamento encontrado para os filtros'
              }
              description={
                unifiedRows.length === 0
                  ? 'Adicione suas entradas, contas fixas e gastos do mês para acompanhar a sobra em tempo real.'
                  : 'Ajuste os filtros de tipo, status ou busca para visualizar outros lançamentos.'
              }
              action={
                unifiedRows.length === 0 ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setDate(defaultDateForMonth());
                      setIsFormOpen(true);
                    }}
                    icon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                  >
                    Novo lançamento
                  </Button>
                ) : undefined
              }
            />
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
                        <p className="mt-0.5 break-words text-xs text-[var(--text-muted)]">
                          {row.category} · {formatPaymentMethodDisplay(row.paymentMethod, row.notes)} · {formatDateBR(row.date)}
                        </p>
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

                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-2">
                        <button
                          type="button"
                          onClick={() => onToggleStatus(row.kind, row.id)}
                          className="inline-flex cursor-pointer rounded-full"
                        >
                          <Badge tone={isPaid ? 'emerald' : 'amber'}>
                            {isPaid ? 'Pago' : 'Pendente'}
                          </Badge>
                        </button>
                        <PlanningBadge value={getPlanningValue(row)} isEn={isEn} />
                        {isHydrated && <DueBadge row={row} todayIso={todayIso} />}
                        {row.costCenter && <NameBadge tone="violet" name={row.costCenter} />}
                      </div>

                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => requestDelete(row)}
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
            <div className="hidden @container md:block">
              <Table className="min-w-[820px]">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className={headPad}>Status</TableHead>
                    <TableHead className={headPad}>Descrição</TableHead>
                    <TableHead className={headPad}>Categoria</TableHead>
                    <TableHead className={headPad}>Pagamento</TableHead>
                    <TableHead className={headPad}>Data</TableHead>
                    <TableHead className={headPad}>Planejamento</TableHead>
                    <TableHead className={cn(headPad, 'text-right')}>Valor</TableHead>
                    <TableHead className={cn(headPad, 'text-right')}>Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleRows.map((row) => {
                    const rowKey = `${row.kind}:${row.id}`;
                    const isEditing = editingKey === rowKey;
                    const isPaid = row.status === 'PAGO';
                    const isIncome = row.kind === 'INCOME';
                    // Menos respiro lateral em todas as linhas durante a edição, para os campos caberem sem rolagem
                    const cellPad = cn(rowPad, editingKey && 'px-2!');

                    return (
                      <Fragment key={rowKey}>
                      <TableRow
                        className={cn(
                          density === 'compact' ? 'text-xs' : 'text-sm',
                          isEditing && 'border-b-0',
                        )}
                      >
                        <TableCell className={cellPad}>
                          <button
                            type="button"
                            onClick={() => onToggleStatus(row.kind, row.id)}
                            className="inline-flex cursor-pointer rounded-full"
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

                        <TableCell className={cellPad}>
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
                                <Input
                                  inputSize="sm"
                                  type="text"
                                  value={editDescription}
                                  onChange={(e) => setEditDescription(e.target.value)}
                                  aria-label="Descrição do lançamento"
                                  className="min-w-[130px]"
                                />
                              ) : (
                                <>
                                  <div className="font-medium text-[var(--text-primary)]">
                                    {row.description}
                                  </div>
                                  <div className="mt-1.5 flex max-w-xs flex-wrap items-center gap-1.5 empty:hidden">
                                    {row.isFixed && <Badge tone="cyan">Conta Fixa</Badge>}
                                    {row.costCenter && <NameBadge tone="violet" name={row.costCenter} />}
                                    {isHydrated && <DueBadge row={row} todayIso={todayIso} />}
                                  </div>
                                </>
                              )}
                            </div>
                          </div>
                        </TableCell>

                        <TableCell className={cn(cellPad, 'text-xs text-[var(--text-secondary)]')}>
                          {isEditing ? (
                            <Select
                              selectSize="sm"
                              value={editCategory}
                              onChange={(e) => setEditCategory(e.target.value)}
                              aria-label="Categoria do lançamento"
                              className="min-w-[156px]"
                            >
                              {(isIncome ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map(
                                (cat) => (
                                  <option key={cat} value={cat}>
                                    {cat}
                                  </option>
                                ),
                              )}
                              {(performancePrefs.customCategories ?? [])
                                .filter((c) => c.kind === row.kind)
                                .map((cat) => (
                                  <option key={cat.id} value={cat.name}>
                                    {cat.name}
                                  </option>
                                ))}
                              {!(isIncome ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).includes(
                                editCategory,
                              ) &&
                                !(performancePrefs.customCategories ?? []).some(
                                  (c) => c.kind === row.kind && c.name === editCategory,
                                ) && (
                                  <option value={editCategory}>{editCategory}</option>
                                )}
                            </Select>
                          ) : (
                            <span>{row.category}</span>
                          )}
                        </TableCell>

                        <TableCell className={cellPad}>
                          {isEditing ? (
                            <Select
                              selectSize="sm"
                              value={editPaymentValue}
                              onChange={(e) => setEditPaymentValue(e.target.value)}
                              aria-label={
                                isEn ? 'Payment method' : 'Forma de pagamento do lançamento'
                              }
                              className="min-w-[110px]"
                            >
                              {getPaymentMethodSelectValue(
                                row.paymentMethod,
                                row.notes,
                                performancePrefs.customPaymentMethods,
                              ) === CURRENT_PAYMENT_VALUE && (
                                <option value={CURRENT_PAYMENT_VALUE}>
                                  {extractCustomPaymentName(row.notes)}
                                </option>
                              )}
                              <PaymentMethodOptions
                                customMethods={performancePrefs.customPaymentMethods ?? []}
                              />
                            </Select>
                          ) : (
                            <NameBadge
                              tone="neutral"
                              name={formatPaymentMethodDisplay(row.paymentMethod, row.notes)}
                            />
                          )}
                        </TableCell>

                        <TableCell
                          className={cn(
                            cellPad,
                            'font-mono text-xs text-[var(--text-muted)] whitespace-nowrap',
                          )}
                        >
                          {isEditing ? (
                            <DatePicker
                              size="sm"
                              value={editDate}
                              onChange={setEditDate}
                              ariaLabel="Data do lançamento"
                              className="min-w-[138px]"
                            />
                          ) : (
                            formatDateBR(row.date)
                          )}
                        </TableCell>

                        <TableCell className={cellPad}>
                          {/* Na edição, o seletor fica na barra abaixo e a badge mostra a escolha */}
                          <PlanningBadge
                            value={isEditing ? editPlanning : getPlanningValue(row)}
                            isEn={isEn}
                          />
                        </TableCell>

                        <TableCell
                          className={cn(
                            cellPad,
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
                              className="ml-auto w-24 text-right font-mono"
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

                        <TableCell
                          className={cn(
                            cellPad,
                            'text-right',
                            // Salvar e cancelar seguem à vista quando a tabela rola de lado
                            isEditing && 'sticky right-0 z-10 bg-[var(--bg-surface)]',
                          )}
                        >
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
                                onClick={() => requestDelete(row)}
                                aria-label={`Excluir ${row.description}`}
                                title="Excluir"
                                className="text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                                icon={<Trash2 className="h-3.5 w-3.5" />}
                              />
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                      {isEditing && (
                        <TableRow className="hover:bg-transparent">
                          <TableCell colSpan={8} className="pb-3 pt-0">
                            <div
                              role="group"
                              aria-label={isEn ? 'More details' : 'Mais detalhes do lançamento'}
                              // Largura da área visível: a barra não some quando a tabela rola de lado
                              className="sticky left-[var(--space-cell-x)] flex w-[calc(100cqw-2*var(--space-cell-x))] flex-wrap items-center gap-x-5 gap-y-2 rounded-xl bg-[var(--bg-elevated)] px-3 py-2"
                            >
                              {editCategory === 'Outros' && (
                                <EditField label={isEn ? 'Specify' : 'Especificar'}>
                                  <Input
                                    inputSize="sm"
                                    type="text"
                                    maxLength={48}
                                    value={editCustomCategory}
                                    onChange={(e) => setEditCustomCategory(e.target.value)}
                                    placeholder={isEn ? 'Category name' : 'Nome da categoria'}
                                    aria-label={
                                      isEn ? 'Specify other category' : 'Especificar outra categoria'
                                    }
                                    className="w-44"
                                  />
                                </EditField>
                              )}
                              {row.kind === 'EXPENSE' &&
                                (editCategory === 'Reserva / Metas' || row.goalId) && (
                                  <EditField label={isEn ? 'Goal' : 'Meta'}>
                                    <div className="w-48">
                                      <Select
                                        selectSize="sm"
                                        value={editGoalId}
                                        onChange={(e) => setEditGoalId(e.target.value)}
                                        aria-label={isEn ? 'Linked goal' : 'Meta vinculada'}
                                      >
                                        <option value="">
                                          {isEn ? 'No linked goal' : 'Sem vínculo a meta'}
                                        </option>
                                        {financeData.goals.map((g) => (
                                          <option key={g.id} value={g.id}>
                                            {g.name}
                                          </option>
                                        ))}
                                      </Select>
                                    </div>
                                  </EditField>
                                )}
                              <EditField label={isEn ? 'Planning' : 'Planejamento'}>
                                <div className="w-40">
                                  <Select
                                    selectSize="sm"
                                    value={editPlanning}
                                    onChange={(e) =>
                                      setEditPlanning(e.target.value as PlanningValue)
                                    }
                                    aria-label={
                                      isEn ? 'Entry planning' : 'Planejamento do lançamento'
                                    }
                                  >
                                    <PlanningOptions isEn={isEn} withForecast={!isPaid} />
                                  </Select>
                                </div>
                              </EditField>
                              {isBusinessWorkspace && (
                                <EditField label={isEn ? 'Cost center' : 'Centro de custo'}>
                                  <Input
                                    inputSize="sm"
                                    type="text"
                                    list="business-cost-centers"
                                    maxLength={60}
                                    value={editCostCenter}
                                    onChange={(e) => setEditCostCenter(e.target.value)}
                                    placeholder={isEn ? 'Project or area' : 'Projeto ou área'}
                                    aria-label={
                                      isEn ? 'Project or cost center' : 'Projeto ou centro de custo'
                                    }
                                    className="w-44"
                                  />
                                </EditField>
                              )}
                              {row.kind === 'EXPENSE' && (
                                <EditField label={isEn ? 'Fixed bill' : 'Conta Fixa'}>
                                  <Switch
                                    size="sm"
                                    checked={editIsFixed}
                                    onCheckedChange={setEditIsFixed}
                                    label={isEn ? 'Fixed bill' : 'Conta Fixa'}
                                  />
                                  {editIsFixed && !row.isFixed && (
                                    <span className="text-[11px] text-[var(--text-muted)]">
                                      {fixedHint}
                                    </span>
                                  )}
                                </EditField>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                      </Fragment>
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

      <ImportDataModal
        open={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
      />

      {pendingScope && (
        <RecurrenceScopeDialog
          action={pendingScope.updates ? 'edit' : 'delete'}
          description={pendingScope.row.description}
          forwardChanges={pendingScope.forwardChanges}
          isEn={isEn}
          onSelect={confirmScope}
          onClose={closeScopeDialog}
        />
      )}
    </Card>
  );
}
