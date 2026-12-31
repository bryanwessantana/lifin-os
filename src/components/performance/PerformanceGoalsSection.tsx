'use client';

import { Minus, Pencil, Plus, Target, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { DatePicker } from '@/components/ui/DatePicker';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useLifeOs } from '@/context/LifeOsContext';
import { calculatePerformanceGoalPercent } from '@/lib/calculations';
import { cn } from '@/lib/cn';
import { formatDateBR, formatPercent } from '@/lib/format';
import type { GoalStatus, PerformanceArea, PerformanceGoal } from '@/types/routine';

const BUILTIN_AREA_LABELS: Record<PerformanceArea, string> = {
  SAUDE: 'Saúde',
  CARREIRA_TECH: 'Carreira / Trabalho',
  EDUCACAO: 'Educação / Cursos',
  ESPIRITUAL: 'Propósito / Bem-estar',
  FINANCAS: 'Finanças',
};

const EXTRA_PRESET_AREAS = [
  'Projetos Pessoais',
  'Relacionamentos & Família',
  'Criatividade & Hobbies',
  'Idiomas',
] as const;

const NEW_AREA_SENTINEL = '__NEW_AREA__';

const GOAL_STATUS_CARD_STYLE: Record<GoalStatus, string> = {
  ATRASADA:
    'border-rose-500/45 bg-rose-500/[0.03] dark:border-rose-500/40 dark:bg-rose-500/[0.04]',
  CONCLUIDA:
    'border-emerald-500/45 bg-emerald-500/[0.03] dark:border-emerald-500/40 dark:bg-emerald-500/[0.04]',
  EM_ANDAMENTO:
    'border-amber-500/40 bg-amber-500/[0.02] dark:border-amber-500/35',
  PLANEJADA: 'border-[var(--border-subtle)] bg-[var(--bg-surface)]',
};

function isBuiltinArea(value: string): value is PerformanceArea {
  return value in BUILTIN_AREA_LABELS;
}

