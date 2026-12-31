'use client';

import {
  Check,
  Monitor,
  Moon,
  Palette,
  Pencil,
  Plus,
  RotateCcw,
  Sun,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { createLocalId } from '@/lib/ids';
import {
  DEFAULT_CATEGORY_COLORS,
  DEFAULT_SERIES_COLORS,
  type AnnualEvolutionChartType,
  type BudgetHealthChartType,
  type CategoryAllocationChartType,
  type DashboardWidgetId,
  type PaymentMethodsChartType,
} from '@/types/dashboard';
import type { ExpenseCategory, IncomeCategory } from '@/types/finance';
import type { CustomFinanceCategory } from '@/types/performance';

const WIDGET_LABELS: { id: DashboardWidgetId; label: string; description: string }[] = [
  {
    id: 'budgetHealth',
    label: 'Saúde do Orçamento',
    description: 'Mostra quanto das entradas já foi comprometido no mês.',
  },
  {
    id: 'paymentMethods',
    label: 'Meios de Pagamento',
    description: 'Distribuição dos gastos entre Pix, Débito, Crédito e benefícios.',
  },
  {
    id: 'categoryAllocation',
    label: 'Alocação de Categorias',
    description: 'Principais categorias de saída no período selecionado.',
  },
  {
    id: 'annualEvolution',
    label: 'Evolução Anual (Jan–Dez)',
    description: 'Comparativo mensal de entradas, saídas e sobra no ano.',
  },
];

const EXPENSE_CATEGORIES = Object.keys(DEFAULT_CATEGORY_COLORS) as ExpenseCategory[];
const DEFAULT_INCOME_CATEGORIES: Array<{ name: IncomeCategory; color: string }> = [
  { name: 'Salário', color: '#10b981' },
  { name: 'Benefício', color: '#06b6d4' },
  { name: '13º Salário', color: '#14b8a6' },
  { name: 'Freelance', color: '#8b5cf6' },
  { name: 'Reembolso', color: '#f59e0b' },
  { name: 'Outros', color: '#64748b' },
];

function CircleColorPicker({
  value,
  onChange,
  label,
  size = 'md',
}: {
  value: string;
  onChange: (hex: string) => void;
  label: string;
  size?: 'sm' | 'md';
}) {
  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full ring-2 ring-[var(--border-subtle)] transition-transform hover:scale-105',
        size === 'sm' ? 'h-6 w-6' : 'h-7 w-7',
      )}
      style={{ backgroundColor: value }}
      title={`${label} (${value})`}
    >
      <input
        type="color"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </span>
  );
}

