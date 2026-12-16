'use client';

import { Activity } from 'lucide-react';
import { useState } from 'react';
import type {
  AdherencePeriodPoint,
  PeriodAdherenceSnapshots,
} from '@/lib/calculations';
import { formatPercent } from '@/lib/format';
import type { PerformancePreferences } from '@/types/performance';

type HorizonTab = 'SEMANAL' | 'TRIMESTRAL' | 'SEMESTRAL' | 'ANUAL';

interface RoutineAdherenceCardProps {
  snapshots: PeriodAdherenceSnapshots;
  completedWeeklyCount: number;
  totalWeeklyCount: number;
  habitsCount: number;
  prefs: PerformancePreferences;
  onUpdatePrefs: (updates: Partial<PerformancePreferences>) => void;
}

const WEIGHT_PRESETS = [
  { label: '50% / 50%', weekly: 50, daily: 50 },
  { label: '60% / 40%', weekly: 60, daily: 40 },
  { label: '70% / 30%', weekly: 70, daily: 30 },
  { label: '40% / 60%', weekly: 40, daily: 60 },
];

export function RoutineAdherenceCard({
  snapshots,
  completedWeeklyCount,
  totalWeeklyCount,
  habitsCount,
  prefs,
  onUpdatePrefs,
}: RoutineAdherenceCardProps) {
  const [horizon, setHorizon] = useState<HorizonTab>('SEMANAL');

  const target = prefs.consistencyTargetPercent;
  const gapToTarget = snapshots.combinedIndex - target;
  const isTargetMet = snapshots.combinedIndex >= target;

  const seriesByTab: Record<HorizonTab, AdherencePeriodPoint[]> = {
    SEMANAL: snapshots.weeklySeries,
    TRIMESTRAL: snapshots.quarterlySeries,
    SEMESTRAL: snapshots.semiannualSeries,
    ANUAL: [{ label: 'Consolidado 2026', percent: snapshots.annualPercent }],
  };

  const activeSeries = seriesByTab[horizon];

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-lg shadow-black/20 space-y-5">
      {/* Cabeçalho + Controles de Meta e Pesos */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
            <Activity className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
            Aderência da Rotina no Período
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Comparativo entre Weekly Tasks, Daily Tasks (Seg–Dom), Índice Combinado e meta de constância.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:flex xl:items-center">
          <div className="flex h-9 items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs">
            <label
              htmlFor="consistency-target-input"
              className="font-medium text-[var(--text-secondary)]"
            >
              Meta de constância
            </label>
            <div className="flex items-center gap-1">
              <input
                id="consistency-target-input"
                type="number"
                min="10"
                max="100"
                value={prefs.consistencyTargetPercent}
                onChange={(e) =>
                  onUpdatePrefs({
                    consistencyTargetPercent: Math.min(
                      100,
                      Math.max(10, Number(e.target.value) || 85),
                    ),
                  })
                }
                className="h-6 w-14 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 text-right font-mono text-xs font-semibold text-cyan-700 dark:text-cyan-300 focus:border-cyan-500 focus:outline-none"
              />
              <span className="font-mono text-[var(--text-muted)]">%</span>
            </div>
          </div>

          <div className="flex h-9 items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs">
            <span className="font-medium text-[var(--text-secondary)]">Pesos (W/D)</span>
            <div className="flex items-center gap-1">
              {WEIGHT_PRESETS.map((preset) => {
                const active =
                  prefs.weeklyWeight === preset.weekly &&
                  prefs.dailyWeight === preset.daily;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      onUpdatePrefs({
                        weeklyWeight: preset.weekly,
                        dailyWeight: preset.daily,
                      })
                    }
                    className={`rounded-md px-2 py-1 font-mono text-[11px] font-semibold transition-colors ${
                      active
                        ? 'bg-cyan-500 text-slate-950'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Comparação Lado a Lado */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Weekly Tasks ({prefs.weeklyWeight}%)</span>
            <span>
              {completedWeeklyCount} de {totalWeeklyCount} tasks
            </span>
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-cyan-600 dark:text-cyan-400">
            {formatPercent(snapshots.weeklyPercent)}
          </p>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div
              className="h-full rounded-full bg-cyan-400 transition-all duration-300"
              style={{ width: `${Math.min(100, snapshots.weeklyPercent)}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Daily Tasks Seg–Dom ({prefs.dailyWeight}%)</span>
            <span>{habitsCount} hábitos ativos</span>
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {formatPercent(snapshots.dailyPercent)}
          </p>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div
              className="h-full rounded-full bg-emerald-400 transition-all duration-300"
              style={{ width: `${Math.min(100, snapshots.dailyPercent)}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Índice Combinado</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                isTargetMet
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
              }`}
            >
              {isTargetMet
                ? `Acima da meta (+${formatPercent(gapToTarget)})`
                : `Abaixo da meta (${formatPercent(gapToTarget)})`}
            </span>
          </div>
          <p
            className={`mt-2 font-mono text-2xl font-bold ${
              isTargetMet ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            {formatPercent(snapshots.combinedIndex)}
          </p>
          <div className="relative mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isTargetMet ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
              style={{ width: `${Math.min(100, snapshots.combinedIndex)}%` }}
            />
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-white/80"
              style={{ left: `${Math.min(100, target)}%` }}
              title={`Meta de constância: ${target}%`}
            />
          </div>
        </div>
      </div>

      {/* Evolução por Horizonte */}
      <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Histórico &amp; Evolução vs. Meta ({target}%)
          </span>

          <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5">
            {(
              [
                { id: 'SEMANAL', label: 'Semanal' },
                { id: 'TRIMESTRAL', label: 'Trimestral' },
                { id: 'SEMESTRAL', label: 'Semestral' },
                { id: 'ANUAL', label: 'Anual' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setHorizon(tab.id)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  horizon === tab.id
                    ? 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-300'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5">
          {activeSeries.map((pt) => {
            const met = pt.percent >= target;
            return (
              <div key={pt.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text-primary)]">{pt.label}</span>
                  <span
                    className={`font-mono font-semibold ${
                      met ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {formatPercent(pt.percent)}
                  </span>
                </div>
                <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      met ? 'bg-emerald-400' : 'bg-cyan-400'
                    }`}
                    style={{ width: `${Math.min(100, pt.percent)}%` }}
                  />
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-white/75"
                    style={{ left: `${Math.min(100, target)}%` }}
                    title={`Meta: ${target}%`}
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
