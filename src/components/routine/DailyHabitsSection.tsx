'use client';

import { Check, Dot, Palette, Plus, Repeat, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/Table';
import { useLifeOs } from '@/context/LifeOsContext';
import {
  calculateDailyHabitPercent,
  calculateDailyTasksWeeklyAverage,
} from '@/lib/calculations';
import { cn } from '@/lib/cn';
import { formatPercent } from '@/lib/format';
import { RoutineCategoriesManager } from './RoutineCategoriesManager';
import {
  DAYS_OF_WEEK,
  type DailyHabit,
  type DayOfWeek,
  type RoutineCategoryConfig,
  type RoutineCategoryId,
} from '@/types/routine';

interface DailyHabitsSectionProps {
  habits: DailyHabit[];
  categories: Record<string, RoutineCategoryConfig>;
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
  const { accountProfile, density, updateRoutineCategory, addRoutineCategory, deleteRoutineCategory } = useLifeOs();
  const isEn = accountProfile.language === 'en';
  const rowPad = density === 'compact' ? 'py-2' : 'py-3';

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isCatsOpen, setIsCatsOpen] = useState(false);
  const [title, setTitle] = useState('');
  const categoryList = Object.values(categories);
  const defaultCatId = (categoryList[0]?.id ?? 'TREINO_SAUDE') as RoutineCategoryId;
  const [category, setCategory] = useState<RoutineCategoryId>(defaultCatId);
  const effectiveCategory = category in categories ? category : defaultCatId;
  const [targetDays, setTargetDays] = useState('7');

  const weeklyAverage = calculateDailyTasksWeeklyAverage(habits);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddHabit({
      title: title.trim(),
      category: effectiveCategory,
      targetDaysPerWeek: Math.min(7, Math.max(1, Number(targetDays) || 7)),
    });
    setTitle('');
    setTargetDays('7');
    setIsFormOpen(false);
  };

  return (
    <Card>
      <CardHeader
        icon={<Repeat />}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {isEn ? 'Daily Habits' : 'Hábitos Diários'}
            <Badge tone="emerald" className="font-mono">
              {isEn ? 'Avg' : 'Média'}: {formatPercent(weeklyAverage)}
            </Badge>
          </span>
        }
        description={
          isEn
            ? 'Check off each completed day to automatically update your weekly average.'
            : 'Marque cada dia concluído para atualizar automaticamente a média semanal.'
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
              {isFormOpen ? (isEn ? 'Close' : 'Fechar') : isEn ? 'New habit' : 'Novo hábito'}
            </Button>
          </>
        }
      />

      {isCatsOpen && (
        <CardContent className="border-b border-[var(--border-subtle)]">
          <RoutineCategoriesManager
            scope="daily"
            categories={categories}
            onUpdateCategory={(id, updates) => updateRoutineCategory(id, updates, 'daily')}
            onAddCategory={(payload) => addRoutineCategory(payload, 'daily')}
            onDeleteCategory={(id) => deleteRoutineCategory(id, 'daily')}
          />
        </CardContent>
      )}

      {isFormOpen && (
        <CardContent className="border-b border-[var(--border-subtle)]">
          <form
            onSubmit={handleSubmit}
            className="grid grid-cols-1 gap-3.5 rounded-2xl bg-[var(--bg-elevated)] p-4 sm:grid-cols-4"
          >
            <div className="sm:col-span-2">
              <label
                htmlFor="dh-new-title"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Nome do hábito
              </label>
              <Input
                id="dh-new-title"
                inputSize="sm"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Meditação 10min, Zero açúcar…"
              />
            </div>

            <div>
              <label
                htmlFor="dh-new-cat"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Categoria
              </label>
              <Select
                id="dh-new-cat"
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

            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label
                  htmlFor="dh-new-days"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Meta (dias)
                </label>
                <Input
                  id="dh-new-days"
                  inputSize="sm"
                  type="number"
                  min={1}
                  max={7}
                  value={targetDays}
                  onChange={(e) => setTargetDays(e.target.value)}
                  className="font-mono"
                />
              </div>
              <Button type="submit" variant="success" size="sm">
                Salvar
              </Button>
            </div>
          </form>
        </CardContent>
      )}

      <CardContent className={habits.length === 0 ? 'p-5' : 'p-0'}>
        {habits.length === 0 ? (
          <EmptyState
            compact
            icon={<Repeat />}
            title="Nenhum hábito diário cadastrado"
            description="Cadastre hábitos recorrentes de saúde, estudo ou foco para acompanhar sua constância de segunda a domingo."
            action={
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsFormOpen(true)}
                icon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Novo hábito
              </Button>
            }
          />
        ) : (
        <Table className="min-w-[720px]">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Hábito</TableHead>
              {DAYS_OF_WEEK.map((day) => (
                <TableHead key={day} className="px-2 text-center">
                  {day}
                </TableHead>
              ))}
              <TableHead className="text-right">% Semana</TableHead>
              <TableHead className="text-right">Ação</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {habits.map((habit) => {
              const pct = calculateDailyHabitPercent(habit);
              const cat = categories[habit.category];

              return (
                <TableRow key={habit.id}>
                  <TableCell className={rowPad}>
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: cat?.color ?? '#10b981' }}
                      />
                      <div>
                        <span className="text-sm font-medium text-[var(--text-primary)]">
                          {habit.title}
                        </span>
                        <span className="block text-[11px] text-[var(--text-muted)]">
                          {cat?.label ?? habit.category} · Meta: {habit.targetDaysPerWeek}d
                        </span>
                      </div>
                    </div>
                  </TableCell>

                  {DAYS_OF_WEEK.map((day) => {
                    const checked = habit.days[day];
                    return (
                      <TableCell key={day} className={cn(rowPad, 'px-2 text-center')}>
                        <button
                          type="button"
                          onClick={() => onToggleHabitDay(habit.id, day)}
                          aria-label={`${habit.title} - ${day}`}
                          aria-pressed={checked}
                          className={cn(
                            'inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border text-xs font-bold transition-colors',
                            checked
                              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
                          )}
                        >
                          {checked ? (
                            <Check className="h-3.5 w-3.5" strokeWidth={3} />
                          ) : (
                            <Dot className="h-4 w-4" />
                          )}
                        </button>
                      </TableCell>
                    );
                  })}

                  <TableCell className={cn(rowPad, 'text-right font-mono text-xs font-semibold')}>
                    <Badge
                      tone={pct >= 80 ? 'emerald' : pct >= 50 ? 'cyan' : 'amber'}
                      className="font-mono"
                    >
                      {formatPercent(pct)}
                    </Badge>
                  </TableCell>

                  <TableCell className={cn(rowPad, 'text-right')}>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => onDeleteHabit(habit.id)}
                      aria-label={`Excluir ${habit.title}`}
                      title="Excluir"
                      className="text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                      icon={<Trash2 className="h-3.5 w-3.5" />}
                    />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        )}
      </CardContent>
    </Card>
  );
}
