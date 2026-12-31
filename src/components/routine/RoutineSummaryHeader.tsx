'use client';

import { CheckCircle2, Flame, RotateCcw, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { DatePicker } from '@/components/ui/DatePicker';
import { StatTile } from '@/components/ui/StatTile';
import { useLifeOs } from '@/context/LifeOsContext';
import type { WeeklyRoutineMetrics } from '@/lib/calculations';
import { formatWeekRangeLabel } from '@/lib/dateUtils';
import { formatPercent } from '@/lib/format';

interface RoutineWeekControlsProps {
  weekStartDate: string;
  onChangeWeekStartDate: (isoDate: string) => void;
  onResetRoutine: () => void;
}

/**
 * Controles compactos de intervalo da semana (Seg–Dom clicável com DatePicker) + Restaurar,
 * alinhados à direita na barra de abas da Rotina.
 */
export function RoutineWeekControls({
  weekStartDate,
  onChangeWeekStartDate,
  onResetRoutine,
}: RoutineWeekControlsProps) {
  const { accountProfile } = useLifeOs();
  const isEn = accountProfile.language === 'en';
  const weekRangeLabel = formatWeekRangeLabel(weekStartDate, accountProfile.language);

  return (
    <div className="flex w-full items-center gap-2 sm:w-auto">
      <div className="min-w-0 flex-1 sm:w-auto sm:min-w-[188px] sm:flex-none">
        <DatePicker
          id="routine-week-start"
          size="sm"
          align="right"
          value={weekStartDate}
          displayValue={weekRangeLabel}
          onChange={onChangeWeekStartDate}
          ariaLabel={
            isEn
              ? 'Week range — click to switch week'
              : 'Intervalo da semana — clique para trocar de semana'
          }
        />
      </div>
      <Button
        variant="outline"
        size="sm"
        onClick={onResetRoutine}
        title={isEn ? 'Restore default routine' : 'Restaurar rotina padrão'}
        icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
      >
        {isEn ? 'Restore' : 'Restaurar'}
      </Button>
    </div>
  );
}

interface RoutineSummaryHeaderProps {
  metrics: WeeklyRoutineMetrics;
  completedWeeklyTasks: number;
  totalWeeklyTasks: number;
  totalHabits: number;
  showKpis?: boolean;
}

export function RoutineSummaryHeader({
  metrics,
  completedWeeklyTasks,
  totalWeeklyTasks,
  totalHabits,
  showKpis = true,
}: RoutineSummaryHeaderProps) {
  const { accountProfile } = useLifeOs();
  const isEn = accountProfile.language === 'en';

  if (!showKpis) return null;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <StatTile
        label={isEn ? 'Weekly Tasks' : 'Tarefas da Semana'}
        value={formatPercent(metrics.weeklyTasksPercent)}
        tone="cyan"
        icon={<CheckCircle2 />}
        hint={
          isEn
            ? `${completedWeeklyTasks} of ${totalWeeklyTasks} completed`
            : `${completedWeeklyTasks} de ${totalWeeklyTasks} ${totalWeeklyTasks === 1 ? 'concluída' : 'concluídas'}`
        }
      />

      <StatTile
        label={isEn ? 'Habits (Avg)' : 'Hábitos (Média)'}
        value={formatPercent(metrics.dailyTasksAveragePercent)}
        tone="emerald"
        icon={<Flame />}
        hint={
          isEn
            ? `${totalHabits} ${totalHabits === 1 ? 'habit tracked' : 'habits tracked'}`
            : `${totalHabits} ${totalHabits === 1 ? 'hábito acompanhado' : 'hábitos acompanhados'}`
        }
      />

      <StatTile
        label={isEn ? 'Combined Index' : 'Índice Combinado'}
        value={formatPercent(metrics.combinedIndex)}
        tone="neutral"
        icon={<Sparkles />}
        hint={
          isEn
            ? 'Weighted average of tasks + habits'
            : 'Média ponderada de tarefas + hábitos'
        }
      />
    </div>
  );
}
