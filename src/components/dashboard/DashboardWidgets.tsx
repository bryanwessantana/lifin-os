'use client';

import { ChartLine, ChartPie, CreditCard, HeartPulse } from 'lucide-react';
import type {
  AnnualMonthPoint,
  BudgetHealth,
  CategoryAllocationItem,
  GoalsSummaryForMonth,
  MonthlyComparison,
  PaymentMethodSlice,
} from '@/lib/calculations';
import { formatBRL, formatPercent, formatSignedBRL } from '@/lib/format';
import type {
  AnnualEvolutionChartType,
  BudgetHealthChartType,
  CategoryAllocationChartType,
  PaymentMethodsChartType,
} from '@/types/dashboard';
import type { MonthKey } from '@/types/finance';
import {
  AnnualMultiChart,
  ColumnChart,
  DonutChart,
  HorizontalBarChart,
  type ChartDatum,
} from './ChartPrimitives';

function ChartModeTabs<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (next: T) => void;
}) {
  return (
    <div className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
              active
                ? 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-300'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

interface KpiComparisonWidgetProps {
  comparison: MonthlyComparison;
  goalsSummary: GoalsSummaryForMonth;
  paymentSlices: PaymentMethodSlice[];
}

export function KpiComparisonWidget({
  comparison,
  goalsSummary,
  paymentSlices,
}: KpiComparisonWidgetProps) {
  const { current, previous, incomesDiff, expensesDiff, surplusDiff, surplusDiffPercent } =
    comparison;
  const isPositiveSurplus = current.surplus >= 0;

  return (
    <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
      {/* Entradas */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-md shadow-black/20">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
          Entradas
        </span>
        <p className="mt-2 font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400">
          {formatBRL(current.totalIncomes)}
        </p>
        <p className="mt-2 text-xs text-[var(--text-secondary)]">
          {previous ? (
            <span className={incomesDiff >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
              {formatSignedBRL(incomesDiff)} vs. mês ant.
            </span>
          ) : (
            'Primeiro mês da série'
          )}
        </p>
      </div>

      {/* Saídas */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-md shadow-black/20">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
          Saídas
        </span>
        <p className="mt-2 font-mono text-2xl font-bold text-[var(--text-primary)]">
          {formatBRL(current.totalExpenses)}
        </p>
        <p className="mt-2 text-xs text-[var(--text-secondary)]">
          {previous ? (
            <span className={expensesDiff <= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
              {formatSignedBRL(expensesDiff)} vs. mês ant.
            </span>
          ) : (
            `Não plan.: ${formatBRL(current.unplannedExpenses)}`
          )}
        </p>
      </div>

      {/* Sobra */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-md shadow-black/20">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
            Sobra
          </span>
          <span
            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
              isPositiveSurplus
                ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
            }`}
          >
            {isPositiveSurplus ? 'Positiva' : 'Negativa'}
          </span>
        </div>
        <p
          className={`mt-2 font-mono text-2xl font-bold ${
            isPositiveSurplus ? 'text-cyan-600 dark:text-cyan-400' : 'text-rose-600 dark:text-rose-400'
          }`}
        >
          {formatBRL(current.surplus)}
        </p>
        <p className="mt-2 text-xs text-[var(--text-secondary)]">
          {previous ? (
            <span className={surplusDiff >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
              {formatSignedBRL(surplusDiff)}
              {surplusDiffPercent !== null
                ? ` (${surplusDiffPercent >= 0 ? '+' : ''}${formatPercent(surplusDiffPercent)})`
                : ''}
            </span>
          ) : (
            'Entradas − Saídas'
          )}
        </p>
      </div>

      {/* Reservas / Investimentos */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-md shadow-black/20">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
          Reservas &amp; Metas
        </span>
        <p className="mt-2 font-mono text-2xl font-bold text-indigo-600 dark:text-indigo-400">
          {formatBRL(goalsSummary.totalAccumulated)}
        </p>
        <p className="mt-2 text-xs text-[var(--text-secondary)]">
          No mês:{' '}
          <span
            className={
              goalsSummary.reservedInMonth >= 0
                ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                : 'text-amber-600 dark:text-amber-400 font-medium'
            }
          >
            {formatSignedBRL(goalsSummary.reservedInMonth)}
          </span>
        </p>
      </div>

      {/* Meios de Pagamento (Resumo Compacto) */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-md shadow-black/20">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
          Uso por Pagamento
        </span>
        <div className="mt-2 space-y-1.5">
          {paymentSlices.map((slice) => (
            <div
              key={slice.id}
              className="flex items-center justify-between text-xs"
            >
              <span className="text-[var(--text-secondary)]">{slice.label}</span>
              <span className="font-mono font-medium text-[var(--text-primary)]">
                {formatBRL(slice.amount)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

interface BudgetHealthWidgetProps {
  health: BudgetHealth;
  chartType: BudgetHealthChartType;
  onChangeChartType: (next: BudgetHealthChartType) => void;
}

export function BudgetHealthWidget({
  health,
  chartType,
  onChangeChartType,
}: BudgetHealthWidgetProps) {
  const donutItems: ChartDatum[] = [
    {
      label: 'Gasto do Mês',
      value: health.totalExpenses,
      percent: health.spentPercent,
      color: health.isOverBudget ? '#fb7185' : '#fbbf24',
    },
    {
      label: 'Restante Livre',
      value: Math.max(0, health.remainingToSpend),
      percent: health.remainingPercent,
      color: '#22d3ee',
    },
  ];

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-lg shadow-black/20">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
            <HeartPulse className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
            Restante para Gastar &amp; Saúde do Orçamento
          </h3>
          <p className="text-xs text-[var(--text-secondary)]">
            Comprometimento das entradas no mês selecionado
          </p>
        </div>

        <ChartModeTabs<BudgetHealthChartType>
          value={chartType}
          options={[
            { value: 'donut', label: 'Rosca' },
            { value: 'bar', label: 'Barra' },
            { value: 'kpi', label: 'KPI' },
          ]}
          onChange={onChangeChartType}
        />
      </div>

      <div className="mt-5">
        {chartType === 'donut' && (
          <DonutChart
            items={donutItems}
            centerLabel={health.isOverBudget ? 'Excedido' : 'Restante'}
            centerValue={formatBRL(health.remainingToSpend)}
          />
        )}

        {chartType === 'bar' && (
          <div className="space-y-4">
            <div className="flex items-end justify-between">
              <div>
                <span className="text-xs text-[var(--text-secondary)]">Restante para gastar</span>
                <p
                  className={`font-mono text-2xl font-bold ${
                    health.isOverBudget ? 'text-rose-600 dark:text-rose-400' : 'text-cyan-600 dark:text-cyan-400'
                  }`}
                >
                  {formatBRL(health.remainingToSpend)}
                </p>
              </div>
              <span className="font-mono text-sm font-semibold text-[var(--text-secondary)]">
                {formatPercent(health.spentPercent)} utilizado
              </span>
            </div>

            <div className="h-4 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  health.isOverBudget
                    ? 'bg-rose-500'
                    : health.spentPercent > 80
                      ? 'bg-amber-400'
                      : 'bg-emerald-400'
                }`}
                style={{ width: `${Math.min(100, health.spentPercent)}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>Saídas: {formatBRL(health.totalExpenses)}</span>
              <span>Receitas: {formatBRL(health.totalIncomes)}</span>
            </div>
          </div>
        )}

        {chartType === 'kpi' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
              <span className="text-[11px] uppercase text-[var(--text-secondary)]">
                Restante Livre
              </span>
              <p
                className={`mt-1 font-mono text-xl font-bold ${
                  health.isOverBudget ? 'text-rose-600 dark:text-rose-400' : 'text-cyan-600 dark:text-cyan-400'
                }`}
              >
                {formatBRL(health.remainingToSpend)}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
              <span className="text-[11px] uppercase text-[var(--text-secondary)]">
                % Comprometido
              </span>
              <p className="mt-1 font-mono text-xl font-bold text-amber-600 dark:text-amber-400">
                {formatPercent(health.spentPercent)}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
              <span className="text-[11px] uppercase text-[var(--text-secondary)]">
                Margem Livre
              </span>
              <p className="mt-1 font-mono text-xl font-bold text-emerald-600 dark:text-emerald-400">
                {formatPercent(health.remainingPercent)}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface PaymentMethodsWidgetProps {
  slices: PaymentMethodSlice[];
  totalExpenses: number;
  chartType: PaymentMethodsChartType;
  onChangeChartType: (next: PaymentMethodsChartType) => void;
}

export function PaymentMethodsWidget({
  slices,
  totalExpenses,
  chartType,
  onChangeChartType,
}: PaymentMethodsWidgetProps) {
  const items: ChartDatum[] = slices.map((s) => ({
    label: s.label,
    value: s.amount,
    percent: s.percent,
    color: s.color,
  }));

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-lg shadow-black/20">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
            <CreditCard className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
            Tipo de Contas &amp; Meios de Pagamento
          </h3>
          <p className="text-xs text-[var(--text-secondary)]">
            Débito, Crédito, VR + VT e Pix / Outros
          </p>
        </div>

        <ChartModeTabs<PaymentMethodsChartType>
          value={chartType}
          options={[
            { value: 'bar', label: 'Barras' },
            { value: 'donut', label: 'Rosca' },
            { value: 'column', label: 'Colunas' },
          ]}
          onChange={onChangeChartType}
        />
      </div>

      <div className="mt-5">
        {chartType === 'bar' && <HorizontalBarChart items={items} />}
        {chartType === 'donut' && (
          <DonutChart
            items={items}
            centerLabel="Total Saídas"
            centerValue={formatBRL(totalExpenses)}
          />
        )}
        {chartType === 'column' && <ColumnChart items={items} />}
      </div>
    </div>
  );
}

interface CategoryAllocationWidgetProps {
  categories: CategoryAllocationItem[];
  totalExpenses: number;
  chartType: CategoryAllocationChartType;
  onChangeChartType: (next: CategoryAllocationChartType) => void;
}

export function CategoryAllocationWidget({
  categories,
  totalExpenses,
  chartType,
  onChangeChartType,
}: CategoryAllocationWidgetProps) {
  const topItems: ChartDatum[] = categories.slice(0, 7).map((c) => ({
    label: c.category,
    value: c.amount,
    percent: c.percent,
    color: c.color,
  }));

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-lg shadow-black/20">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
            <ChartPie className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
            Alocação por Categorias
          </h3>
          <p className="text-xs text-[var(--text-secondary)]">
            Principais categorias de gasto no mês selecionado
          </p>
        </div>

        <ChartModeTabs<CategoryAllocationChartType>
          value={chartType}
          options={[
            { value: 'donut', label: 'Rosca' },
            { value: 'bar', label: 'Barras' },
            { value: 'column', label: 'Colunas' },
          ]}
          onChange={onChangeChartType}
        />
      </div>

      <div className="mt-5">
        {topItems.length === 0 ? (
          <p className="py-8 text-center text-xs text-[var(--text-muted)]">
            Sem gastos lançados neste mês.
          </p>
        ) : (
          <>
            {chartType === 'donut' && (
              <DonutChart
                items={topItems}
                centerLabel="Gastos"
                centerValue={formatBRL(totalExpenses)}
              />
            )}
            {chartType === 'bar' && <HorizontalBarChart items={topItems} />}
            {chartType === 'column' && <ColumnChart items={topItems} />}
          </>
        )}
      </div>
    </div>
  );
}

interface AnnualEvolutionWidgetProps {
  year: number;
  points: AnnualMonthPoint[];
  selectedMonthKey: MonthKey;
  chartType: AnnualEvolutionChartType;
  onChangeChartType: (next: AnnualEvolutionChartType) => void;
  onSelectMonth: (monthKey: MonthKey) => void;
}

export function AnnualEvolutionWidget({
  year,
  points,
  selectedMonthKey,
  chartType,
  onChangeChartType,
  onSelectMonth,
}: AnnualEvolutionWidgetProps) {
  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-lg shadow-black/20">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
            <ChartLine className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
            Evolução Anual ({year} · Jan–Dez)
          </h3>
          <p className="text-xs text-[var(--text-secondary)]">
            Comparativo de Entradas, Saídas e Sobra (clique em um mês para selecionar)
          </p>
        </div>

        <div className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5">
          {(
            [
              { value: 'column', label: 'Colunas' },
              { value: 'line', label: 'Linhas' },
            ] as { value: AnnualEvolutionChartType; label: string }[]
          ).map((opt) => {
            const active = opt.value === chartType;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeChartType(opt.value)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-300'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-4">
        <AnnualMultiChart
          points={points}
          chartType={chartType}
          selectedMonthKey={selectedMonthKey}
          onSelectMonth={onSelectMonth}
        />
      </div>
    </div>
  );
}
