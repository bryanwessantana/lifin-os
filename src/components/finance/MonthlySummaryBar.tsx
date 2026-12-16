'use client';

import type { MonthlyComparison } from '@/lib/calculations';
import { formatBRL, formatPercent, formatSignedBRL } from '@/lib/format';
import type { ExpenseItem } from '@/types/finance';

interface MonthlySummaryBarProps {
  comparison: MonthlyComparison;
  expenses: ExpenseItem[];
}

interface PaymentMethodBucket {
  label: string;
  amount: number;
  barClass: string;
  textClass: string;
}

export function MonthlySummaryBar({
  comparison,
  expenses,
}: MonthlySummaryBarProps) {
  const { current, previous, incomesDiff, expensesDiff, surplusDiff, surplusDiffPercent } =
    comparison;

  // Agrupamento por meio de pagamento: Débito, Crédito, VR+VT, Pix/Outros
  const bucketsRaw = expenses.reduce(
    (acc, item) => {
      const value = Math.max(0, item.amount);
      if (item.paymentMethod === 'Débito') {
        acc.debito += value;
      } else if (item.paymentMethod === 'Crédito') {
        acc.credito += value;
      } else if (item.paymentMethod === 'VR' || item.paymentMethod === 'VT') {
        acc.vrvt += value;
      } else {
        acc.pixOutros += value;
      }
      return acc;
    },
    { debito: 0, credito: 0, vrvt: 0, pixOutros: 0 },
  );

  const totalExp = current.totalExpenses > 0 ? current.totalExpenses : 1;

  const paymentBuckets: PaymentMethodBucket[] = [
    {
      label: 'Débito',
      amount: bucketsRaw.debito,
      barClass: 'bg-cyan-400',
      textClass: 'text-cyan-700 dark:text-cyan-300',
    },
    {
      label: 'Crédito',
      amount: bucketsRaw.credito,
      barClass: 'bg-amber-400',
      textClass: 'text-amber-700 dark:text-amber-300',
    },
    {
      label: 'VR + VT',
      amount: bucketsRaw.vrvt,
      barClass: 'bg-emerald-400',
      textClass: 'text-emerald-700 dark:text-emerald-300',
    },
    {
      label: 'Pix / Outros',
      amount: bucketsRaw.pixOutros,
      barClass: 'bg-indigo-400',
      textClass: 'text-indigo-700 dark:text-indigo-300',
    },
  ];

  const isPositiveSurplus = current.surplus >= 0;

  return (
    <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
      {/* Entradas */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-md shadow-black/20">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
            Entradas do Mês
          </span>
          <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
            Receitas
          </span>
        </div>
        <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400">
          {formatBRL(current.totalIncomes)}
        </p>
        <div className="mt-2 flex items-center justify-between text-xs text-[var(--text-secondary)]">
          <span>Recebido: {formatBRL(current.paidIncomes)}</span>
          {previous && (
            <span
              className={
                incomesDiff >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
              }
            >
              {formatSignedBRL(incomesDiff)} vs. ant.
            </span>
          )}
        </div>
      </div>

      {/* Saídas */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-md shadow-black/20">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
            Saídas do Mês
          </span>
          <span className="rounded-md bg-rose-500/10 px-2 py-0.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">
            Gastos
          </span>
        </div>
        <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          {formatBRL(current.totalExpenses)}
        </p>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-xs text-[var(--text-secondary)]">
          <span>
            Não plan.:{' '}
            <strong className="font-medium text-amber-700 dark:text-amber-300">
              {formatBRL(current.unplannedExpenses)}
            </strong>
          </span>
          {previous && (
            <span
              className={
                expensesDiff <= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
              }
            >
              {formatSignedBRL(expensesDiff)} vs. ant.
            </span>
          )}
        </div>
      </div>

      {/* Sobra (Entradas - Saídas) + Variação */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-md shadow-black/20">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
            Sobra (Entradas − Saídas)
          </span>
          <span
            className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
              isPositiveSurplus
                ? 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300'
                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
            }`}
          >
            {isPositiveSurplus ? 'Superávit' : 'Déficit'}
          </span>
        </div>
        <p
          className={`mt-2 font-mono text-2xl font-bold tracking-tight ${
            isPositiveSurplus ? 'text-cyan-600 dark:text-cyan-400' : 'text-rose-600 dark:text-rose-400'
          }`}
        >
          {formatBRL(current.surplus)}
        </p>
        <div className="mt-2 flex items-center justify-between text-xs text-[var(--text-secondary)]">
          {previous ? (
            <>
              <span>vs. mês anterior:</span>
              <span
                className={`font-medium ${
                  surplusDiff >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatSignedBRL(surplusDiff)}
                {surplusDiffPercent !== null
                  ? ` (${surplusDiffPercent >= 0 ? '+' : ''}${formatPercent(surplusDiffPercent)})`
                  : ''}
              </span>
            </>
          ) : (
            <span>Primeiro mês da série</span>
          )}
        </div>
      </div>

      {/* Uso por Meio de Pagamento */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-md shadow-black/20">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
            Meios de Pagamento
          </span>
          <span className="text-[11px] text-[var(--text-muted)]">% das saídas</span>
        </div>
        <div className="mt-2.5 space-y-2">
          {paymentBuckets.map((bucket) => {
            const pct =
              current.totalExpenses > 0
                ? (bucket.amount / totalExp) * 100
                : 0;
            return (
              <div key={bucket.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--text-secondary)]">{bucket.label}</span>
                  <span className={`font-mono font-medium ${bucket.textClass}`}>
                    {formatBRL(bucket.amount)}{' '}
                    <span className="text-[10px] text-[var(--text-muted)]">
                      ({Math.round(pct)}%)
                    </span>
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div
                    className={`h-full rounded-full ${bucket.barClass} transition-all duration-300`}
                    style={{ width: `${Math.min(100, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
