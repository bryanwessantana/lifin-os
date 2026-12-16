'use client';

import { Target } from 'lucide-react';
import { useLifeOs } from '@/context/LifeOsContext';
import type { ConsolidatedFinancialSummary } from '@/lib/calculations';
import { formatBRL, formatPercent, formatSignedBRL } from '@/lib/format';

interface ConsolidatedGoalsTableProps {
  summary: ConsolidatedFinancialSummary;
  monthlySavingsTarget: number;
  onChangeMonthlySavingsTarget: (value: number) => void;
}

export function ConsolidatedGoalsTable({
  summary,
  monthlySavingsTarget,
  onChangeMonthlySavingsTarget,
}: ConsolidatedGoalsTableProps) {
  const { density } = useLifeOs();
  const rowPad = density === 'compact' ? 'py-1.5' : 'py-3';

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-lg shadow-black/20 space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
            <Target className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
            Metas Financeiras: Alcançado vs. Faltante / Superado
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Consolidado de metas acumuladas e da meta de sobra do mês selecionado.
          </p>
        </div>

        <label className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--text-secondary)]">
          <span>Meta de sobra mensal (R$):</span>
          <input
            type="number"
            min="0"
            step="50"
            value={monthlySavingsTarget}
            onChange={(e) =>
              onChangeMonthlySavingsTarget(Math.max(0, Number(e.target.value) || 0))
            }
            className="w-24 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-right font-mono text-xs text-cyan-700 dark:text-cyan-300 focus:outline-none"
          />
        </label>
      </div>

      {/* Resumo Geral de Metas */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
          <span className="text-[11px] uppercase text-[var(--text-secondary)]">
            Metas Atingidas vs. Pendentes
          </span>
          <p className="mt-1 font-mono text-lg font-bold text-[var(--text-primary)]">
            <span className="text-emerald-600 dark:text-emerald-400">{summary.metCount}</span>{' '}
            <span className="text-xs font-normal text-[var(--text-muted)]">atingidas</span> ·{' '}
            <span className="text-amber-600 dark:text-amber-400">{summary.unmetCount}</span>{' '}
            <span className="text-xs font-normal text-[var(--text-muted)]">abaixo</span>
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
          <span className="text-[11px] uppercase text-[var(--text-secondary)]">
            Total Planejado (Metas)
          </span>
          <p className="mt-1 font-mono text-lg font-bold text-[var(--text-primary)]">
            {formatBRL(summary.totalPlanned)}
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
          <span className="text-[11px] uppercase text-[var(--text-secondary)]">
            Total Acumulado (Metas)
          </span>
          <p className="mt-1 font-mono text-lg font-bold text-cyan-600 dark:text-cyan-400">
            {formatBRL(summary.totalAchieved)}
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
          <span className="text-[11px] uppercase text-[var(--text-secondary)]">
            Diferença Metas (Acum. − Alvo)
          </span>
          <p
            className={`mt-1 font-mono text-lg font-bold ${
              summary.overallDifference >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatSignedBRL(summary.overallDifference)}
          </p>
        </div>
      </div>

      {/* Mobile Cards */}
      <div className="space-y-2.5 md:hidden">
        {summary.rows.map((row) => (
          <div
            key={`mob-${row.id}`}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  {row.name}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {row.subtitle}
                </p>
              </div>
              <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                {formatPercent(row.percentAchieved)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="block text-[10px] uppercase text-[var(--text-muted)]">
                  Meta
                </span>
                <span className="font-mono text-[var(--text-secondary)]">
                  {formatBRL(row.planned)}
                </span>
              </div>
              <div>
                <span className="block text-[10px] uppercase text-[var(--text-muted)]">
                  Alcançado
                </span>
                <span className="font-mono font-semibold text-[var(--text-primary)]">
                  {formatBRL(row.achieved)}
                </span>
              </div>
            </div>

            <div className="pt-1">
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 font-mono text-xs font-semibold ${
                  row.difference >= 0
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                }`}
              >
                {row.difference >= 0
                  ? `Superou ${formatSignedBRL(row.difference)}`
                  : `Faltou ${formatBRL(Math.abs(row.difference))}`}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Tabela Detalhada Desktop */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
              <th className="py-2.5 pr-3 font-medium">Meta / Orçamento</th>
              <th className="px-3 py-2.5 text-right font-medium">Planejado / Meta</th>
              <th className="px-3 py-2.5 text-right font-medium">Alcançado</th>
              <th className="px-3 py-2.5 text-center font-medium">% Atingido</th>
              <th className="py-2.5 pl-3 text-right font-medium">
                Diferença (Alcançado − Meta)
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {summary.rows.map((row) => (
              <tr key={row.id} className="hover:bg-slate-800/25">
                <td className={`${rowPad} pr-3`}>
                  <div className="font-medium text-[var(--text-primary)]">{row.name}</div>
                  <div className="text-[11px] text-[var(--text-secondary)]">{row.subtitle}</div>
                </td>

                <td className="px-3 py-3 text-right font-mono text-xs text-[var(--text-secondary)]">
                  {formatBRL(row.planned)}
                </td>

                <td className="px-3 py-3 text-right font-mono text-xs font-semibold text-[var(--text-primary)]">
                  {formatBRL(row.achieved)}
                </td>

                <td className="px-3 py-3">
                  <div className="mx-auto flex max-w-[140px] items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div
                        className={`h-full rounded-full ${
                          row.isMet ? 'bg-emerald-400' : 'bg-cyan-400'
                        }`}
                        style={{ width: `${Math.min(100, row.percentAchieved)}%` }}
                      />
                    </div>
                    <span className="w-12 text-right font-mono text-xs font-semibold text-[var(--text-primary)]">
                      {formatPercent(row.percentAchieved)}
                    </span>
                  </div>
                </td>

                <td className="py-3 pl-3 text-right">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-xs font-semibold ${
                      row.difference >= 0
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {row.difference >= 0
                      ? `Superou ${formatSignedBRL(row.difference)}`
                      : `Faltou ${formatBRL(Math.abs(row.difference))}`}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
