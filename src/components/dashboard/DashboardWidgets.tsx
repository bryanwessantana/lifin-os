'use client';

import { ChartLine, ChartPie, CreditCard, HeartPulse } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import type {
  AnnualMonthPoint,
  BudgetHealth,
  CategoryAllocationItem,
  PaymentMethodSlice,
} from '@/lib/calculations';
import { cn } from '@/lib/cn';
import { formatBRL, formatPercent } from '@/lib/format';
import {
  DEFAULT_SERIES_COLORS,
  type AnnualEvolutionChartType,
  type BudgetHealthChartType,
  type CategoryAllocationChartType,
  type DashboardSeriesColors,
  type PaymentMethodsChartType,
} from '@/types/dashboard';
import type { MonthKey } from '@/types/finance';
import {
  AnnualMultiChart,
  ColumnChart,
  DonutChart,
  HorizontalBarChart,
  PieChart,
  RadialChart,
  type ChartDatum,
} from './ChartPrimitives';

function ChartModeTabs<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (next: T) => void;
  ariaLabel: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="inline-flex flex-wrap items-center gap-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1"
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              'cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors',
              active
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

interface BudgetHealthWidgetProps {
  health: BudgetHealth;
  chartType: BudgetHealthChartType;
  seriesColors?: Partial<DashboardSeriesColors>;
  onChangeChartType: (next: BudgetHealthChartType) => void;
  className?: string;
}

export function BudgetHealthWidget({
  health,
  chartType,
  seriesColors,
  onChangeChartType,
  className,
}: BudgetHealthWidgetProps) {
  const expenseColor = seriesColors?.expenses || DEFAULT_SERIES_COLORS.expenses;
  const surplusColor = seriesColors?.surplus || DEFAULT_SERIES_COLORS.surplus;

  const chartItems: ChartDatum[] = [
    {
      label: 'Gasto do Mês',
      value: health.totalExpenses,
      percent: health.spentPercent,
      color: health.isOverBudget ? '#f43f5e' : expenseColor,
    },
    {
      label: 'Restante Livre',
      value: Math.max(0, health.remainingToSpend),
      percent: health.remainingPercent,
      color: surplusColor,
    },
  ];

  const hasBudgetData = health.totalIncomes > 0 || health.totalExpenses > 0;

  return (
    <section
      className={cn(
        'flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-[var(--space-card)] shadow-[var(--shadow-card)]',
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
            <HeartPulse className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            Saúde do Orçamento
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Comprometimento das entradas no mês selecionado
          </p>
        </div>

        <ChartModeTabs<BudgetHealthChartType>
          ariaLabel="Modo de visualização da saúde do orçamento"
          value={chartType}
          options={[
            { value: 'donut', label: 'Rosca' },
            { value: 'pie', label: 'Pizza' },
            { value: 'radial', label: 'Radial' },
            { value: 'bar', label: 'Barra' },
            { value: 'kpi', label: 'KPI' },
          ]}
          onChange={onChangeChartType}
        />
      </div>

      <div className="mt-5">
        {!hasBudgetData ? (
          <EmptyState
            compact
            icon={<HeartPulse />}
            title="Sem movimentações neste mês"
            description="Adicione entradas ou despesas para acompanhar o comprometimento do seu orçamento."
          />
        ) : (
          <>
        {chartType === 'donut' && (
          <DonutChart
            items={chartItems}
            centerLabel={health.isOverBudget ? 'Excedido' : 'Restante'}
            centerValue={formatBRL(health.remainingToSpend)}
          />
        )}

        {chartType === 'pie' && <PieChart items={chartItems} />}

        {chartType === 'radial' && <RadialChart items={chartItems} />}

        {chartType === 'bar' && (
          <div className="space-y-4">
            <div className="flex items-end justify-between gap-3">
              <div>
                <span className="text-xs text-[var(--text-muted)]">Restante para gastar</span>
                <p
                  className={cn(
                    'mt-0.5 font-mono text-2xl font-semibold',
                    health.isOverBudget
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-[var(--text-primary)]',
                  )}
                >
                  {formatBRL(health.remainingToSpend)}
                </p>
              </div>
              <span className="font-mono text-xs font-medium text-[var(--text-secondary)]">
                {formatPercent(health.spentPercent)} utilizado
              </span>
            </div>

            <div className="h-3 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.min(100, health.spentPercent)}%`,
                  backgroundColor: health.isOverBudget ? '#f43f5e' : expenseColor,
                }}
              />
            </div>

            <div className="flex items-center justify-between text-xs text-[var(--text-muted)] tabular-nums">
              <span>Saídas: {formatBRL(health.totalExpenses)}</span>
              <span>Receitas: {formatBRL(health.totalIncomes)}</span>
            </div>
          </div>
        )}

        {chartType === 'kpi' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-[var(--bg-elevated)] p-4">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">
                Restante Livre
              </span>
              <p
                className={cn(
                  'mt-1 font-mono text-lg font-semibold',
                  health.isOverBudget
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-[var(--text-primary)]',
                )}
              >
                {formatBRL(health.remainingToSpend)}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--bg-elevated)] p-4">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">
                Comprometido
              </span>
              <p className="mt-1 font-mono text-lg font-semibold text-amber-600 dark:text-amber-400">
                {formatPercent(health.spentPercent)}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--bg-elevated)] p-4">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">
                Margem Livre
              </span>
              <p className="mt-1 font-mono text-lg font-semibold text-emerald-600 dark:text-emerald-400">
                {formatPercent(health.remainingPercent)}
              </p>
            </div>
          </div>
        )}
          </>
        )}
      </div>
    </section>
  );
}

