'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import { useLifeOs } from '@/context/LifeOsContext';
import type {
  AnnualEvolutionChartType,
  BudgetHealthChartType,
  CategoryAllocationChartType,
  DashboardWidgetId,
  PaymentMethodsChartType,
} from '@/types/dashboard';

const WIDGET_LABELS: { id: DashboardWidgetId; label: string }[] = [
  { id: 'kpis', label: 'KPIs & Comparativo Mensal' },
  { id: 'budgetHealth', label: 'Saúde do Orçamento' },
  { id: 'paymentMethods', label: 'Meios de Pagamento' },
  { id: 'categoryAllocation', label: 'Alocação de Categorias' },
  { id: 'annualEvolution', label: 'Evolução Anual (Jan–Dez)' },
];

export default function ConfiguracoesAparenciaPage() {
  const {
    theme,
    setTheme,
    density,
    setDensity,
    dashboardConfig,
    toggleDashboardWidget,
    changeDashboardChartType,
    resetDashboard,
  } = useLifeOs();

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs space-y-5 animate-fade-in">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-base font-semibold text-[var(--text-primary)]">
            Aparência &amp; Dashboard
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Personalize tema, densidade das tabelas, widgets visíveis e gráficos padrão.
          </p>
        </div>
        <button
          type="button"
          onClick={resetDashboard}
          className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          Restaurar layout
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
          <span className="text-xs font-medium text-[var(--text-primary)]">
            Tema da Interface
          </span>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {(
              [
                { id: 'light', label: 'Claro', Icon: Sun },
                { id: 'dark', label: 'Escuro', Icon: Moon },
                { id: 'system', label: 'Sistema', Icon: Monitor },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTheme(t.id)}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  theme === t.id
                    ? 'bg-cyan-600 dark:bg-cyan-500 text-white dark:text-slate-950'
                    : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                }`}
              >
                <t.Icon className="mr-1.5 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
          <span className="text-xs font-medium text-[var(--text-primary)]">
            Densidade das Tabelas
          </span>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(
              [
                { id: 'comfortable', label: 'Confortável' },
                { id: 'compact', label: 'Compacta' },
              ] as const
            ).map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setDensity(d.id)}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  density === d.id
                    ? 'bg-cyan-600 dark:bg-cyan-500 text-white dark:text-slate-950'
                    : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
          <span className="text-xs font-medium text-[var(--text-primary)]">
            Widgets Visíveis
          </span>
          <div className="space-y-1.5 pt-1">
            {WIDGET_LABELS.map((w) => (
              <label
                key={w.id}
                className="flex cursor-pointer items-center justify-between text-xs text-[var(--text-secondary)]"
              >
                <span>{w.label}</span>
                <input
                  type="checkbox"
                  checked={dashboardConfig.widgets[w.id]}
                  onChange={() => toggleDashboardWidget(w.id)}
                  className="h-4 w-4 rounded border-slate-500 text-cyan-500"
                />
              </label>
            ))}
          </div>
        </div>

        <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs">
          <span className="block font-medium text-[var(--text-primary)]">
            Gráficos Padrão
          </span>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--text-muted)]">Orçamento</span>
              <select
                value={dashboardConfig.chartTypes.budgetHealth}
                onChange={(e) =>
                  changeDashboardChartType(
                    'budgetHealth',
                    e.target.value as BudgetHealthChartType,
                  )
                }
                className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <option value="donut">Rosca</option>
                <option value="bar">Barra</option>
                <option value="kpi">Cartão KPI</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] text-[var(--text-muted)]">Pagamentos</span>
              <select
                value={dashboardConfig.chartTypes.paymentMethods}
                onChange={(e) =>
                  changeDashboardChartType(
                    'paymentMethods',
                    e.target.value as PaymentMethodsChartType,
                  )
                }
                className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <option value="bar">Barras</option>
                <option value="donut">Rosca</option>
                <option value="column">Colunas</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] text-[var(--text-muted)]">Categorias</span>
              <select
                value={dashboardConfig.chartTypes.categoryAllocation}
                onChange={(e) =>
                  changeDashboardChartType(
                    'categoryAllocation',
                    e.target.value as CategoryAllocationChartType,
                  )
                }
                className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <option value="donut">Rosca</option>
                <option value="bar">Barras</option>
                <option value="column">Colunas</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] text-[var(--text-muted)]">Evolução Anual</span>
              <select
                value={dashboardConfig.chartTypes.annualEvolution}
                onChange={(e) =>
                  changeDashboardChartType(
                    'annualEvolution',
                    e.target.value as AnnualEvolutionChartType,
                  )
                }
                className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <option value="column">Colunas</option>
                <option value="line">Linhas</option>
              </select>
            </label>
          </div>
        </div>
      </div>
    </section>
  );
}
