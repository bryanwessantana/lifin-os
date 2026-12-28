'use client';

import { Monitor, Moon, Palette, RotateCcw, Sun } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import {
  DEFAULT_CATEGORY_COLORS,
  DEFAULT_SERIES_COLORS,
  type AnnualEvolutionChartType,
  type BudgetHealthChartType,
  type CategoryAllocationChartType,
  type DashboardWidgetId,
  type PaymentMethodsChartType,
} from '@/types/dashboard';
import type { ExpenseCategory } from '@/types/finance';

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

export default function ConfiguracoesAparenciaPage() {
  const {
    accountProfile,
    theme,
    setTheme,
    density,
    setDensity,
    dashboardConfig,
    toggleDashboardWidget,
    changeDashboardChartType,
    updateDashboardColors,
    resetDashboard,
  } = useLifeOs();

  const lang = accountProfile.language;
  const seriesColors = {
    ...DEFAULT_SERIES_COLORS,
    ...(dashboardConfig.seriesColors ?? {}),
  };

  return (
    <div className="space-y-[var(--space-stack)] animate-fade-in">
      <Card>
        <CardHeader
          icon={<Palette />}
          title={t(lang, 'settings.tab.appearance')}
          description="Personalize tema, densidade global do workspace e como os dados são exibidos."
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
              <p className="text-sm font-medium text-[var(--text-primary)]">Tema da interface</p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Escolha entre Claro editorial, Escuro discreto ou automático do sistema.
              </p>
            </div>
            <div className="grid max-w-md grid-cols-3 gap-2">
              {(
                [
                  { id: 'light', label: 'Claro', Icon: Sun },
                  { id: 'dark', label: 'Escuro', Icon: Moon },
                  { id: 'system', label: 'Sistema', Icon: Monitor },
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
                Densidade da interface
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Ajusta globalmente o padding de cards, tabelas, altura de linhas e espaçamentos.
              </p>
            </div>
            <div className="grid max-w-sm grid-cols-2 gap-2">
              {(
                [
                  { id: 'comfortable', label: 'Confortável' },
                  { id: 'compact', label: 'Compacto' },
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
          title="Widgets da Visão Geral"
          description="Ative ou oculte os blocos exibidos no painel principal."
        />
        <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
          {WIDGET_LABELS.map((w) => (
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

      {/* Cores das legendas/séries e categorias */}
      <Card>
        <CardHeader
          title="Cores de séries e categorias dos gráficos"
          description="Personalize a paleta das legendas de Entradas, Saídas, Sobra e de cada categoria de despesa."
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
                <label
                  key={series.key}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-3.5 py-2.5"
                >
                  <span className="text-xs font-medium text-[var(--text-primary)]">
                    {series.label}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="font-mono text-[11px] uppercase text-[var(--text-muted)]">
                      {seriesColors[series.key]}
                    </span>
                    <input
                      type="color"
                      aria-label={`Cor de ${series.label}`}
                      value={seriesColors[series.key]}
                      onChange={(e) =>
                        updateDashboardColors({
                          seriesColors: { [series.key]: e.target.value },
                        })
                      }
                      className="h-7 w-7 cursor-pointer rounded-md border-0 bg-transparent p-0"
                    />
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-3 border-t border-[var(--border-subtle)] pt-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Categorias de despesas
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {EXPENSE_CATEGORIES.map((category) => {
                const color =
                  dashboardConfig.categoryColors?.[category] ??
                  DEFAULT_CATEGORY_COLORS[category];
                return (
                  <label
                    key={category}
                    className="flex cursor-pointer items-center justify-between gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-2"
                  >
                    <span className="truncate text-xs font-medium text-[var(--text-primary)]">
                      {category}
                    </span>
                    <input
                      type="color"
                      aria-label={`Cor da categoria ${category}`}
                      value={color}
                      onChange={(e) =>
                        updateDashboardColors({
                          categoryColors: { [category]: e.target.value },
                        })
                      }
                      className="h-6 w-6 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
