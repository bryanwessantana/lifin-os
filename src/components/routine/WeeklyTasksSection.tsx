'use client';

import { ArrowRightToLine, ListChecks, Minus, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { calculateWeeklyTasksPercent } from '@/lib/calculations';
import { formatPercent } from '@/lib/format';
import {
  DAYS_OF_WEEK,
  type DayOfWeek,
  type RoutineCategoryConfig,
  type RoutineCategoryId,
  type TaskPriority,
  type WeeklyTask,
} from '@/types/routine';

export interface NewWeeklyTaskPayload {
  title: string;
  category: RoutineCategoryId;
  targetCount: number;
  priority: TaskPriority;
  day?: DayOfWeek;
}

interface WeeklyTasksSectionProps {
  tasks: WeeklyTask[];
  categories: Record<RoutineCategoryId, RoutineCategoryConfig>;
  onAddTask: (payload: NewWeeklyTaskPayload) => void;
  onToggleComplete: (id: string) => void;
  onUpdateCount: (id: string, delta: number) => void;
  onEditTask: (
    id: string,
    updates: { title: string; targetCount: number; priority: TaskPriority },
  ) => void;
  onDeleteTask: (id: string) => void;
  onRolloverUncompleted: () => void;
}

const PRIORITY_BADGE: Record<TaskPriority, string> = {
  ALTA: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 ring-1 ring-rose-500/30',
  MEDIA: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/30',
  BAIXA: 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
};

export function WeeklyTasksSection({
  tasks,
  categories,
  onAddTask,
  onToggleComplete,
  onUpdateCount,
  onEditTask,
  onDeleteTask,
  onRolloverUncompleted,
}: WeeklyTasksSectionProps) {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<RoutineCategoryId>('ESTUDOS');
  const [targetCount, setTargetCount] = useState('1');
  const [priority, setPriority] = useState<TaskPriority>('ALTA');
  const [day, setDay] = useState<DayOfWeek | ''>('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTarget, setEditTarget] = useState('1');
  const [editPriority, setEditPriority] = useState<TaskPriority>('MEDIA');

  const weeklyPercent = calculateWeeklyTasksPercent(tasks);
  const uncompletedCount = tasks.filter((t) => !t.isCompleted).length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedTarget = Math.max(1, Number(targetCount) || 1);
    if (!title.trim()) return;

    onAddTask({
      title: title.trim(),
      category,
      targetCount: parsedTarget,
      priority,
      day: day || undefined,
    });

    setTitle('');
    setTargetCount('1');
    setDay('');
    setIsFormOpen(false);
  };

  const startEdit = (task: WeeklyTask) => {
    setEditingId(task.id);
    setEditTitle(task.title);
    setEditTarget(String(task.targetCount));
    setEditPriority(task.priority);
  };

  const saveEdit = (id: string) => {
    if (!editTitle.trim()) return;
    onEditTask(id, {
      title: editTitle.trim(),
      targetCount: Math.max(1, Number(editTarget) || 1),
      priority: editPriority,
    });
    setEditingId(null);
  };

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-lg shadow-black/20">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
              <ListChecks className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              Weekly Tasks
            </h2>
            <span className="rounded-full bg-cyan-500/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-cyan-700 dark:text-cyan-300">
              {formatPercent(weeklyPercent)}
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Metas e entregas da semana com acompanhamento de progresso.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRolloverUncompleted}
            disabled={tasks.length === 0}
            className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300 transition-colors hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-40"
            title="Avança a semana mantendo apenas as tarefas não concluídas"
          >
            <ArrowRightToLine className="mr-1.5 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />
            Mover {uncompletedCount} não concluída(s) para a próxima semana
          </button>

          <button
            type="button"
            onClick={() => setIsFormOpen((prev) => !prev)}
            className="rounded-xl bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400"
          >
            {isFormOpen ? <X className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" /> : <Plus className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />}
            {isFormOpen ? 'Fechar' : 'Nova tarefa'}
          </button>
        </div>
      </div>

      {isFormOpen && (
        <form
          onSubmit={handleSubmit}
          className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-cyan-500/30 bg-[var(--bg-elevated)] p-4 sm:grid-cols-2 lg:grid-cols-5"
        >
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
              Título da tarefa semanal
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Entregar módulo BYU, 3 treinos..."
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
              Categoria
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as RoutineCategoryId)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
            >
              {Object.values(categories).map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
              Meta (qtd) / Prioridade
            </label>
            <div className="flex gap-1.5">
              <input
                type="number"
                min="1"
                value={targetCount}
                onChange={(e) => setTargetCount(e.target.value)}
                className="w-16 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 font-mono text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
              />
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
              >
                <option value="ALTA">Alta</option>
                <option value="MEDIA">Média</option>
                <option value="BAIXA">Baixa</option>
              </select>
            </div>
          </div>

          <div className="flex items-end gap-2">
            <select
              aria-label="Dia opcional"
              value={day}
              onChange={(e) => setDay(e.target.value as DayOfWeek | '')}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
            >
              <option value="">Qualquer dia</option>
              {DAYS_OF_WEEK.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="shrink-0 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              Salvar
            </button>
          </div>
        </form>
      )}

      <div className="mt-4 space-y-2.5">
        {tasks.length === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--text-muted)]">
            Nenhuma tarefa semanal cadastrada.
          </p>
        ) : (
          tasks.map((task) => {
            const cat = categories[task.category];
            const isEditing = editingId === task.id;
            const pct = task.isCompleted
              ? 100
              : Math.min(
                  100,
                  Math.round((task.completedCount / Math.max(1, task.targetCount)) * 100),
                );

            return (
              <div
                key={task.id}
                className="flex flex-col gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <input
                    type="checkbox"
                    checked={task.isCompleted}
                    onChange={() => onToggleComplete(task.id)}
                    aria-label={`Concluir ${task.title}`}
                    className="mt-1 h-4 w-4 rounded border-slate-600 bg-[var(--bg-subtle)] text-cyan-500 focus:ring-cyan-500 cursor-pointer"
                  />

                  <div className="min-w-0 flex-1">
                    {isEditing ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="min-w-[200px] flex-1 rounded border border-cyan-500/50 bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)] focus:outline-none"
                        />
                        <input
                          type="number"
                          min="1"
                          value={editTarget}
                          onChange={(e) => setEditTarget(e.target.value)}
                          className="w-16 rounded border border-cyan-500/50 bg-[var(--bg-surface)] px-2 py-1 font-mono text-xs text-[var(--text-primary)] focus:outline-none"
                        />
                        <select
                          value={editPriority}
                          onChange={(e) =>
                            setEditPriority(e.target.value as TaskPriority)
                          }
                          className="rounded border border-cyan-500/50 bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)] focus:outline-none"
                        >
                          <option value="ALTA">Alta</option>
                          <option value="MEDIA">Média</option>
                          <option value="BAIXA">Baixa</option>
                        </select>
                      </div>
                    ) : (
                      <>
                        <p
                          className={`text-sm font-medium ${
                            task.isCompleted
                              ? 'line-through text-[var(--text-muted)]'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {task.title}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                          <span
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                          >
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: cat?.color ?? '#22d3ee' }}
                            />
                            {cat?.label ?? task.category}
                          </span>
                          <span className={`rounded px-1.5 py-0.5 font-medium ${PRIORITY_BADGE[task.priority]}`}>
                            {task.priority}
                          </span>
                          {task.day && (
                            <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[var(--text-secondary)]">
                              {task.day}
                            </span>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                  {/* Contador e % */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onUpdateCount(task.id, -1)}
                      disabled={task.completedCount <= 0}
                      aria-label="Diminuir progresso"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]/60 hover:text-[var(--text-primary)] disabled:opacity-40"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="font-mono text-xs text-[var(--text-primary)]">
                      {task.completedCount}/{task.targetCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateCount(task.id, 1)}
                      disabled={task.completedCount >= task.targetCount}
                      aria-label="Aumentar progresso"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]/60 hover:text-[var(--text-primary)] disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-11 text-right font-mono text-xs font-semibold text-cyan-700 dark:text-cyan-300">
                      {pct}%
                    </span>
                  </div>

                  {/* Ações */}
                  {isEditing ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => saveEdit(task.id)}
                        className="rounded bg-emerald-500/20 px-2 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300"
                      >
                        Salvar
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded bg-[var(--bg-subtle)] px-2 py-1 text-xs text-[var(--text-secondary)]"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEdit(task)}
                        aria-label={`Editar ${task.title}`}
                        title="Editar"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-cyan-700 dark:hover:text-cyan-300"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        aria-label={`Excluir ${task.title}`}
                        title="Excluir"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-700 dark:hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
