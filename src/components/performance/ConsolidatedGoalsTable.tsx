'use client';

import { Target } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/Table';
import { useLifeOs } from '@/context/LifeOsContext';
import type { ConsolidatedFinancialSummary } from '@/lib/calculations';
import { cn } from '@/lib/cn';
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
  const rowPad = density === 'compact' ? 'py-2' : 'py-3.5';

  return (
    <Card>
      <CardHeader
        icon={<Target />}
        title="Metas Financeiras: Alcançado vs. Faltante / Superado"
        description="Consolidado de metas acumuladas e da meta de sobra do mês selecionado."
        actions={
          <div className="flex items-center gap-2">
            <label
              htmlFor="perf-savings-target"
              className="text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap"
            >
              Meta de sobra (R$)
            </label>
            <Input
              id="perf-savings-target"
              inputSize="sm"
              type="number"
              min={0}
              step={50}
              value={monthlySavingsTarget}
              onChange={(e) =>
                onChangeMonthlySavingsTarget(Math.max(0, Number(e.target.value) || 0))
              }
              className="w-28 text-right font-mono"
            />
          </div>
        }
      />

      <CardContent className="space-y-5">
        {/* Resumo Geral de Metas */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-[var(--bg-elevated)] p-4">
            <span className="text-[11px] font-medium text-[var(--text-muted)]">
              Metas Atingidas vs. Pendentes
            </span>
            <p className="mt-1 font-mono text-lg font-semibold text-[var(--text-primary)] tabular-nums">
              <span className="text-emerald-600 dark:text-emerald-400">{summary.metCount}</span>{' '}
              <span className="text-xs font-normal text-[var(--text-muted)]">atingidas</span> ·{' '}
              <span className="text-amber-600 dark:text-amber-400">{summary.unmetCount}</span>{' '}
              <span className="text-xs font-normal text-[var(--text-muted)]">abaixo</span>
            </p>
          </div>

          <div className="rounded-xl bg-[var(--bg-elevated)] p-4">
            <span className="text-[11px] font-medium text-[var(--text-muted)]">
              Total Planejado (Metas)
            </span>
            <p className="mt-1 font-mono text-lg font-semibold text-[var(--text-primary)] tabular-nums">
              {formatBRL(summary.totalPlanned)}
            </p>
          </div>

          <div className="rounded-xl bg-[var(--bg-elevated)] p-4">
            <span className="text-[11px] font-medium text-[var(--text-muted)]">
              Total Acumulado (Metas)
            </span>
            <p className="mt-1 font-mono text-lg font-semibold text-cyan-700 dark:text-cyan-400 tabular-nums">
              {formatBRL(summary.totalAchieved)}
            </p>
          </div>

          <div className="rounded-xl bg-[var(--bg-elevated)] p-4">
            <span className="text-[11px] font-medium text-[var(--text-muted)]">
              Diferença (Acum. − Alvo)
            </span>
            <p
              className={cn(
                'mt-1 font-mono text-lg font-semibold tabular-nums',
                summary.overallDifference >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400',
              )}
            >
              {formatSignedBRL(summary.overallDifference)}
            </p>
          </div>
        </div>
      </CardContent>

      {/* Mobile Cards */}
      <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] md:hidden">
        {summary.rows.map((row) => (
          <div key={`mob-${row.id}`} className="space-y-3 p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                  {row.name}
                </p>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">{row.subtitle}</p>
              </div>
              <Badge tone={row.isMet ? 'emerald' : 'cyan'} className="font-mono">
                {formatPercent(row.percentAchieved)}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[var(--bg-elevated)] p-3 text-xs">
              <div>
                <span className="block text-[10px] font-medium uppercase text-[var(--text-muted)]">
                  Meta
                </span>
                <span className="mt-0.5 block font-mono text-[var(--text-secondary)]">
                  {formatBRL(row.planned)}
                </span>
              </div>
              <div>
                <span className="block text-[10px] font-medium uppercase text-[var(--text-muted)]">
                  Alcançado
                </span>
                <span className="mt-0.5 block font-mono font-semibold text-[var(--text-primary)]">
                  {formatBRL(row.achieved)}
                </span>
              </div>
            </div>

            <div>
              <Badge tone={row.difference >= 0 ? 'emerald' : 'rose'} className="font-mono">
                {row.difference >= 0
                  ? `Superou ${formatSignedBRL(row.difference)}`
                  : `Faltou ${formatBRL(Math.abs(row.difference))}`}
              </Badge>
            </div>
          </div>
        ))}
      </div>

      {/* Tabela Detalhada Desktop */}
      <div className="hidden border-t border-[var(--border-subtle)] md:block">
        <Table className="min-w-[720px]">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Meta / Orçamento</TableHead>
              <TableHead className="text-right">Planejado / Meta</TableHead>
              <TableHead className="text-right">Alcançado</TableHead>
              <TableHead className="text-center">% Atingido</TableHead>
              <TableHead className="text-right">Diferença (Alcançado − Meta)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {summary.rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className={rowPad}>
                  <div className="font-medium text-[var(--text-primary)]">{row.name}</div>
                  <div className="mt-0.5 text-xs text-[var(--text-muted)]">{row.subtitle}</div>
                </TableCell>

                <TableCell
                  className={cn(
                    rowPad,
                    'text-right font-mono text-xs text-[var(--text-muted)] whitespace-nowrap',
                  )}
                >
                  {formatBRL(row.planned)}
                </TableCell>

                <TableCell
                  className={cn(
                    rowPad,
                    'text-right font-mono text-sm font-semibold text-[var(--text-primary)] whitespace-nowrap',
                  )}
                >
                  {formatBRL(row.achieved)}
                </TableCell>

                <TableCell className={rowPad}>
                  <div className="mx-auto flex max-w-[148px] items-center gap-2.5">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all',
                          row.isMet ? 'bg-emerald-500' : 'bg-cyan-500',
                        )}
                        style={{ width: `${Math.min(100, row.percentAchieved)}%` }}
                      />
                    </div>
                    <span className="w-12 text-right font-mono text-xs font-medium text-[var(--text-primary)]">
                      {formatPercent(row.percentAchieved)}
                    </span>
                  </div>
                </TableCell>

                <TableCell className={cn(rowPad, 'text-right whitespace-nowrap')}>
                  <Badge tone={row.difference >= 0 ? 'emerald' : 'rose'} className="font-mono">
                    {row.difference >= 0
                      ? `Superou ${formatSignedBRL(row.difference)}`
                      : `Faltou ${formatBRL(Math.abs(row.difference))}`}
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </Card>
  );
}