export default function ConfiguracoesAparenciaPage() {
  const {
    accountProfile,
    theme,
    setTheme,
    density,
    setDensity,
    dashboardConfig,
    performancePrefs,
    updatePerformancePrefs,
    toggleDashboardWidget,
    changeDashboardChartType,
    updateDashboardColors,
    resetDashboard,
  } = useLifeOs();

  const lang = accountProfile.language;
  const isEn = lang === 'en';
  const widgetLabels = isEn
    ? [
        {
          id: 'budgetHealth' as DashboardWidgetId,
          label: 'Budget Health',
          description: 'Shows how much of your income is committed this month.',
        },
        {
          id: 'paymentMethods' as DashboardWidgetId,
          label: 'Payment Methods',
          description: 'Spending breakdown across Pix, Debit, Credit, and benefits.',
        },
        {
          id: 'categoryAllocation' as DashboardWidgetId,
          label: 'Category Allocation',
          description: 'Top expense categories in the selected period.',
        },
        {
          id: 'annualEvolution' as DashboardWidgetId,
          label: 'Annual Evolution (Jan–Dec)',
          description: 'Monthly comparison of income, expenses, and surplus.',
        },
      ]
    : WIDGET_LABELS;
  const seriesColors = {
    ...DEFAULT_SERIES_COLORS,
    ...(dashboardConfig.seriesColors ?? {}),
  };

  /* -------------------- CRUD de Categorias Personalizadas -------------------- */
  const customCategories: CustomFinanceCategory[] = performancePrefs.customCategories ?? [];
  const [catTab, setCatTab] = useState<'EXPENSE' | 'INCOME'>('EXPENSE');
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState('#06b6d4');
  const [catError, setCatError] = useState<string | null>(null);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatColor, setEditCatColor] = useState('#06b6d4');

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCatName.trim();
    if (!trimmed) return;

    const existingNames = [
      ...(catTab === 'EXPENSE'
        ? EXPENSE_CATEGORIES
        : DEFAULT_INCOME_CATEGORIES.map((c) => c.name)),
      ...customCategories.filter((c) => c.kind === catTab).map((c) => c.name),
    ];
    if (existingNames.some((n) => n.toLowerCase() === trimmed.toLowerCase())) {
      setCatError('Já existe uma categoria com esse nome.');
      return;
    }

    const nextItem: CustomFinanceCategory = {
      id: createLocalId('cat'),
      name: trimmed.slice(0, 48),
      kind: catTab,
      color: newCatColor,
    };
    updatePerformancePrefs({ customCategories: [...customCategories, nextItem] });
    updateDashboardColors({ categoryColors: { [nextItem.name]: nextItem.color } });
    setNewCatName('');
    setCatError(null);
  };

  const startEditCategory = (cat: CustomFinanceCategory) => {
    setEditingCatId(cat.id);
    setEditCatName(cat.name);
    setEditCatColor(cat.color);
  };

  const saveEditCategory = (id: string) => {
    const trimmed = editCatName.trim();
    if (!trimmed) return;
    const next = customCategories.map((c) =>
      c.id === id ? { ...c, name: trimmed.slice(0, 48), color: editCatColor } : c,
    );
    updatePerformancePrefs({ customCategories: next });
    updateDashboardColors({ categoryColors: { [trimmed]: editCatColor } });
    setEditingCatId(null);
  };

  const deleteCustomCategory = (id: string) => {
    updatePerformancePrefs({
      customCategories: customCategories.filter((c) => c.id !== id),
    });
    if (editingCatId === id) setEditingCatId(null);
  };

  const customExpenseCats = customCategories.filter((c) => c.kind === 'EXPENSE');
  const customIncomeCats = customCategories.filter((c) => c.kind === 'INCOME');

  return (
    <div className="space-y-[var(--space-stack)] animate-fade-in">
      <Card>
        <CardHeader
          icon={<Palette />}
          title={t(lang, 'settings.tab.appearance')}
          description={
            isEn
              ? 'Customize theme, global workspace density, and how your charts are displayed.'
              : 'Personalize tema, densidade global do workspace e como os dados são exibidos.'
          }
          actions={
            <Button
              variant="outline"
              size="sm"
              onClick={resetDashboard}
              icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              {t(lang, 'common.restoreDefaults')}
            </Button>
          }
        />

        <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
          {/* Tema */}
          <div className="grid grid-cols-1 gap-3 px-[var(--space-card)] py-5 sm:grid-cols-[minmax(0,240px)_1fr] sm:items-center sm:gap-6">
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {isEn ? 'Interface theme' : 'Tema da interface'}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {isEn
                  ? 'Choose editorial Light, subtle Dark, or follow your system preference.'
                  : 'Escolha entre Claro editorial, Escuro discreto ou automático do sistema.'}
              </p>
            </div>
            <div className="grid max-w-md grid-cols-3 gap-2">
              {(
                [
                  { id: 'light', label: isEn ? 'Light' : 'Claro', Icon: Sun },
                  { id: 'dark', label: isEn ? 'Dark' : 'Escuro', Icon: Moon },
                  { id: 'system', label: isEn ? 'System' : 'Sistema', Icon: Monitor },
                ] as const
              ).map((item) => {
                const active = theme === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTheme(item.id)}
                    className={cn(
                      'flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors',
                      active
                        ? 'border-[#111827] bg-[#111827] text-white dark:border-cyan-500 dark:bg-cyan-500 dark:text-slate-950'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <item.Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Densidade global */}
          <div className="grid grid-cols-1 gap-3 px-[var(--space-card)] py-5 sm:grid-cols-[minmax(0,240px)_1fr] sm:items-center sm:gap-6">
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {isEn ? 'Interface density' : 'Densidade da interface'}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {isEn
                  ? 'Globally adjusts card padding, table rows, and spacing.'
                  : 'Ajusta globalmente o padding de cards, tabelas, altura de linhas e espaçamentos.'}
              </p>
            </div>
            <div className="grid max-w-sm grid-cols-2 gap-2">
              {(
                [
                  { id: 'comfortable', label: isEn ? 'Comfortable' : 'Confortável' },
                  { id: 'compact', label: isEn ? 'Compact' : 'Compacto' },
                ] as const
              ).map((d) => {
                const active = density === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDensity(d.id)}
                    className={cn(
                      'flex h-10 cursor-pointer items-center justify-center rounded-xl border px-3 text-xs font-medium transition-colors',
                      active
                        ? 'border-[#111827] bg-[#111827] text-white dark:border-cyan-500 dark:bg-cyan-500 dark:text-slate-950'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader
          title={isEn ? 'Overview Widgets' : 'Widgets da Visão Geral'}
          description={
            isEn
              ? 'Show or hide the blocks displayed on your main dashboard.'
              : 'Ative ou oculte os blocos exibidos no painel principal.'
          }
        />
        <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
          {widgetLabels.map((w) => (
            <div
              key={w.id}
              className="flex items-center justify-between gap-4 px-[var(--space-card)] py-4"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--text-primary)]">{w.label}</p>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">{w.description}</p>
              </div>
              <Switch
                checked={dashboardConfig.widgets[w.id]}
                onCheckedChange={() => toggleDashboardWidget(w.id)}
                label={w.label}
              />
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader
          title="Gráficos padrão"
          description="Escolha o formato inicial de cada visualização (rosca, pizza, radial, barras, colunas, linhas ou área)."
        />
        <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
          <div className="grid grid-cols-1 gap-2 px-[var(--space-card)] py-4 sm:grid-cols-[minmax(0,240px)_1fr] sm:items-center sm:gap-6">
            <label htmlFor="chart-budget" className="text-sm font-medium text-[var(--text-primary)]">
              Saúde do orçamento
            </label>
            <div className="max-w-xs">
              <Select
                id="chart-budget"
                selectSize="sm"
                value={dashboardConfig.chartTypes.budgetHealth}
                onChange={(e) =>
                  changeDashboardChartType(
                    'budgetHealth',
                    e.target.value as BudgetHealthChartType,
                  )
                }
              >
                <option value="donut">Rosca</option>
                <option value="pie">Pizza</option>
                <option value="radial">Radial</option>
                <option value="bar">Barra</option>
                <option value="kpi">Cartão KPI</option>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 px-[var(--space-card)] py-4 sm:grid-cols-[minmax(0,240px)_1fr] sm:items-center sm:gap-6">
            <label htmlFor="chart-payments" className="text-sm font-medium text-[var(--text-primary)]">
              Meios de pagamento
            </label>
            <div className="max-w-xs">
              <Select
                id="chart-payments"
                selectSize="sm"
                value={dashboardConfig.chartTypes.paymentMethods}
                onChange={(e) =>
                  changeDashboardChartType(
                    'paymentMethods',
                    e.target.value as PaymentMethodsChartType,
                  )
                }
              >
                <option value="bar">Barras horizontais</option>
                <option value="donut">Rosca</option>
                <option value="pie">Pizza</option>
                <option value="radial">Radial</option>
                <option value="column">Colunas</option>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 px-[var(--space-card)] py-4 sm:grid-cols-[minmax(0,240px)_1fr] sm:items-center sm:gap-6">
            <label htmlFor="chart-categories" className="text-sm font-medium text-[var(--text-primary)]">
              Alocação por categorias
            </label>
            <div className="max-w-xs">
              <Select
                id="chart-categories"
                selectSize="sm"
                value={dashboardConfig.chartTypes.categoryAllocation}
                onChange={(e) =>
                  changeDashboardChartType(
                    'categoryAllocation',
                    e.target.value as CategoryAllocationChartType,
                  )
                }
              >
                <option value="donut">Rosca</option>
                <option value="pie">Pizza</option>
                <option value="radial">Radial</option>
                <option value="bar">Barras horizontais</option>
                <option value="column">Colunas</option>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 px-[var(--space-card)] py-4 sm:grid-cols-[minmax(0,240px)_1fr] sm:items-center sm:gap-6">
            <label htmlFor="chart-annual" className="text-sm font-medium text-[var(--text-primary)]">
              Evolução anual (Jan–Dez)
            </label>
            <div className="max-w-xs">
              <Select
                id="chart-annual"
                selectSize="sm"
                value={dashboardConfig.chartTypes.annualEvolution}
                onChange={(e) =>
                  changeDashboardChartType(
                    'annualEvolution',
                    e.target.value as AnnualEvolutionChartType,
                  )
                }
              >
                <option value="column">Colunas</option>
                <option value="line">Linhas</option>
                <option value="area">Área</option>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Cores de séries e CRUD completo de categorias de despesas e receitas */}
      <Card>
        <CardHeader
          title="Cores de séries e categorias dos gráficos"
          description="Personalize a paleta circular das séries principais e gerencie suas categorias de despesas e receitas."
          actions={
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                updateDashboardColors({
                  seriesColors: { ...DEFAULT_SERIES_COLORS },
                  categoryColors: { ...DEFAULT_CATEGORY_COLORS },
                })
              }
              icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Resetar cores
            </Button>
          }
        />

        <CardContent className="space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Séries principais (Evolução anual e Orçamento)
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {(
                [
                  { key: 'incomes', label: 'Entradas' },
                  { key: 'expenses', label: 'Saídas' },
                  { key: 'surplus', label: 'Sobra / Livre' },
                ] as const
              ).map((series) => (
                <div
                  key={series.key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-3.5 py-2.5"
                >
                  <span className="text-xs font-medium text-[var(--text-primary)]">
                    {series.label}
                  </span>
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-[11px] uppercase text-[var(--text-muted)]">
                      {seriesColors[series.key]}
                    </span>
                    <CircleColorPicker
                      value={seriesColors[series.key]}
                      label={`Cor de ${series.label}`}
                      onChange={(hex) =>
                        updateDashboardColors({
                          seriesColors: { [series.key]: hex },
                        })
                      }
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4 border-t border-[var(--border-subtle)] pt-5">
            <Tabs
              value={catTab}
              onValueChange={(v) => {
                setCatTab(v as 'EXPENSE' | 'INCOME');
                setCatError(null);
              }}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <TabsList aria-label="Tipo de categoria">
                  <TabsTrigger value="EXPENSE">
                    Despesas ({EXPENSE_CATEGORIES.length + customExpenseCats.length})
                  </TabsTrigger>
                  <TabsTrigger value="INCOME">
                    Receitas ({DEFAULT_INCOME_CATEGORIES.length + customIncomeCats.length})
                  </TabsTrigger>
                </TabsList>
              </div>

              {/* Formulário para criar nova categoria */}
              <form
                onSubmit={handleAddCategory}
                className="mt-4 flex flex-col gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <CircleColorPicker
                    value={newCatColor}
                    onChange={setNewCatColor}
                    label="Cor da nova categoria"
                  />
                  <Input
                    inputSize="sm"
                    type="text"
                    required
                    maxLength={48}
                    value={newCatName}
                    onChange={(e) => {
                      setNewCatName(e.target.value);
                      if (catError) setCatError(null);
                    }}
                    placeholder={
                      catTab === 'EXPENSE'
                        ? 'Nova categoria de despesa (ex.: Pets, Cursos, Viagens)…'
                        : 'Nova categoria de receita (ex.: Dividendos, Consultoria)…'
                    }
                  />
                </div>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  className="w-full shrink-0 sm:w-auto"
                  icon={<Plus className="h-3.5 w-3.5" />}
                >
                  Adicionar categoria
                </Button>
              </form>

              {catError && (
                <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{catError}</p>
              )}

              {/* Aba Despesas */}
              <TabsContent value="EXPENSE" className="space-y-4 pt-2">
                {customExpenseCats.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Suas categorias personalizadas
                    </p>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {customExpenseCats.map((cat) => {
                        const isEditing = editingCatId === cat.id;
                        return (
                          <div
                            key={cat.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-cyan-500/25 bg-[var(--bg-surface)] px-3 py-2"
                          >
                            {isEditing ? (
                              <div className="flex min-w-0 flex-1 items-center gap-2">
                                <CircleColorPicker
                                  size="sm"
                                  value={editCatColor}
                                  onChange={setEditCatColor}
                                  label={`Cor de ${cat.name}`}
                                />
                                <Input
                                  inputSize="sm"
                                  value={editCatName}
                                  onChange={(e) => setEditCatName(e.target.value)}
                                  className="h-8"
                                />
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label="Salvar categoria"
                                  onClick={() => saveEditCategory(cat.id)}
                                  icon={<Check className="h-3.5 w-3.5 text-emerald-600" />}
                                />
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label="Cancelar"
                                  onClick={() => setEditingCatId(null)}
                                  icon={<X className="h-3.5 w-3.5" />}
                                />
                              </div>
                            ) : (
                              <>
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <CircleColorPicker
                                    size="sm"
                                    value={cat.color}
                                    label={`Cor da categoria ${cat.name}`}
                                    onChange={(hex) => {
                                      updatePerformancePrefs({
                                        customCategories: customCategories.map((c) =>
                                          c.id === cat.id ? { ...c, color: hex } : c,
                                        ),
                                      });
                                      updateDashboardColors({
                                        categoryColors: { [cat.name]: hex },
                                      });
                                    }}
                                  />
                                  <span className="truncate text-xs font-medium text-[var(--text-primary)]">
                                    {cat.name}
                                  </span>
                                </div>
                                <div className="flex shrink-0 items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => startEditCategory(cat)}
                                    aria-label={`Editar ${cat.name}`}
                                    className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => deleteCustomCategory(cat.id)}
                                    aria-label={`Excluir ${cat.name}`}
                                    className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Categorias padrão de despesas
                  </p>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {EXPENSE_CATEGORIES.map((category) => {
                      const color =
                        dashboardConfig.categoryColors?.[category] ??
                        DEFAULT_CATEGORY_COLORS[category];
                      return (
                        <div
                          key={category}
                          className="flex items-center justify-between gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-2"
                        >
                          <span className="truncate text-xs font-medium text-[var(--text-primary)]">
                            {category}
                          </span>
                          <CircleColorPicker
                            size="sm"
                            value={color}
                            label={`Cor da categoria ${category}`}
                            onChange={(hex) =>
                              updateDashboardColors({
                                categoryColors: { [category]: hex },
                              })
                            }
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </TabsContent>

              {/* Aba Receitas */}
              <TabsContent value="INCOME" className="space-y-4 pt-2">
                {customIncomeCats.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Suas categorias personalizadas
                    </p>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {customIncomeCats.map((cat) => {
                        const isEditing = editingCatId === cat.id;
                        return (
                          <div
                            key={cat.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-[var(--bg-surface)] px-3 py-2"
                          >
                            {isEditing ? (
                              <div className="flex min-w-0 flex-1 items-center gap-2">
                                <CircleColorPicker
                                  size="sm"
                                  value={editCatColor}
                                  onChange={setEditCatColor}
                                  label={`Cor de ${cat.name}`}
                                />
                                <Input
                                  inputSize="sm"
                                  value={editCatName}
                                  onChange={(e) => setEditCatName(e.target.value)}
                                  className="h-8"
                                />
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label="Salvar categoria"
                                  onClick={() => saveEditCategory(cat.id)}
                                  icon={<Check className="h-3.5 w-3.5 text-emerald-600" />}
                                />
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label="Cancelar"
                                  onClick={() => setEditingCatId(null)}
                                  icon={<X className="h-3.5 w-3.5" />}
                                />
                              </div>
                            ) : (
                              <>
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <CircleColorPicker
                                    size="sm"
                                    value={cat.color}
                                    label={`Cor da categoria ${cat.name}`}
                                    onChange={(hex) => {
                                      updatePerformancePrefs({
                                        customCategories: customCategories.map((c) =>
                                          c.id === cat.id ? { ...c, color: hex } : c,
                                        ),
                                      });
                                      updateDashboardColors({
                                        categoryColors: { [cat.name]: hex },
                                      });
                                    }}
                                  />
                                  <span className="truncate text-xs font-medium text-[var(--text-primary)]">
                                    {cat.name}
                                  </span>
                                </div>
                                <div className="flex shrink-0 items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => startEditCategory(cat)}
                                    aria-label={`Editar ${cat.name}`}
                                    className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => deleteCustomCategory(cat.id)}
                                    aria-label={`Excluir ${cat.name}`}
                                    className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Categorias padrão de receitas
                  </p>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {DEFAULT_INCOME_CATEGORIES.map((item) => {
                      const color =
                        dashboardConfig.categoryColors?.[item.name] ?? item.color;
                      return (
                        <div
                          key={item.name}
                          className="flex items-center justify-between gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-2"
                        >
                          <span className="flex items-center gap-2 truncate text-xs font-medium text-[var(--text-primary)]">
                            {item.name}
                            <Badge tone="neutral" className="text-[10px]">
                              Padrão
                            </Badge>
                          </span>
                          <CircleColorPicker
                            size="sm"
                            value={color}
                            label={`Cor da categoria ${item.name}`}
                            onChange={(hex) =>
                              updateDashboardColors({
                                categoryColors: { [item.name]: hex },
                              })
                            }
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </TabsContent>
            </Tabs>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
