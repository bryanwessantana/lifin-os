'use client';

import { Check, Pencil, Plus, Target, Trash2, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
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
import { getWorkspaceCopy } from '@/lib/workspaceLabels';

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
  const { density, activeWorkspace, accountProfile } = useLifeOs();
  const isEn = accountProfile.language === 'en';
  const wsCopy = getWorkspaceCopy(activeWorkspace.type, accountProfile.language);
  const rowPad = density === 'compact' ? 'py-2' : 'py-3.5';
  const hasAnyPlannedGoal = summary.totalPlanned > 0;

  const [isEditingSavings, setIsEditingSavings] = useState(false);
  const [savingsDraft, setSavingsDraft] = useState<string>('');

  // A meta de sobra só aparece se o usuário a definiu (ou está definindo agora)
  const rows = summary.rows.filter(
    (row) => row.kind !== 'MONTHLY_SURPLUS' || row.hasTarget || isEditingSavings,
  );
  const isEmpty = rows.length === 0;

  const startEditSavings = () => {
    setSavingsDraft(monthlySavingsTarget > 0 ? String(monthlySavingsTarget) : '');
    setIsEditingSavings(true);
  };

  const cancelEditSavings = () => {
    setIsEditingSavings(false);
    setSavingsDraft('');
  };

  const commitEditSavings = () => {
    const normalized = Number(savingsDraft.replace(',', '.'));
    const nextValue = Number.isFinite(normalized) && normalized > 0 ? normalized : 0;
    onChangeMonthlySavingsTarget(nextValue);
    setIsEditingSavings(false);
    setSavingsDraft('');
  };

  const clearSavingsTarget = () => {
    onChangeMonthlySavingsTarget(0);
    setIsEditingSavings(false);
    setSavingsDraft('');
  };

  return (
    <Card>
      <CardHeader
        icon={<Target />}
        title={wsCopy.consolidatedGoalsTitle}
        description={wsCopy.consolidatedGoalsDescription}
        actions={
          monthlySavingsTarget <= 0 && !isEditingSavings ? (
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-center sm:w-auto"
              onClick={startEditSavings}
              icon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              {isEn ? 'Add surplus goal' : 'Adicionar meta de sobra'}
            </Button>
          ) : null
        }
      />

      {isEmpty && (
        <CardContent>
          <EmptyState
            compact
            icon={<Target />}
            title={isEn ? 'No financial goals yet' : 'Nenhuma meta financeira criada'}
            description={
              isEn
                ? 'The goals and reserves you create show up here with their progress.'
                : 'As metas e reservas que você criar aparecem aqui com o progresso de cada uma.'
            }
            action={
              <Link href="/goals" className={buttonClasses('primary', 'sm')}>
                {isEn ? 'Create goal' : 'Criar meta'}
              </Link>
            }
          />
        </CardContent>
      )}

      {summary.goalRows.length > 0 && (
      <CardContent className="space-y-5">
        {/* Resumo Geral de Metas */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-[var(--bg-elevated)] p-4">
            <span className="text-[11px] font-medium text-[var(--text-muted)]">
              Metas Atingidas vs. Pendentes
            </span>
            <p className="mt-1 font-mono text-lg font-semibold text-[var(--text-primary)] tabular-nums">
              {hasAnyPlannedGoal ? (
                <>
                  <span className="text-emerald-600 dark:text-emerald-400">
                    {summary.metCount}
                  </span>{' '}
                  <span className="text-xs font-normal text-[var(--text-muted)]">atingidas</span> ·{' '}
                  <span className="text-amber-600 dark:text-amber-400">
                    {summary.unmetCount}
                  </span>{' '}
                  <span className="text-xs font-normal text-[var(--text-muted)]">abaixo</span>
                </>
              ) : (
                <span className="text-sm font-medium text-[var(--text-muted)]">
                  Sem metas definidas
                </span>
              )}
            </p>
          </div>

          <div className="rounded-xl bg-[var(--bg-elevated)] p-4">
            <span className="text-[11px] font-medium text-[var(--text-muted)]">
              Total Planejado (Metas)
            </span>
            <p className="mt-1 font-mono text-lg font-semibold text-[var(--text-primary)] tabular-nums">
              {hasAnyPlannedGoal ? formatBRL(summary.totalPlanned) : '—'}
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
                !hasAnyPlannedGoal
                  ? 'text-[var(--text-muted)]'
                  : summary.overallDifference >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400',
              )}
            >
              {hasAnyPlannedGoal ? formatSignedBRL(summary.overallDifference) : '—'}
            </p>
          </div>
        </div>
      </CardContent>
      )}

      {!isEmpty && (
      <>
      {/* Mobile Cards */}
      <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] md:hidden">
        {rows.map((row) => {
          const isSavingsRow = row.kind === 'MONTHLY_SURPLUS';
          return (
            <div key={`mob-${row.id}`} className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                    {row.name}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">{row.subtitle}</p>
                </div>
                {row.hasTarget ? (
                  <Badge tone={row.isMet ? 'emerald' : 'cyan'} className="font-mono">
                    {formatPercent(row.percentAchieved)}
                  </Badge>
                ) : (
                  <Badge tone="neutral">—</Badge>
                )}
              </div>

              {isSavingsRow && isEditingSavings ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    commitEditSavings();
                  }}
                  className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5"
                >
                  <Input
                    inputSize="sm"
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder="Ex.: 1000"
                    aria-label="Valor da meta de sobra mensal (R$)"
                    value={savingsDraft}
                    onChange={(e) => setSavingsDraft(e.target.value)}
                    className="flex-1 font-mono"
                    autoFocus
                  />
                  <Button
                    type="submit"
                    size="sm"
                    variant="primary"
                    icon={<Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  >
                    Salvar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={cancelEditSavings}
                    aria-label="Cancelar edição"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </form>
              ) : (
                <div className="grid grid-cols-2 gap-3 rounded-xl bg-[var(--bg-elevated)] p-3 text-xs">
                  <div>
                    <span className="block text-[10px] font-medium uppercase text-[var(--text-muted)]">
                      Meta
                    </span>
                    <span className="mt-0.5 block font-mono text-[var(--text-secondary)]">
                      {row.hasTarget ? formatBRL(row.planned) : 'Sem meta definida'}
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
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  {row.hasTarget ? (
                    <Badge tone={row.difference >= 0 ? 'emerald' : 'rose'} className="font-mono">
                      {row.difference >= 0
                        ? `Superou ${formatSignedBRL(row.difference)}`
                        : `Faltou ${formatBRL(Math.abs(row.difference))}`}
                    </Badge>
                  ) : (
                    <Badge tone="neutral">Sem meta definida</Badge>
                  )}
                </div>

                {isSavingsRow && !isEditingSavings && (
                  <div className="flex items-center gap-1.5">
                    {row.hasTarget ? (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={startEditSavings}
                          icon={<Pencil className="h-3 w-3" aria-hidden="true" />}
                        >
                          Editar
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={clearSavingsTarget}
                          aria-label="Remover meta de sobra"
                          title="Remover meta de sobra"
                          className="text-rose-600 hover:bg-rose-500/10 hover:text-rose-600 dark:text-rose-400"
                          icon={<Trash2 className="h-3 w-3" aria-hidden="true" />}
                        >
                          Remover
                        </Button>
                      </>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={startEditSavings}
                        icon={<Plus className="h-3 w-3" aria-hidden="true" />}
                      >
                        Adicionar meta
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Tabela Detalhada Desktop */}
      <div className="hidden border-t border-[var(--border-subtle)] md:block">
        <Table className="min-w-[740px]">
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
            {rows.map((row) => {
              const isSavingsRow = row.kind === 'MONTHLY_SURPLUS';
              return (
                <TableRow key={row.id}>
                  <TableCell className={rowPad}>
                    <div className="font-medium text-[var(--text-primary)]">{row.name}</div>
                    <div className="mt-0.5 text-xs text-[var(--text-muted)]">{row.subtitle}</div>
                  </TableCell>

                  <TableCell
                    className={cn(
                      rowPad,
                      'whitespace-nowrap text-right font-mono text-xs text-[var(--text-muted)]',
                    )}
                  >
                    {isSavingsRow ? (
                      isEditingSavings ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            commitEditSavings();
                          }}
                          className="inline-flex items-center justify-end gap-1.5"
                        >
                          <Input
                            id="perf-savings-target"
                            inputSize="sm"
                            type="number"
                            min={0}
                            step="0.01"
                            placeholder="Ex.: 1000"
                            aria-label="Valor da meta de sobra mensal (R$)"
                            value={savingsDraft}
                            onChange={(e) => setSavingsDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') {
                                e.preventDefault();
                                cancelEditSavings();
                              }
                            }}
                            className="h-8 w-28 text-right font-mono text-xs"
                            autoFocus
                          />
                          <button
                            type="submit"
                            aria-label="Salvar meta de sobra"
                            title="Salvar meta de sobra"
                            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-[#111827] text-white transition-colors hover:bg-[#1f2937] dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={cancelEditSavings}
                            aria-label="Cancelar edição"
                            title="Cancelar"
                            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </form>
                      ) : row.hasTarget ? (
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <span className="font-mono text-xs font-medium text-[var(--text-secondary)]">
                            {formatBRL(row.planned)}
                          </span>
                          <button
                            type="button"
                            onClick={startEditSavings}
                            aria-label="Editar meta de sobra"
                            title="Editar meta de sobra"
                            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={clearSavingsTarget}
                            aria-label="Remover meta de sobra"
                            title="Remover / zerar meta de sobra"
                            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={startEditSavings}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-dashed border-[var(--border-strong)] px-2.5 py-1 font-sans text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]"
                        >
                          <Plus className="h-3 w-3" aria-hidden="true" />
                          Adicionar meta
                        </button>
                      )
                    ) : row.hasTarget ? (
                      formatBRL(row.planned)
                    ) : (
                      'Sem meta definida'
                    )}
                  </TableCell>

                  <TableCell
                    className={cn(
                      rowPad,
                      'whitespace-nowrap text-right font-mono text-sm font-semibold text-[var(--text-primary)]',
                    )}
                  >
                    {formatBRL(row.achieved)}
                  </TableCell>

                  <TableCell className={rowPad}>
                    {row.hasTarget ? (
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
                    ) : (
                      <div className="text-center font-mono text-xs text-[var(--text-muted)]">
                        —
                      </div>
                    )}
                  </TableCell>

                  <TableCell className={cn(rowPad, 'whitespace-nowrap text-right')}>
                    {row.hasTarget ? (
                      <Badge tone={row.difference >= 0 ? 'emerald' : 'rose'} className="font-mono">
                        {row.difference >= 0
                          ? `Superou ${formatSignedBRL(row.difference)}`
                          : `Faltou ${formatBRL(Math.abs(row.difference))}`}
                      </Badge>
                    ) : (
                      <Badge tone="neutral">Sem meta definida</Badge>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      </>
      )}
    </Card>
  );
}