export function PerformanceGoalsSection() {
  const {
    routineData,
    addPerformanceGoal,
    editPerformanceGoal,
    deletePerformanceGoal,
    updatePerformanceGoal,
    performancePrefs,
    updatePerformancePrefs,
    accountProfile,
  } = useLifeOs();
  const performanceGoals = routineData.performanceGoals;
  const isEn = accountProfile.language === 'en';

  const [isNewGoalOpen, setIsNewGoalOpen] = useState(false);
  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [newGoalAreaChoice, setNewGoalAreaChoice] = useState<string>('SAUDE');
  const [newGoalCustomArea, setNewGoalCustomArea] = useState('');
  const [newGoalTarget, setNewGoalTarget] = useState('12');
  const [newGoalDeadline, setNewGoalDeadline] = useState('2026-12-31');

  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [editGoalTitle, setEditGoalTitle] = useState('');
  const [editGoalAreaChoice, setEditGoalAreaChoice] = useState<string>('SAUDE');
  const [editGoalCustomArea, setEditGoalCustomArea] = useState('');
  const [editGoalMetric, setEditGoalMetric] = useState('');
  const [editGoalTarget, setEditGoalTarget] = useState('1');
  const [editGoalDeadline, setEditGoalDeadline] = useState('');
  const [confirmDeleteGoalId, setConfirmDeleteGoalId] = useState<string | null>(null);

  const customAreas = performancePrefs.customPerformanceAreas ?? [];
  const areaLabelsByGoal = performancePrefs.performanceGoalAreaLabels ?? {};
  const extraAreaOptions = Array.from(
    new Set([...EXTRA_PRESET_AREAS, ...customAreas]),
  );

  const resolveGoalAreaDisplay = (goal: PerformanceGoal): string =>
    areaLabelsByGoal[goal.id] ?? BUILTIN_AREA_LABELS[goal.area] ?? goal.area;

  const persistCustomAreaForGoal = (
    goalId: string,
    choice: string,
    customInput: string,
  ) => {
    if (isBuiltinArea(choice)) {
      if (areaLabelsByGoal[goalId]) {
        const nextMap = { ...areaLabelsByGoal };
        delete nextMap[goalId];
        updatePerformancePrefs({ performanceGoalAreaLabels: nextMap });
      }
      return;
    }
    const label =
      choice === NEW_AREA_SENTINEL ? customInput.trim() : choice.trim();
    if (!label) return;
    const nextCustomAreas = customAreas.some(
      (a) => a.toLowerCase() === label.toLowerCase(),
    )
      ? customAreas
      : [...customAreas, label];
    updatePerformancePrefs({
      customPerformanceAreas: nextCustomAreas,
      performanceGoalAreaLabels: {
        ...areaLabelsByGoal,
        [goalId]: label,
      },
    });
  };

  const handleCreatePerfGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGoalTitle.trim()) return;
    const baseArea: PerformanceArea = isBuiltinArea(newGoalAreaChoice)
      ? newGoalAreaChoice
      : 'CARREIRA_TECH';
    const createdId = addPerformanceGoal({
      title: newGoalTitle.trim(),
      area: baseArea,
      metricLabel: 'Progresso',
      targetValue: Math.max(1, Number(newGoalTarget) || 1),
      unit: 'un',
      deadline: newGoalDeadline || '2026-12-31',
    });
    if (createdId && !isBuiltinArea(newGoalAreaChoice)) {
      persistCustomAreaForGoal(createdId, newGoalAreaChoice, newGoalCustomArea);
    }
    setNewGoalTitle('');
    setNewGoalCustomArea('');
    setNewGoalTarget('12');
    setIsNewGoalOpen(false);
  };

  return (
    <Card>
      <CardHeader
        icon={<Target />}
        title={isEn ? 'Performance Goals' : 'Metas de Performance'}
        description={
          isEn
            ? 'Measurable goals with progress, status, and deadline.'
            : 'Metas mensuráveis com progresso, status e prazo.'
        }
        actions={
          <Button
            variant={isNewGoalOpen ? 'outline' : 'primary'}
            size="sm"
            className="w-full justify-center sm:w-auto"
            onClick={() => setIsNewGoalOpen((prev) => !prev)}
            icon={
              isNewGoalOpen ? (
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )
            }
          >
            {isNewGoalOpen ? (isEn ? 'Close' : 'Fechar') : isEn ? 'New goal' : 'Nova meta'}
          </Button>
        }
      />

      <CardContent className="space-y-5">
        {isNewGoalOpen && (
          <form
            onSubmit={handleCreatePerfGoal}
            className="grid grid-cols-1 gap-3.5 rounded-2xl bg-[var(--bg-elevated)] p-4 sm:grid-cols-2 lg:grid-cols-12"
          >
            <div className="sm:col-span-2 lg:col-span-4">
              <label
                htmlFor="pg-new-title"
                className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]"
              >
                Título da meta
              </label>
              <Input
                id="pg-new-title"
                inputSize="sm"
                type="text"
                required
                value={newGoalTitle}
                onChange={(e) => setNewGoalTitle(e.target.value)}
                placeholder="Ex.: Ler 12 livros, Correr 100 km, Concluir curso…"
              />
            </div>

            <div className="lg:col-span-3">
              <label
                htmlFor="pg-new-area"
                className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]"
              >
                Área
              </label>
              <Select
                id="pg-new-area"
                selectSize="sm"
                value={newGoalAreaChoice}
                onChange={(e) => setNewGoalAreaChoice(e.target.value)}
              >
                <optgroup label="Áreas padrão">
                  {(Object.keys(BUILTIN_AREA_LABELS) as PerformanceArea[]).map((key) => (
                    <option key={key} value={key}>
                      {BUILTIN_AREA_LABELS[key]}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Mais áreas">
                  {extraAreaOptions.map((label) => (
                    <option key={label} value={label}>
                      {label}
                    </option>
                  ))}
                  <option value={NEW_AREA_SENTINEL}>+ Nova área personalizada…</option>
                </optgroup>
              </Select>
              {newGoalAreaChoice === NEW_AREA_SENTINEL && (
                <Input
                  inputSize="sm"
                  type="text"
                  required
                  maxLength={48}
                  value={newGoalCustomArea}
                  onChange={(e) => setNewGoalCustomArea(e.target.value)}
                  placeholder="Nome da nova área…"
                  aria-label="Nome da nova área personalizada"
                  className="mt-2"
                />
              )}
            </div>

            <div className="lg:col-span-2">
              <label
                htmlFor="pg-new-target"
                className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]"
              >
                Meta alvo
              </label>
              <Input
                id="pg-new-target"
                inputSize="sm"
                type="number"
                min={1}
                required
                value={newGoalTarget}
                onChange={(e) => setNewGoalTarget(e.target.value)}
                placeholder="12"
                className="font-mono"
              />
            </div>

            <div className="lg:col-span-2">
              <label
                htmlFor="pg-new-deadline"
                className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]"
              >
                Prazo
              </label>
              <DatePicker
                id="pg-new-deadline"
                size="sm"
                value={newGoalDeadline}
                onChange={setNewGoalDeadline}
                ariaLabel="Prazo da meta"
              />
            </div>

            <div className="flex items-end gap-1.5 lg:col-span-1">
              <Button type="submit" variant="success" size="sm" className="w-full">
                Criar
              </Button>
            </div>
          </form>
        )}

        {performanceGoals.length === 0 ? (
          <EmptyState
            compact
            icon={<Target />}
            title={isEn ? 'No performance goals yet' : 'Nenhuma meta de performance cadastrada'}
            description={
              isEn
                ? 'Define measurable health, career, study, or financial goals with clear deadlines.'
                : 'Defina metas mensuráveis de saúde, carreira, estudos ou finanças com prazo claro.'
            }
            action={
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsNewGoalOpen(true)}
                icon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                {isEn ? 'New goal' : 'Nova meta'}
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {performanceGoals.map((goal) => {
              const pct = calculatePerformanceGoalPercent(
                goal.currentValue,
                goal.targetValue,
              );
              const isEditingThis = editingGoalId === goal.id;

              return (
                <div
                  key={goal.id}
                  className={cn(
                    'space-y-3.5 rounded-2xl border p-4 transition-colors sm:p-5',
                    GOAL_STATUS_CARD_STYLE[goal.status],
                  )}
                >
                  {isEditingThis ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        editPerformanceGoal(goal.id, {
                          title: editGoalTitle,
                          metricLabel: editGoalMetric || goal.metricLabel,
                          targetValue: Math.max(1, Number(editGoalTarget) || goal.targetValue),
                          unit: goal.unit || 'un',
                          deadline: editGoalDeadline || goal.deadline,
                        });
                        persistCustomAreaForGoal(
                          goal.id,
                          editGoalAreaChoice,
                          editGoalCustomArea,
                        );
                        setEditingGoalId(null);
                      }}
                      className="space-y-2.5 rounded-xl bg-[var(--bg-elevated)] p-3"
                    >
                      <Input
                        inputSize="sm"
                        type="text"
                        required
                        value={editGoalTitle}
                        onChange={(e) => setEditGoalTitle(e.target.value)}
                        placeholder="Título da meta"
                        aria-label="Título da meta"
                      />
                      <Select
                        selectSize="sm"
                        value={editGoalAreaChoice}
                        onChange={(e) => setEditGoalAreaChoice(e.target.value)}
                        aria-label="Área da meta"
                      >
                        <optgroup label="Áreas padrão">
                          {(Object.keys(BUILTIN_AREA_LABELS) as PerformanceArea[]).map(
                            (key) => (
                              <option key={key} value={key}>
                                {BUILTIN_AREA_LABELS[key]}
                              </option>
                            ),
                          )}
                        </optgroup>
                        <optgroup label="Mais áreas">
                          {extraAreaOptions.map((label) => (
                            <option key={label} value={label}>
                              {label}
                            </option>
                          ))}
                          <option value={NEW_AREA_SENTINEL}>+ Nova área personalizada…</option>
                        </optgroup>
                      </Select>
                      {editGoalAreaChoice === NEW_AREA_SENTINEL && (
                        <Input
                          inputSize="sm"
                          type="text"
                          required
                          maxLength={48}
                          value={editGoalCustomArea}
                          onChange={(e) => setEditGoalCustomArea(e.target.value)}
                          placeholder="Nome da nova área…"
                          aria-label="Nome da nova área personalizada"
                        />
                      )}
                      <div className="grid grid-cols-2 gap-2">
                        <Input
                          inputSize="sm"
                          type="number"
                          min={1}
                          value={editGoalTarget}
                          onChange={(e) => setEditGoalTarget(e.target.value)}
                          placeholder="Alvo"
                          aria-label="Alvo numérico"
                          className="font-mono"
                        />
                        <DatePicker
                          size="sm"
                          value={editGoalDeadline}
                          onChange={setEditGoalDeadline}
                          ariaLabel="Prazo da meta"
                        />
                      </div>
                      <div className="flex justify-end gap-1.5">
                        <Button type="submit" variant="success" size="xs">
                          Salvar
                        </Button>
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() => setEditingGoalId(null)}
                        >
                          Cancelar
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Badge
                          tone={
                            goal.status === 'ATRASADA'
                              ? 'rose'
                              : goal.status === 'CONCLUIDA'
                                ? 'emerald'
                                : goal.status === 'EM_ANDAMENTO'
                                  ? 'amber'
                                  : 'cyan'
                          }
                        >
                          {resolveGoalAreaDisplay(goal)}
                        </Badge>
                        <h3 className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">
                          {goal.title}
                        </h3>
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                          Prazo: {formatDateBR(goal.deadline)}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <div className="w-40 sm:w-44">
                          <Select
                            selectSize="sm"
                            value={goal.status}
                            onChange={(e) =>
                              updatePerformanceGoal(goal.id, {
                                currentValue: goal.currentValue,
                                status: e.target.value as GoalStatus,
                              })
                            }
                            aria-label={`Status de ${goal.title}`}
                          >
                            <option value="EM_ANDAMENTO">Em andamento</option>
                            <option value="CONCLUIDA">Concluída</option>
                            <option value="PLANEJADA">Planejada</option>
                            <option value="ATRASADA">Atrasada</option>
                          </Select>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => {
                            setEditingGoalId(goal.id);
                            setEditGoalTitle(goal.title);
                            setEditGoalAreaChoice(
                              areaLabelsByGoal[goal.id] ?? goal.area,
                            );
                            setEditGoalCustomArea('');
                            setEditGoalMetric(goal.metricLabel);
                            setEditGoalTarget(String(goal.targetValue));
                            setEditGoalDeadline(goal.deadline);
                          }}
                          aria-label={`Editar meta ${goal.title}`}
                          icon={<Pencil className="h-3.5 w-3.5" />}
                        />
                        {confirmDeleteGoalId === goal.id ? (
                          <Button
                            variant="danger"
                            size="xs"
                            onClick={() => {
                              deletePerformanceGoal(goal.id);
                              setConfirmDeleteGoalId(null);
                            }}
                          >
                            Confirmar
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => setConfirmDeleteGoalId(goal.id)}
                            aria-label={`Excluir meta ${goal.title}`}
                            className="text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600"
                            icon={<Trash2 className="h-3.5 w-3.5" />}
                          />
                        )}
                      </div>
                    </div>
                  )}

                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className="h-full rounded-full bg-cyan-500 transition-all duration-300"
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="icon-sm"
                        onClick={() =>
                          updatePerformanceGoal(goal.id, {
                            currentValue: Math.max(0, goal.currentValue - 1),
                            status: goal.status,
                          })
                        }
                        aria-label="Diminuir progresso"
                        icon={<Minus className="h-3.5 w-3.5" />}
                      />
                      <span className="min-w-[4.5rem] text-center font-mono text-[var(--text-primary)] tabular-nums">
                        {goal.currentValue}/{goal.targetValue}
                      </span>
                      <Button
                        variant="outline"
                        size="icon-sm"
                        onClick={() => {
                          const nextVal = goal.currentValue + 1;
                          updatePerformanceGoal(goal.id, {
                            currentValue: nextVal,
                            status:
                              nextVal >= goal.targetValue
                                ? 'CONCLUIDA'
                                : goal.status,
                          });
                        }}
                        aria-label="Aumentar progresso"
                        icon={<Plus className="h-3.5 w-3.5" />}
                      />
                    </div>

                    <Badge tone={pct >= 100 ? 'emerald' : 'cyan'} className="font-mono">
                      {formatPercent(pct)}
                    </Badge>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
