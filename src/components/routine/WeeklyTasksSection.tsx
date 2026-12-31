'use client';

import { ArrowRight, ArrowRightToLine, ListChecks, Minus, Palette, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useLifeOs } from '@/context/LifeOsContext';
import { calculateWeeklyTasksPercent } from '@/lib/calculations';
import { cn } from '@/lib/cn';
import { formatPercent } from '@/lib/format';
import { RoutineCategoriesManager } from './RoutineCategoriesManager';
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
  categories: Record<string, RoutineCategoryConfig>;
  onAddTask: (payload: NewWeeklyTaskPayload) => void;
  onToggleComplete: (id: string) => void;
  onUpdateCount: (id: string, delta: number) => void;
  onEditTask: (
    id: string,
    updates: { title: string; targetCount: number; priority: TaskPriority },
  ) => void;
  onDeleteTask: (id: string) => void;
  onMoveToNextWeek: (id: string) => void;
  onRolloverUncompleted: () => void;
}

const PRIORITY_TONE: Record<TaskPriority, BadgeTone> = {
  ALTA: 'rose',
  MEDIA: 'amber',
  BAIXA: 'neutral',
};

export function WeeklyTasksSection({
  tasks,
  categories,
  onAddTask,
  onToggleComplete,
  onUpdateCount,
  onEditTask,
  onDeleteTask,
  onMoveToNextWeek,
  onRolloverUncompleted,
}: WeeklyTasksSectionProps) {
  const { accountProfile, updateRoutineCategory, addRoutineCategory, deleteRoutineCategory } = useLifeOs();
  const isEn = accountProfile.language === 'en';
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isCatsOpen, setIsCatsOpen] = useState(false);
  const [title, setTitle] = useState('');
  const categoryList = Object.values(categories);
  const defaultCatId = (categoryList[0]?.id ?? 'ESTUDOS') as RoutineCategoryId;
  const [category, setCategory] = useState<RoutineCategoryId>(defaultCatId);
  const effectiveCategory = category in categories ? category : defaultCatId;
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
      category: effectiveCategory,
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
    <Card>
      <CardHeader
        icon={<ListChecks />}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {isEn ? 'Weekly Tasks' : 'Tarefas Semanais'}
            <Badge tone="cyan" className="font-mono">
              {formatPercent(weeklyPercent)}
            </Badge>
          </span>
        }
        description={
          isEn
            ? 'Weekly goals and deliverables with progress tracking.'
            : 'Metas e entregas da semana com acompanhamento de progresso.'
        }
        actions={
          <>
            <Button
              variant={isCatsOpen ? 'secondary' : 'outline'}
              size="sm"
              className="w-full sm:w-auto"
              onClick={() => setIsCatsOpen((prev) => !prev)}
              icon={<Palette className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              {isCatsOpen
                ? isEn
                  ? 'Hide categories'
                  : 'Ocultar categorias'
                : isEn
                  ? 'Categories'
                  : 'Categorias'}
            </Button>
            <Button
              variant={isFormOpen ? 'outline' : 'primary'}
              size="sm"
              className="w-full sm:w-auto"
              onClick={() => setIsFormOpen((prev) => !prev)}
              icon={
                isFormOpen ? (
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                )
              }
            >
              {isFormOpen ? (isEn ? 'Close' : 'Fechar') : isEn ? 'New task' : 'Nova tarefa'}
            </Button>
          </>
        }
      />

      <CardContent className="space-y-4">
        {isCatsOpen && (
          <RoutineCategoriesManager
            scope="weekly"
            categories={categories}
            onUpdateCategory={updateRoutineCategory}
            onAddCategory={addRoutineCategory}
            onDeleteCategory={deleteRoutineCategory}
          />
        )}

        {isFormOpen && (
          <form
            onSubmit={handleSubmit}
            className="grid grid-cols-1 gap-3.5 rounded-2xl bg-[var(--bg-elevated)] p-4 sm:grid-cols-2 lg:grid-cols-5"
          >
            <div className="sm:col-span-2">
              <label
                htmlFor="wt-new-title"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Título da tarefa semanal
              </label>
              <Input
                id="wt-new-title"
                inputSize="sm"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Entregar projeto, 3 treinos, faculdade / curso…"
              />
            </div>

            <div>
              <label
                htmlFor="wt-new-cat"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Categoria
              </label>
              <Select
                id="wt-new-cat"
                selectSize="sm"
                value={effectiveCategory}
                onChange={(e) => setCategory(e.target.value as RoutineCategoryId)}
              >
                {Object.values(categories).map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label
                htmlFor="wt-new-target"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Meta / Prioridade
              </label>
              <div className="flex gap-2">
                <Input
                  id="wt-new-target"
                  inputSize="sm"
                  type="number"
                  min={1}
                  value={targetCount}
                  onChange={(e) => setTargetCount(e.target.value)}
                  className="w-16 font-mono"
                />
                <Select
                  selectSize="sm"
                  aria-label="Prioridade da tarefa"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                >
                  <option value="ALTA">Alta</option>
                  <option value="MEDIA">Média</option>
                  <option value="BAIXA">Baixa</option>
                </Select>
              </div>
            </div>

            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <Select
                  selectSize="sm"
                  aria-label="Dia opcional"
                  value={day}
                  onChange={(e) => setDay(e.target.value as DayOfWeek | '')}
                >
                  <option value="">Qualquer dia</option>
                  {DAYS_OF_WEEK.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </Select>
              </div>
              <Button type="submit" variant="success" size="sm">
                Salvar
              </Button>
            </div>
          </form>
        )}

        {tasks.length === 0 ? (
          <EmptyState
            compact
            icon={<ListChecks />}
            title="Nenhuma tarefa semanal cadastrada"
            description="Adicione entregas, metas de estudo, saúde ou projetos para acompanhar seu avanço na semana."
            action={
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsFormOpen(true)}
                icon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Nova tarefa
              </Button>
            }
          />
        ) : (
          <div className="divide-y divide-[var(--border-subtle)] rounded-2xl border border-[var(--border-subtle)]">
            {tasks.map((task) => {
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
                  className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-[var(--bg-elevated)]/60 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <input
                      type="checkbox"
                      checked={task.isCompleted}
                      onChange={() => onToggleComplete(task.id)}
                      aria-label={`Concluir ${task.title}`}
                      className="mt-1 h-4 w-4 cursor-pointer rounded border-[var(--border-strong)] accent-cyan-600"
                    />

                    <div className="min-w-0 flex-1">
                      {isEditing ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <Input
                            inputSize="sm"
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            aria-label="Título da tarefa"
                            className="min-w-[200px] flex-1"
                          />
                          <Input
                            inputSize="sm"
                            type="number"
                            min={1}
                            value={editTarget}
                            onChange={(e) => setEditTarget(e.target.value)}
                            aria-label="Meta numérica"
                            className="w-16 font-mono"
                          />
                          <div className="w-28">
                            <Select
                              selectSize="sm"
                              aria-label="Prioridade"
                              value={editPriority}
                              onChange={(e) => setEditPriority(e.target.value as TaskPriority)}
                            >
                              <option value="ALTA">Alta</option>
                              <option value="MEDIA">Média</option>
                              <option value="BAIXA">Baixa</option>
                            </Select>
                          </div>
                        </div>
                      ) : (
                        <>
                          <p
                            className={cn(
                              'text-sm font-medium',
                              task.isCompleted
                                ? 'text-[var(--text-muted)] line-through'
                                : 'text-[var(--text-primary)]',
                            )}
                          >
                            {task.title}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <Badge tone="neutral">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: cat?.color ?? '#0891b2' }}
                              />
                              {cat?.label ?? task.category}
                            </Badge>
                            <Badge tone={PRIORITY_TONE[task.priority]}>{task.priority}</Badge>
                            {task.day && <Badge tone="neutral">{task.day}</Badge>}
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                    {/* Contador e % */}
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="icon-sm"
                        onClick={() => onUpdateCount(task.id, -1)}
                        disabled={task.completedCount <= 0}
                        aria-label="Diminuir progresso"
                        icon={<Minus className="h-3.5 w-3.5" />}
                      />
                      <span className="min-w-[2.25rem] text-center sm:min-w-[3rem] font-mono text-xs text-[var(--text-primary)] tabular-nums">
                        {task.completedCount}/{task.targetCount}
                      </span>
                      <Button
                        variant="outline"
                        size="icon-sm"
                        onClick={() => onUpdateCount(task.id, 1)}
                        disabled={task.completedCount >= task.targetCount}
                        aria-label="Aumentar progresso"
                        icon={<Plus className="h-3.5 w-3.5" />}
                      />
                      <span className="hidden w-11 text-right font-mono text-xs font-semibold text-[var(--text-secondary)] tabular-nums sm:inline">
                        {pct}%
                      </span>
                    </div>

                    {/* Ações */}
                    {isEditing ? (
                      <div className="flex items-center gap-1.5">
                        <Button variant="success" size="xs" onClick={() => saveEdit(task.id)}>
                          Salvar
                        </Button>
                        <Button variant="ghost" size="xs" onClick={() => setEditingId(null)}>
                          Cancelar
                        </Button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1">
                        {!task.isCompleted && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => onMoveToNextWeek(task.id)}
                            aria-label={
                              isEn
                                ? `Move ${task.title} to next week`
                                : `Mover ${task.title} para a próxima semana`
                            }
                            title={isEn ? 'Move to next week' : 'Mover para a próxima semana'}
                            icon={<ArrowRightToLine className="h-3.5 w-3.5" />}
                          />
                        )}
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => startEdit(task)}
                          aria-label={`Editar ${task.title}`}
                          title="Editar"
                          icon={<Pencil className="h-3.5 w-3.5" />}
                        />
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => onDeleteTask(task.id)}
                          aria-label={`Excluir ${task.title}`}
                          title="Excluir"
                          className="text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                          icon={<Trash2 className="h-3.5 w-3.5" />}
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {uncompletedCount > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2">
                <span className="text-xs text-[var(--text-muted)]">
                  {isEn
                    ? `${uncompletedCount} open ${uncompletedCount === 1 ? 'task' : 'tasks'}`
                    : `${uncompletedCount} ${uncompletedCount === 1 ? 'tarefa em aberto' : 'tarefas em aberto'}`}
                </span>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={onRolloverUncompleted}
                  title={
                    isEn
                      ? 'Opens next week with every open task. Completed tasks stay in this week.'
                      : 'Abre a próxima semana com todas as tarefas em aberto. As concluídas ficam nesta.'
                  }
                >
                  {isEn ? 'Start next week with them' : 'Abrir próxima semana com elas'}
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Button>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
