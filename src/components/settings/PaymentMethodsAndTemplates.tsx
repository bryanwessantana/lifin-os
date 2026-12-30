'use client';

import {
  BookmarkPlus,
  Check,
  Copy,
  CreditCard,
  Eye,
  LayoutTemplate,
  Pencil,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import { formatBRL } from '@/lib/format';
import { createLocalId } from '@/lib/ids';
import {
  DEFAULT_PAYMENT_METHODS,
  PAYMENT_CATEGORY_LABELS,
} from '@/lib/paymentMethods';
import {
  BUILTIN_MONTH_TEMPLATES,
  BUILTIN_WEEK_TEMPLATES,
  type MonthTemplate,
  type WeekTemplate,
} from '@/lib/templates';
import type {
  ExpenseCategory,
  GoalPriority,
  IncomeCategory,
  PaymentMethod,
} from '@/types/finance';
import type { CustomPaymentMethod } from '@/types/performance';
import type { RoutineCategoryId } from '@/types/routine';

const EXPENSE_CATS: ExpenseCategory[] = [
  'Alimentação',
  'Moradia',
  'Transporte',
  'Saúde e Academia',
  'Educação',
  'Assinaturas',
  'Lazer',
  'Cartão de Crédito',
  'Dízimo e Ofertas',
  'Reserva / Metas',
  'Suplementos',
  'Imprevistos',
  'Outros',
];

const INCOME_CATS: IncomeCategory[] = [
  'Salário',
  'Benefício',
  'Freelance',
  'Reembolso',
  'Outros',
];

const ROUTINE_CATS: Array<{ id: RoutineCategoryId; label: string }> = [
  { id: 'TRABALHO', label: 'Trabalho' },
  { id: 'TREINO_SAUDE', label: 'Treino & Saúde' },
  { id: 'ESTUDOS', label: 'Estudos' },
  { id: 'ESPIRITUAL', label: 'Espiritual' },
  { id: 'PLANEJAMENTO', label: 'Planejamento' },
  { id: 'ROTINA_CASA', label: 'Casa & Rotina' },
  { id: 'LAZER_SOCIAL', label: 'Lazer & Social' },
];

const BUILTIN_MONTH_IDS = new Set(BUILTIN_MONTH_TEMPLATES.map((t) => t.id));
const BUILTIN_WEEK_IDS = new Set(BUILTIN_WEEK_TEMPLATES.map((t) => t.id));

export function PaymentMethodsAndTemplates() {
  const {
    performancePrefs,
    updatePerformancePrefs,
    monthTemplates,
    weekTemplates,
    applyMonthTemplate,
    saveCurrentMonthAsTemplate,
    saveMonthTemplate,
    updateMonthTemplate,
    deleteMonthTemplate,
    applyWeekTemplate,
    saveCurrentWeekAsTemplate,
    saveWeekTemplate,
    updateWeekTemplate,
    deleteWeekTemplate,
  } = useLifeOs();

  /* -------------------- Formas de Pagamento Personalizadas -------------------- */
  const customMethods: CustomPaymentMethod[] = performancePrefs.customPaymentMethods ?? [];
  const disabledSet = new Set(performancePrefs.disabledTemplateIds ?? []);

  const [pmName, setPmName] = useState('');
  const [pmCategory, setPmCategory] = useState<PaymentMethod>('Crédito');
  const [pmError, setPmError] = useState<string | null>(null);

  const toggleTemplateEnabled = (templateId: string, enabled: boolean) => {
    const current = new Set(performancePrefs.disabledTemplateIds ?? []);
    if (enabled) {
      current.delete(templateId);
    } else {
      current.add(templateId);
    }
    updatePerformancePrefs({ disabledTemplateIds: Array.from(current) });
  };

  const handleAddPaymentMethod = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = pmName.trim();
    if (!trimmed) return;

    const alreadyExists =
      DEFAULT_PAYMENT_METHODS.some((d) => d.toLowerCase() === trimmed.toLowerCase()) ||
      customMethods.some((c) => c.name.toLowerCase() === trimmed.toLowerCase());
    if (alreadyExists) {
      setPmError('Já existe uma forma de pagamento com este nome.');
      return;
    }

    const next: CustomPaymentMethod[] = [
      ...customMethods,
      { id: createLocalId('pm'), name: trimmed.slice(0, 48), category: pmCategory },
    ];
    updatePerformancePrefs({ customPaymentMethods: next });
    setPmName('');
    setPmError(null);
  };

  const handleRemovePaymentMethod = (id: string) => {
    updatePerformancePrefs({
      customPaymentMethods: customMethods.filter((c) => c.id !== id),
    });
  };

  /* --------------------------- Templates (Mês/Semana) -------------------------- */
  const [tplTab, setTplTab] = useState<'month' | 'week'>('month');
  const [quickSaveName, setQuickSaveName] = useState('');
  const [isQuickSaving, setIsQuickSaving] = useState(false);

  // Modal de Visualização / Edição de Template de Mês
  const [monthModal, setMonthModal] = useState<{
    draft: MonthTemplate;
    mode: 'new' | 'edit' | 'view-builtin';
  } | null>(null);
  const [newIncDesc, setNewIncDesc] = useState('');
  const [newIncAmt, setNewIncAmt] = useState('');
  const [newIncCat, setNewIncCat] = useState<IncomeCategory>('Salário');
  const [newExpDesc, setNewExpDesc] = useState('');
  const [newExpAmt, setNewExpAmt] = useState('');
  const [newExpCat, setNewExpCat] = useState<ExpenseCategory>('Moradia');

  // Modal de Visualização / Edição de Template de Semana
  const [weekModal, setWeekModal] = useState<{
    draft: WeekTemplate;
    mode: 'new' | 'edit' | 'view-builtin';
  } | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskCat, setNewTaskCat] = useState<RoutineCategoryId>('ESTUDOS');
  const [newTaskTarget, setNewTaskTarget] = useState('3');
  const [newTaskPriority, setNewTaskPriority] = useState<GoalPriority>('MEDIA');

  const openMonthModal = (tpl: MonthTemplate | null, mode: 'new' | 'edit' | 'view-builtin') => {
    const draft: MonthTemplate = tpl
      ? {
          ...tpl,
          id: mode === 'new' ? `tpl-month-custom-${Date.now()}` : tpl.id,
          name: mode === 'new' ? `${tpl.name} (cópia)` : tpl.name,
          incomes: tpl.incomes.map((i) => ({ ...i })),
          expenses: tpl.expenses.map((e) => ({ ...e })),
        }
      : {
          id: `tpl-month-custom-${Date.now()}`,
          name: '',
          description: '',
          incomes: [],
          expenses: [],
        };
    setMonthModal({ draft, mode });
  };

  const commitMonthModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!monthModal || !monthModal.draft.name.trim()) return;
    const cleaned: MonthTemplate = {
      ...monthModal.draft,
      name: monthModal.draft.name.trim(),
      description: monthModal.draft.description.trim() || 'Template personalizado',
    };
    if (monthModal.mode === 'new' || monthModal.mode === 'view-builtin') {
      saveMonthTemplate({
        ...cleaned,
        id: `tpl-month-custom-${Date.now()}`,
      });
    } else {
      updateMonthTemplate(cleaned);
    }
    setMonthModal(null);
  };

  const addIncomeToMonthDraft = () => {
    if (!monthModal || !newIncDesc.trim()) return;
    const amount = Number(newIncAmt.replace(',', '.'));
    if (!Number.isFinite(amount) || amount <= 0) return;
    setMonthModal({
      ...monthModal,
      draft: {
        ...monthModal.draft,
        incomes: [
          ...monthModal.draft.incomes,
          {
            description: newIncDesc.trim(),
            category: newIncCat,
            amount,
            paymentMethod: 'Pix',
            status: 'PAGO',
            isPlanned: true,
          },
        ],
      },
    });
    setNewIncDesc('');
    setNewIncAmt('');
  };

  const addExpenseToMonthDraft = () => {
    if (!monthModal || !newExpDesc.trim()) return;
    const amount = Number(newExpAmt.replace(',', '.'));
    if (!Number.isFinite(amount) || amount <= 0) return;
    setMonthModal({
      ...monthModal,
      draft: {
        ...monthModal.draft,
        expenses: [
          ...monthModal.draft.expenses,
          {
            description: newExpDesc.trim(),
            category: newExpCat,
            amount,
            paymentMethod: 'Pix',
            status: 'PENDENTE',
            isPlanned: true,
            isFixed: true,
          },
        ],
      },
    });
    setNewExpDesc('');
    setNewExpAmt('');
  };

  const openWeekModal = (tpl: WeekTemplate | null, mode: 'new' | 'edit' | 'view-builtin') => {
    const draft: WeekTemplate = tpl
      ? {
          ...tpl,
          id: mode === 'new' ? `tpl-week-custom-${Date.now()}` : tpl.id,
          name: mode === 'new' ? `${tpl.name} (cópia)` : tpl.name,
          weeklyTasks: tpl.weeklyTasks.map((wt) => ({ ...wt })),
        }
      : {
          id: `tpl-week-custom-${Date.now()}`,
          name: '',
          description: '',
          weeklyTasks: [],
        };
    setWeekModal({ draft, mode });
  };

  const commitWeekModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!weekModal || !weekModal.draft.name.trim()) return;
    const cleaned: WeekTemplate = {
      ...weekModal.draft,
      name: weekModal.draft.name.trim(),
      description: weekModal.draft.description.trim() || 'Template semanal personalizado',
    };
    if (weekModal.mode === 'new' || weekModal.mode === 'view-builtin') {
      saveWeekTemplate({
        ...cleaned,
        id: `tpl-week-custom-${Date.now()}`,
      });
    } else {
      updateWeekTemplate(cleaned);
    }
    setWeekModal(null);
  };

  const addTaskToWeekDraft = () => {
    if (!weekModal || !newTaskTitle.trim()) return;
    const targetCount = Math.max(1, Math.min(20, Math.round(Number(newTaskTarget) || 1)));
    setWeekModal({
      ...weekModal,
      draft: {
        ...weekModal.draft,
        weeklyTasks: [
          ...weekModal.draft.weeklyTasks,
          {
            title: newTaskTitle.trim(),
            category: newTaskCat,
            targetCount,
            completedCount: 0,
            progressPercent: 0,
            isCompleted: false,
            priority: newTaskPriority,
          },
        ],
      },
    });
    setNewTaskTitle('');
    setNewTaskTarget('1');
  };

  const handleQuickSaveCurrent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickSaveName.trim()) return;
    if (tplTab === 'month') {
      saveCurrentMonthAsTemplate(quickSaveName);
    } else {
      saveCurrentWeekAsTemplate(quickSaveName);
    }
    setQuickSaveName('');
    setIsQuickSaving(false);
  };

  return (
    <div className="space-y-6">
      {/* 1. Formas de Pagamento Personalizadas */}
      <Card id="pagamentos">
        <CardHeader
          icon={<CreditCard />}
          title="Formas de pagamento"
          description="Adicione cartões, bancos ou benefícios próprios para usar nos lançamentos de /finances e no + Rápido."
        />
        <CardContent className="space-y-5">
          <div>
            <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Padrão do sistema
            </p>
            <div className="flex flex-wrap gap-1.5">
              {DEFAULT_PAYMENT_METHODS.map((pm) => (
                <Badge key={pm} tone="neutral">
                  {pm}
                </Badge>
              ))}
            </div>
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-4">
            <p className="mb-2.5 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Personalizadas ({customMethods.length})
            </p>

            {customMethods.length === 0 ? (
              <p className="mb-4 text-xs text-[var(--text-muted)]">
                Nenhuma forma personalizada ainda. Ex.: Nubank Ultravioleta, Sicoob Débito, Alelo Refeição.
              </p>
            ) : (
              <div className="mb-4 flex flex-wrap gap-2">
                {customMethods.map((item) => (
                  <div
                    key={item.id}
                    className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs"
                  >
                    <span className="font-medium text-[var(--text-primary)]">{item.name}</span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {PAYMENT_CATEGORY_LABELS[item.category]}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemovePaymentMethod(item.id)}
                      aria-label={`Remover ${item.name}`}
                      className="ml-0.5 cursor-pointer rounded p-0.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <form
              onSubmit={handleAddPaymentMethod}
              className="grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1fr)_200px_auto] sm:items-end"
            >
              <div>
                <label
                  htmlFor="custom-pm-name"
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Nome da forma de pagamento
                </label>
                <Input
                  id="custom-pm-name"
                  inputSize="sm"
                  type="text"
                  required
                  maxLength={48}
                  value={pmName}
                  onChange={(e) => {
                    setPmName(e.target.value);
                    if (pmError) setPmError(null);
                  }}
                  placeholder="Ex.: Nubank Ultravioleta, Alelo, Itaú…"
                />
              </div>

              <div>
                <label
                  htmlFor="custom-pm-cat"
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Tipo / Categoria
                </label>
                <Select
                  id="custom-pm-cat"
                  selectSize="sm"
                  value={pmCategory}
                  onChange={(e) => setPmCategory(e.target.value as PaymentMethod)}
                >
                  {DEFAULT_PAYMENT_METHODS.map((pm) => (
                    <option key={pm} value={pm}>
                      {PAYMENT_CATEGORY_LABELS[pm]}
                    </option>
                  ))}
                </Select>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="sm"
                className="w-full sm:w-auto"
                icon={<Plus className="h-3.5 w-3.5" />}
              >
                Adicionar
              </Button>
            </form>

            {pmError && (
              <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{pmError}</p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* 2. Templates de Mês e Semana */}
      <Card id="templates">
        <CardHeader
          icon={<LayoutTemplate />}
          title="Templates de Mês e Semana"
          description="Visualize ou edite todos os itens internos em modal, ative/desative templates e exclua modelos personalizados."
        />
        <CardContent className="space-y-4">
          <Tabs
            value={tplTab}
            onValueChange={(v) => {
              setTplTab(v as 'month' | 'week');
              setIsQuickSaving(false);
            }}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <TabsList aria-label="Tipo de template">
                <TabsTrigger value="month">
                  Templates de Mês ({monthTemplates.length})
                </TabsTrigger>
                <TabsTrigger value="week">
                  Templates de Semana ({weekTemplates.length})
                </TabsTrigger>
              </TabsList>

              <div className="flex flex-wrap items-center gap-2">
                {isQuickSaving ? (
                  <form onSubmit={handleQuickSaveCurrent} className="flex flex-wrap items-center gap-2">
                    <Input
                      inputSize="sm"
                      type="text"
                      required
                      autoFocus
                      value={quickSaveName}
                      onChange={(e) => setQuickSaveName(e.target.value)}
                      placeholder={
                        tplTab === 'month' ? 'Nome do template mensal…' : 'Nome do template semanal…'
                      }
                      className="w-48"
                    />
                    <Button type="submit" variant="success" size="sm" icon={<Check className="h-3.5 w-3.5" />}>
                      Salvar
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Cancelar"
                      onClick={() => setIsQuickSaving(false)}
                      icon={<X className="h-3.5 w-3.5" />}
                    />
                  </form>
                ) : (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setIsQuickSaving(true)}
                      icon={<BookmarkPlus className="h-3.5 w-3.5" />}
                    >
                      {tplTab === 'month' ? 'Salvar mês atual' : 'Salvar semana atual'}
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() =>
                        tplTab === 'month'
                          ? openMonthModal(null, 'new')
                          : openWeekModal(null, 'new')
                      }
                      icon={<Plus className="h-3.5 w-3.5" />}
                    >
                      Novo template
                    </Button>
                  </>
                )}
              </div>
            </div>

            {/* Aba: Templates de Mês */}
            <TabsContent value="month" className="space-y-3 pt-2">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {monthTemplates.map((tpl) => {
                  const isBuiltin = BUILTIN_MONTH_IDS.has(tpl.id);
                  const isEnabled = !disabledSet.has(tpl.id);
                  return (
                    <div
                      key={tpl.id}
                      className={cn(
                        'flex flex-col justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 transition-opacity',
                        !isEnabled && 'opacity-65',
                      )}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                                {tpl.name}
                              </p>
                              <Badge tone={isBuiltin ? 'neutral' : 'cyan'}>
                                {isBuiltin ? 'Padrão' : 'Personalizado'}
                              </Badge>
                              {!isEnabled && <Badge tone="amber">Desabilitado</Badge>}
                            </div>
                            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                              {tpl.description}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <span className="hidden text-[11px] text-[var(--text-muted)] sm:inline">
                              {isEnabled ? 'Ativo' : 'Off'}
                            </span>
                            <Switch
                              checked={isEnabled}
                              onCheckedChange={(v) => toggleTemplateEnabled(tpl.id, v)}
                              label={`Habilitar template ${tpl.name}`}
                            />
                          </div>
                        </div>

                        <p className="pt-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                          {tpl.incomes.length}{' '}
                          {tpl.incomes.length === 1 ? 'entrada' : 'entradas'} ·{' '}
                          {tpl.expenses.length}{' '}
                          {tpl.expenses.length === 1 ? 'saída' : 'saídas'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border-subtle)] pt-3">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={!isEnabled}
                          onClick={() => applyMonthTemplate(tpl.id, 'merge')}
                          icon={<Play className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />}
                        >
                          Aplicar
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            openMonthModal(tpl, isBuiltin ? 'view-builtin' : 'edit')
                          }
                          icon={
                            isBuiltin ? (
                              <Eye className="h-3.5 w-3.5" />
                            ) : (
                              <Pencil className="h-3.5 w-3.5" />
                            )
                          }
                        >
                          {isBuiltin ? 'Ver itens' : 'Ver / Editar'}
                        </Button>
                        {isBuiltin ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openMonthModal(tpl, 'new')}
                            icon={<Copy className="h-3.5 w-3.5" />}
                          >
                            Duplicar
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Excluir template ${tpl.name}`}
                            onClick={() => deleteMonthTemplate(tpl.id)}
                            className="ml-auto text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                            icon={<Trash2 className="h-3.5 w-3.5" />}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </TabsContent>

            {/* Aba: Templates de Semana */}
            <TabsContent value="week" className="space-y-3 pt-2">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {weekTemplates.map((tpl) => {
                  const isBuiltin = BUILTIN_WEEK_IDS.has(tpl.id);
                  const isEnabled = !disabledSet.has(tpl.id);
                  return (
                    <div
                      key={tpl.id}
                      className={cn(
                        'flex flex-col justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 transition-opacity',
                        !isEnabled && 'opacity-65',
                      )}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                                {tpl.name}
                              </p>
                              <Badge tone={isBuiltin ? 'neutral' : 'cyan'}>
                                {isBuiltin ? 'Padrão' : 'Personalizado'}
                              </Badge>
                              {!isEnabled && <Badge tone="amber">Desabilitado</Badge>}
                            </div>
                            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                              {tpl.description}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <span className="hidden text-[11px] text-[var(--text-muted)] sm:inline">
                              {isEnabled ? 'Ativo' : 'Off'}
                            </span>
                            <Switch
                              checked={isEnabled}
                              onCheckedChange={(v) => toggleTemplateEnabled(tpl.id, v)}
                              label={`Habilitar template ${tpl.name}`}
                            />
                          </div>
                        </div>

                        <p className="pt-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                          {tpl.weeklyTasks.length}{' '}
                          {tpl.weeklyTasks.length === 1 ? 'tarefa semanal' : 'tarefas semanais'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border-subtle)] pt-3">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={!isEnabled}
                          onClick={() => applyWeekTemplate(tpl.id)}
                          icon={<Play className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />}
                        >
                          Aplicar
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            openWeekModal(tpl, isBuiltin ? 'view-builtin' : 'edit')
                          }
                          icon={
                            isBuiltin ? (
                              <Eye className="h-3.5 w-3.5" />
                            ) : (
                              <Pencil className="h-3.5 w-3.5" />
                            )
                          }
                        >
                          {isBuiltin ? 'Ver itens' : 'Ver / Editar'}
                        </Button>
                        {isBuiltin ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openWeekModal(tpl, 'new')}
                            icon={<Copy className="h-3.5 w-3.5" />}
                          >
                            Duplicar
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Excluir template ${tpl.name}`}
                            onClick={() => deleteWeekTemplate(tpl.id)}
                            className="ml-auto text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                            icon={<Trash2 className="h-3.5 w-3.5" />}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Modal de Visualização / Edição de Template de Mês */}
      {monthModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            onKeyDown={(e) => {
              if (e.key === 'Escape') setMonthModal(null);
            }}
          >
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
              onClick={() => setMonthModal(null)}
              aria-hidden="true"
            />
            <form
              onSubmit={commitMonthModal}
              role="dialog"
              aria-modal="true"
              aria-label="Editar template de mês"
              className="relative z-10 flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
            >
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-6 py-4">
                <div>
                  <h3 className="text-base font-semibold text-[var(--text-primary)]">
                    {monthModal.mode === 'new'
                      ? 'Novo template de mês'
                      : monthModal.mode === 'view-builtin'
                        ? `Itens do template: ${monthModal.draft.name}`
                        : `Editar template: ${monthModal.draft.name}`}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    {monthModal.mode === 'view-builtin'
                      ? 'Template padrão: ajuste qualquer item e salve como uma cópia personalizada.'
                      : 'Adicione, edite ou remova entradas e saídas deste modelo.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMonthModal(null)}
                  aria-label="Fechar modal"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                      Nome do template
                    </label>
                    <Input
                      inputSize="sm"
                      type="text"
                      required
                      value={monthModal.draft.name}
                      onChange={(e) =>
                        setMonthModal({
                          ...monthModal,
                          draft: { ...monthModal.draft, name: e.target.value },
                        })
                      }
                      placeholder="Ex.: Mês Enxuto, Mês com 13º…"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                      Descrição curta
                    </label>
                    <Input
                      inputSize="sm"
                      type="text"
                      value={monthModal.draft.description}
                      onChange={(e) =>
                        setMonthModal({
                          ...monthModal,
                          draft: { ...monthModal.draft, description: e.target.value },
                        })
                      }
                      placeholder="Opcional"
                    />
                  </div>
                </div>

                {/* Entradas */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    Entradas ({monthModal.draft.incomes.length})
                  </p>
                  {monthModal.draft.incomes.map((inc, idx) => (
                    <div
                      key={`m-inc-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-2 text-xs"
                    >
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        {inc.description}{' '}
                        <span className="text-[var(--text-muted)]">· {inc.category}</span>
                      </span>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                          {formatBRL(inc.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setMonthModal({
                              ...monthModal,
                              draft: {
                                ...monthModal.draft,
                                incomes: monthModal.draft.incomes.filter((_, i) => i !== idx),
                              },
                            })
                          }
                          aria-label={`Remover entrada ${inc.description}`}
                          className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_130px_110px_auto]">
                    <Input
                      inputSize="sm"
                      type="text"
                      value={newIncDesc}
                      onChange={(e) => setNewIncDesc(e.target.value)}
                      placeholder="Nova entrada…"
                    />
                    <Select
                      selectSize="sm"
                      value={newIncCat}
                      onChange={(e) => setNewIncCat(e.target.value as IncomeCategory)}
                    >
                      {INCOME_CATS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </Select>
                    <Input
                      inputSize="sm"
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={newIncAmt}
                      onChange={(e) => setNewIncAmt(e.target.value)}
                      placeholder="Valor"
                      className="font-mono"
                    />
                    <Button type="button" variant="secondary" size="sm" onClick={addIncomeToMonthDraft}>
                      + Entrada
                    </Button>
                  </div>
                </div>

                {/* Saídas */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                    Saídas ({monthModal.draft.expenses.length})
                  </p>
                  {monthModal.draft.expenses.map((exp, idx) => (
                    <div
                      key={`m-exp-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-2 text-xs"
                    >
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        {exp.description}{' '}
                        <span className="text-[var(--text-muted)]">· {exp.category}</span>
                      </span>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-mono font-semibold text-[var(--text-primary)]">
                          {formatBRL(exp.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setMonthModal({
                              ...monthModal,
                              draft: {
                                ...monthModal.draft,
                                expenses: monthModal.draft.expenses.filter((_, i) => i !== idx),
                              },
                            })
                          }
                          aria-label={`Remover saída ${exp.description}`}
                          className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_150px_110px_auto]">
                    <Input
                      inputSize="sm"
                      type="text"
                      value={newExpDesc}
                      onChange={(e) => setNewExpDesc(e.target.value)}
                      placeholder="Nova saída…"
                    />
                    <Select
                      selectSize="sm"
                      value={newExpCat}
                      onChange={(e) => setNewExpCat(e.target.value as ExpenseCategory)}
                    >
                      {EXPENSE_CATS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </Select>
                    <Input
                      inputSize="sm"
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={newExpAmt}
                      onChange={(e) => setNewExpAmt(e.target.value)}
                      placeholder="Valor"
                      className="font-mono"
                    />
                    <Button type="button" variant="secondary" size="sm" onClick={addExpenseToMonthDraft}>
                      + Saída
                    </Button>
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-6 py-4">
                {monthModal.mode === 'edit' ? (
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      deleteMonthTemplate(monthModal.draft.id);
                      setMonthModal(null);
                    }}
                    icon={<Trash2 className="h-3.5 w-3.5" />}
                  >
                    Excluir template
                  </Button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setMonthModal(null)}>
                    Fechar
                  </Button>
                  <Button type="submit" variant="primary" size="sm" icon={<Check className="h-3.5 w-3.5" />}>
                    {monthModal.mode === 'view-builtin'
                      ? 'Salvar como cópia personalizada'
                      : 'Salvar alterações'}
                  </Button>
                </div>
              </div>
            </form>
          </div>,
          document.body,
        )}

      {/* Modal de Visualização / Edição de Template de Semana */}
      {weekModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            onKeyDown={(e) => {
              if (e.key === 'Escape') setWeekModal(null);
            }}
          >
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
              onClick={() => setWeekModal(null)}
              aria-hidden="true"
            />
            <form
              onSubmit={commitWeekModal}
              role="dialog"
              aria-modal="true"
              aria-label="Editar template de semana"
              className="relative z-10 flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
            >
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-6 py-4">
                <div>
                  <h3 className="text-base font-semibold text-[var(--text-primary)]">
                    {weekModal.mode === 'new'
                      ? 'Novo template de semana'
                      : weekModal.mode === 'view-builtin'
                        ? `Itens do template: ${weekModal.draft.name}`
                        : `Editar template: ${weekModal.draft.name}`}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    {weekModal.mode === 'view-builtin'
                      ? 'Template padrão: personalize as tarefas e salve como uma cópia própria.'
                      : 'Gerencie todas as tarefas semanais deste modelo.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setWeekModal(null)}
                  aria-label="Fechar modal"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                      Nome do template
                    </label>
                    <Input
                      inputSize="sm"
                      type="text"
                      required
                      value={weekModal.draft.name}
                      onChange={(e) =>
                        setWeekModal({
                          ...weekModal,
                          draft: { ...weekModal.draft, name: e.target.value },
                        })
                      }
                      placeholder="Ex.: Semana de Provas, Sprint Foco…"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                      Descrição curta
                    </label>
                    <Input
                      inputSize="sm"
                      type="text"
                      value={weekModal.draft.description}
                      onChange={(e) =>
                        setWeekModal({
                          ...weekModal,
                          draft: { ...weekModal.draft, description: e.target.value },
                        })
                      }
                      placeholder="Opcional"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    Tarefas semanais ({weekModal.draft.weeklyTasks.length})
                  </p>
                  {weekModal.draft.weeklyTasks.map((wt, idx) => (
                    <div
                      key={`m-wt-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-2 text-xs"
                    >
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        {wt.title}{' '}
                        <span className="text-[var(--text-muted)]">
                          · {wt.targetCount}x · {wt.priority}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setWeekModal({
                            ...weekModal,
                            draft: {
                              ...weekModal.draft,
                              weeklyTasks: weekModal.draft.weeklyTasks.filter((_, i) => i !== idx),
                            },
                          })
                        }
                        aria-label={`Remover tarefa ${wt.title}`}
                        className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_140px_70px_100px_auto]">
                    <Input
                      inputSize="sm"
                      type="text"
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      placeholder="Nova tarefa semanal…"
                    />
                    <Select
                      selectSize="sm"
                      value={newTaskCat}
                      onChange={(e) => setNewTaskCat(e.target.value as RoutineCategoryId)}
                    >
                      {ROUTINE_CATS.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </Select>
                    <Input
                      inputSize="sm"
                      type="number"
                      min="1"
                      max="20"
                      value={newTaskTarget}
                      onChange={(e) => setNewTaskTarget(e.target.value)}
                      aria-label="Meta de repetições"
                      className="font-mono"
                    />
                    <Select
                      selectSize="sm"
                      value={newTaskPriority}
                      onChange={(e) => setNewTaskPriority(e.target.value as GoalPriority)}
                    >
                      <option value="ALTA">Alta</option>
                      <option value="MEDIA">Média</option>
                      <option value="BAIXA">Baixa</option>
                    </Select>
                    <Button type="button" variant="secondary" size="sm" onClick={addTaskToWeekDraft}>
                      + Tarefa
                    </Button>
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-6 py-4">
                {weekModal.mode === 'edit' ? (
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      deleteWeekTemplate(weekModal.draft.id);
                      setWeekModal(null);
                    }}
                    icon={<Trash2 className="h-3.5 w-3.5" />}
                  >
                    Excluir template
                  </Button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setWeekModal(null)}>
                    Fechar
                  </Button>
                  <Button type="submit" variant="primary" size="sm" icon={<Check className="h-3.5 w-3.5" />}>
                    {weekModal.mode === 'view-builtin'
                      ? 'Salvar como cópia personalizada'
                      : 'Salvar alterações'}
                  </Button>
                </div>
              </div>
            </form>
          </div>,
          document.body,
        )}
    </div>
  );
}
