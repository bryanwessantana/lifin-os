'use client';

import { Activity } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { useLifeOs } from '@/context/LifeOsContext';
import type {
  AdherencePeriodPoint,
  PeriodAdherenceSnapshots,
} from '@/lib/calculations';
import { cn } from '@/lib/cn';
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
  { label: '50/50', weekly: 50, daily: 50 },
  { label: '60/40', weekly: 60, daily: 40 },
  { label: '70/30', weekly: 70, daily: 30 },
  { label: '40/60', weekly: 40, daily: 60 },
];

export function RoutineAdherenceCard({
  snapshots,
  completedWeeklyCount,
  totalWeeklyCount,
  habitsCount,
  prefs,
  onUpdatePrefs,
}: RoutineAdherenceCardProps) {
  const { accountProfile } = useLifeOs();
  const isEn = accountProfile.language === 'en';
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
    <Card>
      <CardHeader
        icon={<Activity />}
        title={isEn ? 'Routine Adherence in Period' : 'Aderência da Rotina no Período'}
        description={
          isEn
            ? 'Comparison between Weekly Tasks, Daily Habits, Combined Index, and consistency target.'
            : 'Comparativo entre Tarefas Semanais, Hábitos Diários, Índice Combinado e meta de constância.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5">
              <label
                htmlFor="consistency-target-input"
                className="text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap"
              >
                Meta (%)
              </label>
              <Input
                id="consistency-target-input"
                inputSize="sm"
                type="number"
                min={10}
                max={100}
                value={prefs.consistencyTargetPercent}
                onChange={(e) =>
                  onUpdatePrefs({
                    consistencyTargetPercent: Math.min(
                      100,
                      Math.max(10, Number(e.target.value) || 85),
                    ),
                  })
                }
                className="w-16 text-right font-mono"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap">
                {isEn ? 'W/D' : 'Pesos'}
              </span>
              <div
                role="group"
                aria-label={isEn ? 'Weekly vs. Daily weights' : 'Pesos Tarefas vs. Hábitos'}
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1"
              >
                {WEIGHT_PRESETS.map((preset) => {
                  const active =
                    prefs.weeklyWeight === preset.weekly &&
                    prefs.dailyWeight === preset.daily;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        onUpdatePrefs({
                          weeklyWeight: preset.weekly,
                          dailyWeight: preset.daily,
                        })
                      }
                      className={cn(
                        'min-h-[32px] cursor-pointer rounded-lg px-2.5 py-1 font-mono text-[11px] font-medium transition-colors',
                        active
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        }
      />

      <CardContent className="space-y-6">
        {/* Comparação Lado a Lado */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-xl bg-[var(--bg-elevated)] p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>
                {isEn ? 'Weekly Tasks' : 'Tarefas Semanais'} ({prefs.weeklyWeight}%)
              </span>
              <span>
                {completedWeeklyCount} de {totalWeeklyCount}
              </span>
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
              {formatPercent(snapshots.weeklyPercent)}
            </p>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className="h-full rounded-full bg-cyan-500 transition-all duration-300"
                style={{ width: `${Math.min(100, snapshots.weeklyPercent)}%` }}
              />
            </div>
          </div>

          <div className="rounded-xl bg-[var(--bg-elevated)] p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>
                {isEn ? 'Daily Habits' : 'Hábitos Diários'} ({prefs.dailyWeight}%)
              </span>
              <span>
                {habitsCount} {habitsCount === 1 ? 'hábito' : 'hábitos'}
              </span>
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
              {formatPercent(snapshots.dailyPercent)}
            </p>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${Math.min(100, snapshots.dailyPercent)}%` }}
              />
            </div>
          </div>

          <div className="rounded-xl bg-[var(--bg-elevated)] p-4">
            <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
              <span>Índice Combinado</span>
              <Badge tone={isTargetMet ? 'emerald' : 'amber'} className="font-mono">
                {isTargetMet
                  ? `+${formatPercent(gapToTarget)}`
                  : `${formatPercent(gapToTarget)}`}
              </Badge>
            </div>
            <p
              className={cn(
                'mt-2 font-mono text-2xl font-semibold tabular-nums',
                isTargetMet
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400',
              )}
            >
              {formatPercent(snapshots.combinedIndex)}
            </p>
            <div className="relative mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className={cn(
                  'h-full rounded-full transition-all duration-300',
                  isTargetMet ? 'bg-emerald-500' : 'bg-amber-500',
                )}
                style={{ width: `${Math.min(100, snapshots.combinedIndex)}%` }}
              />
              <div
                className="absolute bottom-0 top-0 w-0.5 bg-[var(--text-primary)]/70"
                style={{ left: `${Math.min(100, target)}%` }}
                title={`Meta de constância: ${target}%`}
              />
            </div>
          </div>
        </div>

        {/* Evolução por Horizonte */}
        <div className="space-y-4 border-t border-[var(--border-subtle)] pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Histórico &amp; Evolução vs. Meta ({target}%)
            </span>

            <Tabs
              value={horizon}
              onValueChange={(v) => setHorizon(v as HorizonTab)}
              className="space-y-0"
            >
              <TabsList aria-label="Horizonte de evolução">
                <TabsTrigger value="SEMANAL">Semanal</TabsTrigger>
                <TabsTrigger value="TRIMESTRAL">Trimestral</TabsTrigger>
                <TabsTrigger value="SEMESTRAL">Semestral</TabsTrigger>
                <TabsTrigger value="ANUAL">Anual</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="space-y-3">
            {activeSeries.map((pt) => {
              const met = pt.percent >= target;
              return (
                <div key={pt.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--text-primary)]">{pt.label}</span>
                    <Badge tone={met ? 'emerald' : 'amber'} className="font-mono">
                      {formatPercent(pt.percent)}
                    </Badge>
                  </div>
                  <div className="relative h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-300',
                        met ? 'bg-emerald-500' : 'bg-cyan-500',
                      )}
                      style={{ width: `${Math.min(100, pt.percent)}%` }}
                    />
                    <div
                      className="absolute bottom-0 top-0 w-0.5 bg-[var(--text-primary)]/60"
                      style={{ left: `${Math.min(100, target)}%` }}
                      title={`Meta: ${target}%`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