interface PaymentMethodsWidgetProps {
  slices: PaymentMethodSlice[];
  totalExpenses: number;
  chartType: PaymentMethodsChartType;
  onChangeChartType: (next: PaymentMethodsChartType) => void;
  className?: string;
}

export function PaymentMethodsWidget({
  slices,
  totalExpenses,
  chartType,
  onChangeChartType,
  className,
}: PaymentMethodsWidgetProps) {
  const items: ChartDatum[] = slices.map((s) => ({
    label: s.label,
    value: s.amount,
    percent: s.percent,
    color: s.color,
  }));

  return (
    <section
      className={cn(
        'flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-[var(--space-card)] shadow-[var(--shadow-card)]',
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
            <CreditCard className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            Meios de Pagamento
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Débito, Crédito, VR + VT e Pix / Outros
          </p>
        </div>

        <ChartModeTabs<PaymentMethodsChartType>
          ariaLabel="Modo de visualização dos meios de pagamento"
          value={chartType}
          options={[
            { value: 'bar', label: 'Barras' },
            { value: 'donut', label: 'Rosca' },
            { value: 'pie', label: 'Pizza' },
            { value: 'radial', label: 'Radial' },
            { value: 'column', label: 'Colunas' },
          ]}
          onChange={onChangeChartType}
        />
      </div>

      <div className="mt-5">
        {totalExpenses <= 0 ? (
          <EmptyState
            compact
            icon={<CreditCard />}
            title="Sem gastos registrados neste mês"
            description="Lance despesas para visualizar a distribuição entre Débito, Crédito, VR/VT e Pix."
          />
        ) : (
          <>
            {chartType === 'bar' && <HorizontalBarChart items={items} />}
            {chartType === 'donut' && (
              <DonutChart
                items={items}
                centerLabel="Total Saídas"
                centerValue={formatBRL(totalExpenses)}
              />
            )}
            {chartType === 'pie' && <PieChart items={items} />}
            {chartType === 'radial' && <RadialChart items={items} />}
            {chartType === 'column' && <ColumnChart items={items} />}
          </>
        )}
      </div>
    </section>
  );
}

interface CategoryAllocationWidgetProps {
  categories: CategoryAllocationItem[];
  totalExpenses: number;
  chartType: CategoryAllocationChartType;
  onChangeChartType: (next: CategoryAllocationChartType) => void;
  className?: string;
}

export function CategoryAllocationWidget({
  categories,
  totalExpenses,
  chartType,
  onChangeChartType,
  className,
}: CategoryAllocationWidgetProps) {
  const topItems: ChartDatum[] = categories.slice(0, 7).map((c) => ({
    label: c.category,
    value: c.amount,
    percent: c.percent,
    color: c.color,
  }));

  return (
    <section
      className={cn(
        'flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-[var(--space-card)] shadow-[var(--shadow-card)]',
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
            <ChartPie className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            Alocação por Categorias
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Principais categorias de gasto no mês selecionado
          </p>
        </div>

        <ChartModeTabs<CategoryAllocationChartType>
          ariaLabel="Modo de visualização da alocação por categorias"
          value={chartType}
          options={[
            { value: 'donut', label: 'Rosca' },
            { value: 'pie', label: 'Pizza' },
            { value: 'radial', label: 'Radial' },
            { value: 'bar', label: 'Barras' },
            { value: 'column', label: 'Colunas' },
          ]}
          onChange={onChangeChartType}
        />
      </div>

      <div className="mt-5">
        {topItems.length === 0 ? (
          <EmptyState
            compact
            icon={<ChartPie />}
            title="Sem gastos por categoria neste mês"
            description="Registre suas despesas para identificar onde está concentrado o seu orçamento."
          />
        ) : (
          <>
            {chartType === 'donut' && (
              <DonutChart
                items={topItems}
                centerLabel="Gastos"
                centerValue={formatBRL(totalExpenses)}
              />
            )}
            {chartType === 'pie' && <PieChart items={topItems} />}
            {chartType === 'radial' && <RadialChart items={topItems} />}
            {chartType === 'bar' && <HorizontalBarChart items={topItems} />}
            {chartType === 'column' && <ColumnChart items={topItems} />}
          </>
        )}
      </div>
    </section>
  );
}

interface AnnualEvolutionWidgetProps {
  year: number;
  points: AnnualMonthPoint[];
  selectedMonthKey: MonthKey;
  chartType: AnnualEvolutionChartType;
  seriesColors?: Partial<DashboardSeriesColors>;
  onChangeChartType: (next: AnnualEvolutionChartType) => void;
  onSelectMonth: (monthKey: MonthKey) => void;
  className?: string;
}

export function AnnualEvolutionWidget({
  year,
  points,
  selectedMonthKey,
  chartType,
  seriesColors,
  onChangeChartType,
  onSelectMonth,
  className,
}: AnnualEvolutionWidgetProps) {
  return (
    <section
      className={cn(
        'flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-[var(--space-card)] shadow-[var(--shadow-card)]',
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
            <ChartLine className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            Evolução Anual ({year} · Jan–Dez)
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Comparativo de Entradas, Saídas e Sobra — clique em um mês para selecionar
          </p>
        </div>

        <ChartModeTabs<AnnualEvolutionChartType>
          ariaLabel="Modo de visualização da evolução anual"
          value={chartType}
          options={[
            { value: 'column', label: 'Colunas' },
            { value: 'line', label: 'Linhas' },
            { value: 'area', label: 'Área' },
          ]}
          onChange={onChangeChartType}
        />
      </div>

      <div className="mt-5">
        <AnnualMultiChart
          points={points}
          chartType={chartType}
          selectedMonthKey={selectedMonthKey}
          seriesColors={seriesColors}
          onSelectMonth={onSelectMonth}
        />
      </div>
    </section>
  );
}
