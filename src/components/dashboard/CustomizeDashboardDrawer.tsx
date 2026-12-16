'use client';

import { ChartColumn, Eye, SlidersHorizontal, X } from 'lucide-react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import type {
  AnnualEvolutionChartType,
  BudgetHealthChartType,
  CategoryAllocationChartType,
  DashboardConfig,
  DashboardWidgetId,
  PaymentMethodsChartType,
} from '@/types/dashboard';

interface CustomizeDashboardDrawerProps {
  isOpen: boolean;
  config: DashboardConfig;
  onClose: () => void;
  onToggleWidget: (widgetId: DashboardWidgetId) => void;
  onChangeChartType: <K extends keyof DashboardConfig['chartTypes']>(
    key: K,
    value: DashboardConfig['chartTypes'][K],
  ) => void;
  onResetLayout: () => void;
}

const WIDGET_META: {
  id: DashboardWidgetId;
  title: string;
  description: string;
}[] = [
  {
    id: 'kpis',
    title: 'KPIs & Comparativo Mensal',
    description: 'Entradas, Saídas, Sobra, Reservas/Metas e variação vs. mês anterior.',
  },
  {
    id: 'budgetHealth',
    title: 'Restante para Gastar / Saúde do Orçamento',
    description: 'Acompanhe o quanto já foi comprometido da receita do mês.',
  },
  {
    id: 'paymentMethods',
    title: 'Tipo de Contas / Meios de Pagamento',
    description: 'Distribuição entre Débito, Crédito, VR + VT e Pix / Outros.',
  },
  {
    id: 'categoryAllocation',
    title: 'Alocação de Categorias',
    description: 'Gastos do mês agrupados por categoria.',
  },
  {
    id: 'annualEvolution',
    title: 'Evolução Anual (Jan–Dez)',
    description: 'Comparativo de Entradas, Saídas e Sobra ao longo do ano.',
  },
];

function SegmentedOption<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (next: T) => void;
}) {
  return (
    <div className="mt-2 grid grid-cols-3 gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] p-1">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
              active
                ? 'bg-cyan-500 text-slate-950 shadow-sm'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function CustomizeDashboardDrawer({
  isOpen,
  config,
  onClose,
  onToggleWidget,
  onChangeChartType,
  onResetLayout,
}: CustomizeDashboardDrawerProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Personalizar Dashboard"
        className="relative z-10 flex h-dvh w-full max-w-md flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
              Preferências do Painel
            </p>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
              <SlidersHorizontal className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              Personalizar Dashboard
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {/* Visibilidade dos Widgets */}
          <div className="space-y-3">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              <Eye className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              Widgets Visíveis
            </h3>
            <div className="space-y-2.5">
              {WIDGET_META.map((w) => {
                const enabled = config.widgets[w.id];
                return (
                  <label
                    key={w.id}
                    className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 transition-colors hover:border-[var(--border-subtle)]"
                  >
                    <div>
                      <span className="block text-sm font-medium text-[var(--text-primary)]">
                        {w.title}
                      </span>
                      <span className="mt-0.5 block text-xs text-[var(--text-secondary)]">
                        {w.description}
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={() => onToggleWidget(w.id)}
                      className="mt-1 h-4 w-4 rounded border-slate-600 bg-[var(--bg-subtle)] text-cyan-500 focus:ring-cyan-500"
                    />
                  </label>
                );
              })}
            </div>
          </div>

          {/* Tipos de Gráficos */}
          <div className="space-y-4">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              <ChartColumn className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              Tipo de Gráfico por Visualização
            </h3>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
              <span className="text-xs font-medium text-[var(--text-primary)]">
                Restante para gastar / Saúde do orçamento
              </span>
              <SegmentedOption<BudgetHealthChartType>
                value={config.chartTypes.budgetHealth}
                options={[
                  { value: 'donut', label: 'Rosca' },
                  { value: 'bar', label: 'Barra' },
                  { value: 'kpi', label: 'Cartão KPI' },
                ]}
                onChange={(v) => onChangeChartType('budgetHealth', v)}
              />
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
              <span className="text-xs font-medium text-[var(--text-primary)]">
                Tipo de contas / Meios de pagamento
              </span>
              <SegmentedOption<PaymentMethodsChartType>
                value={config.chartTypes.paymentMethods}
                options={[
                  { value: 'bar', label: 'Barras' },
                  { value: 'donut', label: 'Rosca' },
                  { value: 'column', label: 'Colunas' },
                ]}
                onChange={(v) => onChangeChartType('paymentMethods', v)}
              />
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
              <span className="text-xs font-medium text-[var(--text-primary)]">
                Alocação de categorias
              </span>
              <SegmentedOption<CategoryAllocationChartType>
                value={config.chartTypes.categoryAllocation}
                options={[
                  { value: 'donut', label: 'Rosca' },
                  { value: 'bar', label: 'Barras' },
                  { value: 'column', label: 'Colunas' },
                ]}
                onChange={(v) => onChangeChartType('categoryAllocation', v)}
              />
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
              <span className="text-xs font-medium text-[var(--text-primary)]">
                Evolução anual (Jan–Dez)
              </span>
              <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] p-1">
                {(
                  [
                    { value: 'column', label: 'Colunas' },
                    { value: 'line', label: 'Linhas' },
                  ] as { value: AnnualEvolutionChartType; label: string }[]
                ).map((opt) => {
                  const active = opt.value === config.chartTypes.annualEvolution;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        onChangeChartType('annualEvolution', opt.value)
                      }
                      className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-cyan-500 text-slate-950 shadow-sm'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-5 py-4">
          <button
            type="button"
            onClick={onResetLayout}
            className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300 transition-colors hover:bg-amber-500/20"
          >
            Restaurar layout padrão
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
          >
            Concluir
          </button>
        </div>
      </aside>
    </div>,
    document.body,
  );
}
