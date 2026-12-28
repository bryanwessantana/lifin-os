'use client';

import { RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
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
      <Card className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)] sm:text-xl">
            {weekLabel}
          </h1>
          <Button
            variant="ghost"
            size="sm"
            onClick={onResetRoutine}
            className="h-9 sm:hidden"
            icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Restaurar
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:justify-end">
          <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start">
            <label
              htmlFor="routine-week-start"
              className="text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap"
            >
              Início (dd/mm/aaaa)
            </label>
            <Input
              id="routine-week-start"
              inputSize="sm"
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
              className="h-10 w-32 font-mono sm:h-9 sm:w-28"
            />
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={onResetRoutine}
            className="hidden h-9 sm:inline-flex"
            icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Restaurar
          </Button>
        </div>
      </Card>

      {/* KPIs da Semana */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <span className="text-xs font-medium text-[var(--text-muted)]">Weekly Tasks</span>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
            {formatPercent(metrics.weeklyTasksPercent)}
          </p>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div
              className="h-full rounded-full bg-cyan-500 transition-all duration-300"
              style={{ width: `${Math.min(100, metrics.weeklyTasksPercent)}%` }}
            />
          </div>
        </Card>

        <Card className="p-5">
          <span className="text-xs font-medium text-[var(--text-muted)]">
            Daily Tasks (Seg–Dom)
          </span>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
            {formatPercent(metrics.dailyTasksAveragePercent)}
          </p>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${Math.min(100, metrics.dailyTasksAveragePercent)}%` }}
            />
          </div>
        </Card>

        <Card className="p-5">
          <span className="text-xs font-medium text-[var(--text-muted)]">Índice Combinado</span>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
            {formatPercent(metrics.combinedIndex)}
          </p>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div
              className="h-full rounded-full bg-amber-500 transition-all duration-300"
              style={{ width: `${Math.min(100, metrics.combinedIndex)}%` }}
            />
          </div>
        </Card>
      </div>
    </section>
  );
}
