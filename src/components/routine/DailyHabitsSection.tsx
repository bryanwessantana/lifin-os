'use client';

import { Check, Dot, Plus, Repeat, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useLifeOs } from '@/context/LifeOsContext';
import {
  calculateDailyHabitPercent,
  calculateDailyTasksWeeklyAverage,
} from '@/lib/calculations';
import { formatPercent } from '@/lib/format';
import {
  DAYS_OF_WEEK,
  type DailyHabit,
  type DayOfWeek,
  type RoutineCategoryConfig,
  type RoutineCategoryId,
} from '@/types/routine';

interface DailyHabitsSectionProps {
  habits: DailyHabit[];
  categories: Record<RoutineCategoryId, RoutineCategoryConfig>;
  onToggleHabitDay: (habitId: string, day: DayOfWeek) => void;
  onAddHabit: (payload: {
    title: string;
    category: RoutineCategoryId;
    targetDaysPerWeek: number;
  }) => void;
  onDeleteHabit: (habitId: string) => void;
}

export function DailyHabitsSection({
  habits,
  categories,
  onToggleHabitDay,
  onAddHabit,
  onDeleteHabit,
}: DailyHabitsSectionProps) {
  const { density } = useLifeOs();
  const rowPad = density === 'compact' ? 'py-1.5' : 'py-2.5';

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<RoutineCategoryId>('TREINO_SAUDE');
  const [targetDays, setTargetDays] = useState('7');

  const weeklyAverage = calculateDailyTasksWeeklyAverage(habits);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddHabit({
      title: title.trim(),
      category,
      targetDaysPerWeek: Math.min(7, Math.max(1, Number(targetDays) || 7)),
    });
    setTitle('');
    setTargetDays('7');
    setIsFormOpen(false);
  };

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-lg shadow-black/20">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
              <Repeat className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              Daily Tasks (Hábitos Seg–Dom)
            </h2>
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              Média: {formatPercent(weeklyAverage)}
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Marque cada dia concluído para atualizar automaticamente a média semanal.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsFormOpen((prev) => !prev)}
          className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400"
        >
          {isFormOpen ? <X className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" /> : <Plus className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />}
          {isFormOpen ? 'Fechar' : 'Novo hábito'}
        </button>
      </div>

      {isFormOpen && (
        <form
          onSubmit={handleSubmit}
          className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-emerald-500/30 bg-[var(--bg-elevated)] p-4 sm:grid-cols-4"
        >
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
              Nome do hábito
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Meditação 10min, Zero açúcar..."
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
              Categoria
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as RoutineCategoryId)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
            >
              {Object.values(categories).map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                Meta (dias)
              </label>
              <input
                type="number"
                min="1"
                max="7"
                value={targetDays}
                onChange={(e) => setTargetDays(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              Salvar
            </button>
          </div>
        </form>
      )}

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
              <th className="py-2.5 pr-3 font-medium">Hábito</th>
              {DAYS_OF_WEEK.map((day) => (
                <th key={day} className="px-2 py-2.5 text-center font-medium">
                  {day}
                </th>
              ))}
              <th className="px-3 py-2.5 text-right font-medium">% Semana</th>
              <th className="py-2.5 pl-2 text-right font-medium">Ação</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {habits.map((habit) => {
              const pct = calculateDailyHabitPercent(habit);
              const cat = categories[habit.category];

              return (
                <tr key={habit.id} className="hover:bg-slate-800/25">
                  <td className={`${rowPad} pr-3`}>
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: cat?.color ?? '#10b981' }}
                      />
                      <div>
                        <span className="text-xs font-medium text-[var(--text-primary)] sm:text-sm">
                          {habit.title}
                        </span>
                        <span className="block text-[10px] text-[var(--text-muted)]">
                          {cat?.label ?? habit.category} · Meta: {habit.targetDaysPerWeek}d
                        </span>
                      </div>
                    </div>
                  </td>

                  {DAYS_OF_WEEK.map((day) => {
                    const checked = habit.days[day];
                    return (
                      <td key={day} className="px-2 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => onToggleHabitDay(habit.id, day)}
                          aria-label={`${habit.title} - ${day}`}
                          aria-pressed={checked}
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border text-xs font-bold transition-colors ${
                            checked
                              ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-slate-600 hover:border-slate-600 hover:text-[var(--text-secondary)]'
                          }`}
                        >
                          {checked ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : <Dot className="h-4 w-4" />}
                        </button>
                      </td>
                    );
                  })}

                  <td className="px-3 py-2.5 text-right font-mono text-xs font-semibold">
                    <span
                      className={
                        pct >= 80
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : pct >= 50
                            ? 'text-cyan-700 dark:text-cyan-300'
                            : 'text-amber-600 dark:text-amber-400'
                      }
                    >
                      {formatPercent(pct)}
                    </span>
                  </td>

                  <td className="py-2.5 pl-2 text-right">
                    <button
                      type="button"
                      onClick={() => onDeleteHabit(habit.id)}
                      aria-label={`Excluir ${habit.title}`}
                      title="Excluir"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-700 dark:hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
