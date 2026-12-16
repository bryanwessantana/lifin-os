'use client';

import { RotateCcw } from 'lucide-react';
import { useState } from 'react';
import type { WeeklyRoutineMetrics } from '@/lib/calculations';
import { formatDateBR, formatPercent } from '@/lib/format';

interface RoutineSummaryHeaderProps {
  weekLabel: string;
  weekStartDate: string;
  metrics: WeeklyRoutineMetrics;
  onChangeWeekStartDate: (date: string) => void;
  onResetRoutine: () => void;
}

function parseBrDateToIso(br: string): string | null {
  const match = br.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const [, dd, mm, yyyy] = match;
  const d = Number(dd);
  const m = Number(mm);
  const y = Number(yyyy);
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return null;
  return `${yyyy}-${mm}-${dd}`;
}

export function RoutineSummaryHeader({
  weekLabel,
  weekStartDate,
  metrics,
  onChangeWeekStartDate,
  onResetRoutine,
}: RoutineSummaryHeaderProps) {
  const [brInput, setBrInput] = useState(formatDateBR(weekStartDate));
  // Ressincroniza o campo quando a semana muda por fora (padrão "estado derivado de prop")
  const [syncedWeek, setSyncedWeek] = useState(weekStartDate);
  if (syncedWeek !== weekStartDate) {
    setSyncedWeek(weekStartDate);
    setBrInput(formatDateBR(weekStartDate));
  }

  const handleBlur = () => {
    const iso = parseBrDateToIso(brInput);
    if (iso) {
      onChangeWeekStartDate(iso);
    } else {
      setBrInput(formatDateBR(weekStartDate));
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-center sm:justify-between shadow-xs">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)] sm:text-xl">
            {weekLabel}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--text-secondary)]">
            <span>Início (dd/mm/aaaa):</span>
            <input
              type="text"
              inputMode="numeric"
              maxLength={10}
              value={brInput}
              onChange={(e) => setBrInput(e.target.value)}
              onBlur={handleBlur}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleBlur();
                }
              }}
              placeholder="dd/mm/aaaa"
              className="w-24 bg-transparent font-mono text-xs font-medium text-[var(--text-primary)] focus:outline-none"
            />
          </label>

          <button
            type="button"
            onClick={onResetRoutine}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-amber-600 dark:hover:text-amber-300"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Restaurar
          </button>
        </div>
      </div>

      {/* KPIs da Semana */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs">
          <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
            Weekly Tasks
          </span>
          <p className="mt-1.5 font-mono text-2xl font-bold text-cyan-600 dark:text-cyan-400">
            {formatPercent(metrics.weeklyTasksPercent)}
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div
              className="h-full rounded-full bg-cyan-500 transition-all duration-300"
              style={{ width: `${Math.min(100, metrics.weeklyTasksPercent)}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs">
          <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
            Daily Tasks (Seg–Dom)
          </span>
          <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {formatPercent(metrics.dailyTasksAveragePercent)}
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{
                width: `${Math.min(100, metrics.dailyTasksAveragePercent)}%`,
              }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs">
          <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
            Índice Combinado
          </span>
          <p className="mt-1.5 font-mono text-2xl font-bold text-amber-600 dark:text-amber-400">
            {formatPercent(metrics.combinedIndex)}
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div
              className="h-full rounded-full bg-amber-500 transition-all duration-300"
              style={{ width: `${Math.min(100, metrics.combinedIndex)}%` }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
