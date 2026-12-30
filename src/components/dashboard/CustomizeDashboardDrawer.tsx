'use client';

import { ChartColumn, Eye, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/Button';
import { Switch } from '@/components/ui/Switch';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { useAnimatedPresence } from '@/lib/useAnimatedPresence';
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
    <div className="mt-2.5 flex flex-wrap gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={cn(
              'flex-1 min-w-[72px] cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors',
              active
                ? 'bg-[#111827] font-semibold text-white shadow-xs dark:bg-cyan-500 dark:text-slate-950'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
            )}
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
  const { accountProfile } = useLifeOs();
  const lang = accountProfile.language;
  const isEn = lang === 'en';
  const { shouldRender, isVisible } = useAnimatedPresence(isOpen, 220);

  const widgetMeta: {
    id: DashboardWidgetId;
    title: string;
    description: string;
  }[] = [
    {
      id: 'annualEvolution',
      title: isEn ? 'Annual Evolution (Jan–Dec)' : 'Evolução Anual (Jan–Dez)',
      description: isEn
        ? 'Compare income, expenses, and net balance throughout the year.'
        : 'Comparativo de Entradas, Saídas e Sobra ao longo do ano.',
    },
    {
      id: 'budgetHealth',
      title: isEn ? 'Budget Health / Remaining' : 'Saúde do Orçamento',
      description: isEn
        ? 'Track how much of your monthly income is already committed.'
        : 'Acompanhe o quanto já foi comprometido da receita do mês.',
    },
    {
      id: 'paymentMethods',
      title: isEn ? 'Payment Methods' : 'Meios de Pagamento',
      description: isEn
        ? 'Breakdown across Debit, Credit, Benefits, and Pix.'
        : 'Distribuição entre Débito, Crédito, VR + VT e Pix / Outros.',
    },
    {
      id: 'categoryAllocation',
      title: isEn ? 'Category Allocation' : 'Alocação de Categorias',
      description: isEn
        ? 'Monthly spending grouped by category.'
        : 'Gastos do mês agrupados por categoria.',
    },
  ];

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!shouldRender || typeof document === 'undefined') return null;

  return createPortal(
    <div className={cn('fixed inset-0 z-50 flex justify-end', !isVisible && 'pointer-events-none')}>
      <div
        className={cn(
          'fixed inset-0 bg-slate-950/55 backdrop-blur-sm transition-opacity duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]',
          isVisible ? 'opacity-100' : 'opacity-0',
        )}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={t(lang, 'dashboard.customizeTitle')}
        className={cn(
          'relative z-10 flex h-dvh w-full max-w-md flex-col overflow-hidden border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl sm:rounded-l-2xl',
          'transition-transform duration-[220ms] ease-[cubic-bezier(0.16,1,0.3,1)]',
          isVisible ? 'translate-x-0' : 'translate-x-full',
        )}
      >
        {/* Cabeçalho */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-elevated)] text-[var(--text-primary)] ring-1 ring-[var(--border-subtle)]">
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
                {t(lang, 'dashboard.customizeTitle')}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {t(lang, 'dashboard.customizeSubtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(lang, 'common.close')}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Conteúdo rolável */}
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5">
          {/* Seção 1: Widgets Visíveis */}
          <section className="space-y-3">
            <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {isEn ? 'Visible widgets' : 'Widgets visíveis'}
            </h3>
            <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45">
              {widgetMeta.map((w) => {
                const enabled = config.widgets[w.id];
                return (
                  <div
                    key={w.id}
                    className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-[var(--bg-elevated)]/80"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--text-primary)]">
                        {w.title}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {w.description}
                      </p>
                    </div>
                    <Switch
                      checked={enabled}
                      onCheckedChange={() => onToggleWidget(w.id)}
                      label={w.title}
                    />
                  </div>
                );
              })}
            </div>
          </section>

          {/* Seção 2: Tipo de Gráfico */}
          <section className="space-y-3">
            <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <ChartColumn className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {isEn ? 'Chart style per widget' : 'Estilo de gráfico por visualização'}
            </h3>

            <div className="space-y-3">
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 p-3.5">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  {isEn ? 'Annual evolution (Jan–Dec)' : 'Evolução anual (Jan–Dez)'}
                </span>
                <SegmentedOption<AnnualEvolutionChartType>
                  value={config.chartTypes.annualEvolution}
                  options={[
                    { value: 'column', label: isEn ? 'Columns' : 'Colunas' },
                    { value: 'line', label: isEn ? 'Line' : 'Linhas' },
                    { value: 'area', label: isEn ? 'Area' : 'Área' },
                  ]}
                  onChange={(v) => onChangeChartType('annualEvolution', v)}
                />
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 p-3.5">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  {isEn ? 'Budget health' : 'Saúde do orçamento'}
                </span>
                <SegmentedOption<BudgetHealthChartType>
                  value={config.chartTypes.budgetHealth}
                  options={[
                    { value: 'donut', label: isEn ? 'Donut' : 'Rosca' },
                    { value: 'pie', label: isEn ? 'Pie' : 'Pizza' },
                    { value: 'radial', label: 'Radial' },
                    { value: 'bar', label: isEn ? 'Bar' : 'Barra' },
                    { value: 'kpi', label: 'KPI' },
                  ]}
                  onChange={(v) => onChangeChartType('budgetHealth', v)}
                />
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 p-3.5">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  {isEn ? 'Payment methods' : 'Meios de pagamento'}
                </span>
                <SegmentedOption<PaymentMethodsChartType>
                  value={config.chartTypes.paymentMethods}
                  options={[
                    { value: 'bar', label: isEn ? 'Bars' : 'Barras' },
                    { value: 'donut', label: isEn ? 'Donut' : 'Rosca' },
                    { value: 'pie', label: isEn ? 'Pie' : 'Pizza' },
                    { value: 'radial', label: 'Radial' },
                    { value: 'column', label: isEn ? 'Columns' : 'Colunas' },
                  ]}
                  onChange={(v) => onChangeChartType('paymentMethods', v)}
                />
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 p-3.5">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  {isEn ? 'Category allocation' : 'Alocação de categorias'}
                </span>
                <SegmentedOption<CategoryAllocationChartType>
                  value={config.chartTypes.categoryAllocation}
                  options={[
                    { value: 'donut', label: isEn ? 'Donut' : 'Rosca' },
                    { value: 'pie', label: isEn ? 'Pie' : 'Pizza' },
                    { value: 'radial', label: 'Radial' },
                    { value: 'bar', label: isEn ? 'Bars' : 'Barras' },
                    { value: 'column', label: isEn ? 'Columns' : 'Colunas' },
                  ]}
                  onChange={(v) => onChangeChartType('categoryAllocation', v)}
                />
              </div>
            </div>
          </section>

          {/* Seção 3: Restaurar padrão (com explicação clara) */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  {t(lang, 'common.restoreDefaults')}
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
                  {t(lang, 'dashboard.restoreDefaultsHint')}
                </p>
              </div>
              <Button
                variant="outline"
                size="xs"
                onClick={onResetLayout}
                title={t(lang, 'dashboard.restoreDefaultsHint')}
                icon={<RotateCcw className="h-3 w-3" aria-hidden="true" />}
              >
                {isEn ? 'Restore' : 'Restaurar'}
              </Button>
            </div>
          </section>
        </div>

        {/* Rodapé */}
        <div className="flex shrink-0 items-center justify-end border-t border-[var(--border-subtle)] px-5 py-3.5">
          <Button variant="primary" size="sm" onClick={onClose}>
            {isEn ? 'Done' : 'Concluir'}
          </Button>
        </div>
      </aside>
    </div>,
    document.body,
  );
}
