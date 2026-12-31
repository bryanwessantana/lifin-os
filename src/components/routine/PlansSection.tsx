'use client';

import {
  BookOpen,
  Check,
  Dumbbell,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import { formatTrainingDetails, parseTrainingDetails } from '@/lib/trainingDetails';
import type { PlanType, TrainingStudyPlan } from '@/types/routine';
/** Cada área tem a própria rota: `/routine/workouts` e `/routine/studies`. */
export type PlanArea = 'workouts' | 'studies';

interface PlansSectionProps {
  area: PlanArea;
  plans: TrainingStudyPlan[];
  onTogglePlanItem: (planId: string, itemId: string) => void;
}

export function PlansSection({ area, plans, onTogglePlanItem }: PlansSectionProps) {
  const {
    addTrainingStudyPlan,
    deleteTrainingStudyPlan,
    addPlanItem,
    editPlanItem,
    deletePlanItem,
    accountProfile,
  } = useLifeOs();
  const isEn = accountProfile.language === 'en';
  const isWorkouts = area === 'workouts';

  const [isNewPlanOpen, setIsNewPlanOpen] = useState(false);
  const [newPlanTitle, setNewPlanTitle] = useState('');
  const [newPlanType, setNewPlanType] = useState<PlanType>('ACADEMIA');
  const [newPlanFocus, setNewPlanFocus] = useState('');
  const [newPlanDuration, setNewPlanDuration] = useState('60');

  const areaPlans = plans.filter((p) => (p.type === 'ESTUDO') !== isWorkouts);
  const newPlanLabel = isWorkouts
    ? isEn
      ? 'New workout'
      : 'Novo treino'
    : isEn
      ? 'New study'
      : 'Novo estudo';

  const handleCreatePlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlanTitle.trim()) return;
    addTrainingStudyPlan({
      title: newPlanTitle,
      type: isWorkouts ? newPlanType : 'ESTUDO',
      scheduleDays: ['SEG', 'QUA', 'SEX'],
      durationMinutes: Number(newPlanDuration) || 60,
      focus: newPlanFocus.trim() || 'Consistência e evolução',
    });
    setNewPlanTitle('');
    setNewPlanFocus('');
    setIsNewPlanOpen(false);
  };

  return (
    <Card>
      <CardHeader
        icon={isWorkouts ? <Dumbbell /> : <BookOpen />}
        title={
          isWorkouts
            ? isEn
              ? 'Workout Plans'
              : 'Planos de Treino'
            : isEn
              ? 'Study Plans'
              : 'Planos de Estudo'
        }
        description={
          isWorkouts
            ? isEn
              ? 'Workout sheets with sets, reps, time, and load.'
              : 'Fichas com séries, repetições, tempo e carga.'
            : isEn
              ? 'Courses, languages, and projects organized into modules.'
              : 'Cursos, idiomas e projetos organizados em módulos.'
        }
        actions={
          <Button
            variant={isNewPlanOpen ? 'outline' : 'primary'}
            size="sm"
            className="w-full justify-center sm:w-auto"
            onClick={() => setIsNewPlanOpen((prev) => !prev)}
            icon={
              isNewPlanOpen ? (
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )
            }
          >
            {isNewPlanOpen ? (isEn ? 'Close' : 'Fechar') : newPlanLabel}
          </Button>
        }
      />

      <CardContent className="space-y-5">
        {isNewPlanOpen && (
          <form
            onSubmit={handleCreatePlan}
            className="grid grid-cols-1 gap-3 rounded-2xl bg-[var(--bg-elevated)] p-4 sm:grid-cols-2 lg:grid-cols-5"
          >
            <div>
              <label
                htmlFor="plan-new-title"
                className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]"
              >
                Título do plano
              </label>
              <Input
                id="plan-new-title"
                inputSize="sm"
                type="text"
                required
                value={newPlanTitle}
                onChange={(e) => setNewPlanTitle(e.target.value)}
                placeholder={
                  isWorkouts
                    ? 'Ex.: Treino A (Superiores), Corrida 5K…'
                    : 'Ex.: Faculdade / Curso, Idiomas, Certificação…'
                }
              />
            </div>
            {isWorkouts && (
              <div>
                <label
                  htmlFor="plan-new-type"
                  className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  Modalidade
                </label>
                <Select
                  id="plan-new-type"
                  selectSize="sm"
                  value={newPlanType}
                  onChange={(e) => setNewPlanType(e.target.value as PlanType)}
                >
                  <option value="ACADEMIA">Academia / Musculação</option>
                  <option value="ARTE_MARCIAL">Esporte / Cardio / Luta</option>
                </Select>
              </div>
            )}
            <div>
              <label
                htmlFor="plan-new-focus"
                className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]"
              >
                Categoria / Foco
              </label>
              <Input
                id="plan-new-focus"
                inputSize="sm"
                type="text"
                value={newPlanFocus}
                onChange={(e) => setNewPlanFocus(e.target.value)}
                placeholder={
                  isWorkouts
                    ? 'Ex.: Hipertrofia, Resistência, Mobilidade…'
                    : 'Ex.: Carreira, Projeto pessoal, Saúde…'
                }
              />
            </div>
            <div>
              <label
                htmlFor="plan-new-duration"
                className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]"
              >
                Duração (min)
              </label>
              <Input
                id="plan-new-duration"
                inputSize="sm"
                type="number"
                min={10}
                max={300}
                value={newPlanDuration}
                onChange={(e) => setNewPlanDuration(e.target.value)}
                placeholder="60"
                className="font-mono"
              />
            </div>
            <div className="flex items-end gap-2">
              <Button type="submit" variant="success" size="sm" className="flex-1">
                Criar plano
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setIsNewPlanOpen(false)}
                aria-label="Cancelar"
                icon={<X className="h-3.5 w-3.5" />}
              />
            </div>
          </form>
        )}

        {areaPlans.length === 0 ? (
          <EmptyState
            compact
            icon={isWorkouts ? <Dumbbell /> : <BookOpen />}
            title={
              isWorkouts
                ? isEn
                  ? 'No workout plans yet'
                  : 'Nenhum plano de treino cadastrado'
                : isEn
                  ? 'No study plans yet'
                  : 'Nenhum plano de estudos cadastrado'
            }
            description={
              isWorkouts
                ? isEn
                  ? 'Build your gym, cardio, or sports sheets with sets, reps, time, and load.'
                  : 'Monte suas fichas de musculação, cardio ou esporte com séries, repetições, tempo e carga.'
                : isEn
                  ? 'Organize courses, college, languages, or personal projects into study blocks.'
                  : 'Organize cursos, faculdade, idiomas ou projetos pessoais em blocos de aprendizado.'
            }
            action={
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsNewPlanOpen(true)}
                icon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                {newPlanLabel}
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {areaPlans.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                accentClass={
                  isWorkouts
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }
                onToggleItem={(itemId) => onTogglePlanItem(plan.id, itemId)}
                onAddItem={(name, details) => addPlanItem(plan.id, name, details)}
                onEditItem={(itemId, updates) => editPlanItem(plan.id, itemId, updates)}
                onDeleteItem={(itemId) => deletePlanItem(plan.id, itemId)}
                onDeletePlan={() => deleteTrainingStudyPlan(plan.id)}
              />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function PlanCard({
  plan,
  accentClass,
  onToggleItem,
  onAddItem,
  onEditItem,
  onDeleteItem,
  onDeletePlan,
}: {
  plan: TrainingStudyPlan;
  accentClass: string;
  onToggleItem: (itemId: string) => void;
  onAddItem: (name: string, details: string) => void;
  onEditItem: (itemId: string, updates: { name: string; details: string }) => void;
  onDeleteItem: (itemId: string) => void;
  onDeletePlan: () => void;
}) {
  const isTraining = plan.type !== 'ESTUDO';

  const [isAddingItem, setIsAddingItem] = useState(false);
  const [newItemName, setNewItemName] = useState('');
  const [newItemDetails, setNewItemDetails] = useState('');
  const [newSets, setNewSets] = useState('');
  const [newReps, setNewReps] = useState('');
  const [newDuration, setNewDuration] = useState('');
  const [newWeightKg, setNewWeightKg] = useState('');

  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDetails, setEditDetails] = useState('');
  const [editSets, setEditSets] = useState('');
  const [editReps, setEditReps] = useState('');
  const [editDuration, setEditDuration] = useState('');
  const [editWeightKg, setEditWeightKg] = useState('');

  const [confirmDeletePlan, setConfirmDeletePlan] = useState(false);

  const handleAddItemSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim()) return;
    const details = isTraining
      ? formatTrainingDetails({
          sets: newSets,
          reps: newReps,
          duration: newDuration,
          weightKg: newWeightKg,
          notes: newItemDetails,
        })
      : newItemDetails.trim();
    onAddItem(newItemName.trim(), details);
    setNewItemName('');
    setNewItemDetails('');
    setNewSets('');
    setNewReps('');
    setNewDuration('');
    setNewWeightKg('');
    setIsAddingItem(false);
  };

  const startEditItem = (item: TrainingStudyPlan['items'][number]) => {
    setEditingItemId(item.id);
    setEditName(item.name);
    if (isTraining) {
      const parsed = parseTrainingDetails(item.details);
      setEditSets(parsed.sets);
      setEditReps(parsed.reps);
      setEditDuration(parsed.duration);
      setEditWeightKg(parsed.weightKg);
      setEditDetails(parsed.notes);
    } else {
      setEditDetails(item.details);
    }
  };

  const handleSaveEditItem = (e: React.FormEvent, itemId: string) => {
    e.preventDefault();
    if (!editName.trim()) return;
    const details = isTraining
      ? formatTrainingDetails({
          sets: editSets,
          reps: editReps,
          duration: editDuration,
          weightKg: editWeightKg,
          notes: editDetails,
        })
      : editDetails.trim();
    onEditItem(itemId, { name: editName.trim(), details });
    setEditingItemId(null);
  };

  return (
    <div className="space-y-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span className={cn('text-[11px] font-semibold uppercase tracking-wider', accentClass)}>
            {plan.scheduleDays.join(' · ')} · {plan.durationMinutes} min
          </span>
          <h3 className="truncate text-[15px] font-semibold text-[var(--text-primary)]">
            {plan.title}
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">{plan.focus}</p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="secondary"
            size="xs"
            onClick={() => setIsAddingItem((prev) => !prev)}
            icon={<Plus className="h-3 w-3" />}
          >
            {isTraining ? 'Exercício' : 'Módulo'}
          </Button>
          {confirmDeletePlan ? (
            <Button
              variant="danger"
              size="xs"
              onClick={() => {
                onDeletePlan();
                setConfirmDeletePlan(false);
              }}
            >
              Confirmar
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setConfirmDeletePlan(true)}
              aria-label={`Excluir plano ${plan.title}`}
              className="text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600"
              icon={<Trash2 className="h-3.5 w-3.5" />}
            />
          )}
        </div>
      </div>

      {isAddingItem && (
        <form
          onSubmit={handleAddItemSubmit}
          className="space-y-2.5 rounded-xl bg-[var(--bg-elevated)] p-3"
        >
          <Input
            inputSize="sm"
            type="text"
            required
            value={newItemName}
            onChange={(e) => setNewItemName(e.target.value)}
            placeholder={
              isTraining
                ? 'Nome do exercício (ex.: Supino inclinado, Agachamento, Corrida…)'
                : 'Nome do módulo / aula / assunto…'
            }
            aria-label="Nome do item"
          />

          {isTraining ? (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Input
                  inputSize="sm"
                  type="text"
                  inputMode="numeric"
                  value={newSets}
                  onChange={(e) => setNewSets(e.target.value)}
                  placeholder="Séries (ex.: 4)"
                  aria-label="Séries"
                  className="font-mono"
                />
                <Input
                  inputSize="sm"
                  type="text"
                  value={newReps}
                  onChange={(e) => setNewReps(e.target.value)}
                  placeholder="Reps (ex.: 10-12)"
                  aria-label="Repetições"
                  className="font-mono"
                />
                <Input
                  inputSize="sm"
                  type="text"
                  value={newDuration}
                  onChange={(e) => setNewDuration(e.target.value)}
                  placeholder="Tempo (min/s)"
                  aria-label="Tempo"
                  className="font-mono"
                />
                <Input
                  inputSize="sm"
                  type="text"
                  inputMode="decimal"
                  value={newWeightKg}
                  onChange={(e) => setNewWeightKg(e.target.value)}
                  placeholder="Carga (kg)"
                  aria-label="Carga em kg"
                  className="font-mono"
                />
              </div>
              <div className="flex items-center gap-2">
                <Input
                  inputSize="sm"
                  type="text"
                  value={newItemDetails}
                  onChange={(e) => setNewItemDetails(e.target.value)}
                  placeholder="Observação opcional (ex.: descanso 60s)"
                  aria-label="Observação do exercício"
                  className="min-w-0 flex-1"
                />
                <Button type="submit" variant="success" size="xs">
                  Adicionar
                </Button>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Input
                inputSize="sm"
                type="text"
                value={newItemDetails}
                onChange={(e) => setNewItemDetails(e.target.value)}
                placeholder="Detalhes (ex.: 45 min + exercícios práticos)"
                aria-label="Detalhes do estudo"
                className="min-w-0 flex-1"
              />
              <Button type="submit" variant="success" size="xs">
                Adicionar
              </Button>
            </div>
          )}
        </form>
      )}

      <div className="divide-y divide-[var(--border-subtle)] rounded-xl bg-[var(--bg-elevated)]/60">
        {plan.items.length === 0 ? (
          <p className="p-4 text-center text-xs text-[var(--text-muted)]">
            Nenhum item ainda. Clique em{' '}
            <strong>+ {isTraining ? 'Exercício' : 'Módulo'}</strong> para adicionar.
          </p>
        ) : (
          plan.items.map((item) => {
            const parsedMetrics = isTraining ? parseTrainingDetails(item.details) : null;
            const hasStructured =
              parsedMetrics &&
              Boolean(
                parsedMetrics.sets ||
                  parsedMetrics.reps ||
                  parsedMetrics.weightKg ||
                  parsedMetrics.duration,
              );

            return (
              <div key={item.id} className="flex items-start gap-2.5 p-3">
                <input
                  type="checkbox"
                  checked={Boolean(item.completed)}
                  onChange={() => onToggleItem(item.id)}
                  aria-label={item.name}
                  className="mt-0.5 h-4 w-4 cursor-pointer rounded border-[var(--border-strong)] accent-cyan-600"
                />
                {editingItemId === item.id ? (
                  <form
                    onSubmit={(e) => handleSaveEditItem(e, item.id)}
                    className="flex-1 space-y-2"
                  >
                    <Input
                      inputSize="sm"
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      aria-label="Nome do item"
                    />
                    {isTraining ? (
                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                        <Input
                          inputSize="sm"
                          type="text"
                          value={editSets}
                          onChange={(e) => setEditSets(e.target.value)}
                          placeholder="Séries"
                          aria-label="Séries"
                          className="font-mono"
                        />
                        <Input
                          inputSize="sm"
                          type="text"
                          value={editReps}
                          onChange={(e) => setEditReps(e.target.value)}
                          placeholder="Reps"
                          aria-label="Repetições"
                          className="font-mono"
                        />
                        <Input
                          inputSize="sm"
                          type="text"
                          value={editDuration}
                          onChange={(e) => setEditDuration(e.target.value)}
                          placeholder="Tempo"
                          aria-label="Tempo"
                          className="font-mono"
                        />
                        <Input
                          inputSize="sm"
                          type="text"
                          value={editWeightKg}
                          onChange={(e) => setEditWeightKg(e.target.value)}
                          placeholder="Carga (kg)"
                          aria-label="Carga em kg"
                          className="font-mono"
                        />
                      </div>
                    ) : null}
                    <div className="flex items-center gap-1.5">
                      <Input
                        inputSize="sm"
                        type="text"
                        value={editDetails}
                        onChange={(e) => setEditDetails(e.target.value)}
                        placeholder={isTraining ? 'Observação opcional' : 'Detalhes'}
                        aria-label="Observação ou detalhes"
                        className="min-w-0 flex-1"
                      />
                      <Button
                        type="submit"
                        variant="success"
                        size="icon-sm"
                        aria-label="Salvar item"
                        icon={<Check className="h-3.5 w-3.5" />}
                      />
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setEditingItemId(null)}
                        aria-label="Cancelar edição"
                        icon={<X className="h-3.5 w-3.5" />}
                      />
                    </div>
                  </form>
                ) : (
                  <>
                    <div
                      onClick={() => onToggleItem(item.id)}
                      className="min-w-0 flex-1 cursor-pointer"
                    >
                      <span
                        className={cn(
                          'block text-xs font-medium',
                          item.completed
                            ? 'text-[var(--text-muted)] line-through'
                            : 'text-[var(--text-primary)]',
                        )}
                      >
                        {item.name}
                      </span>

                      {hasStructured && parsedMetrics ? (
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {(parsedMetrics.sets || parsedMetrics.reps) && (
                            <Badge tone="neutral" className="font-mono text-[10px]">
                              {parsedMetrics.sets && parsedMetrics.reps
                                ? `${parsedMetrics.sets}x${parsedMetrics.reps}`
                                : parsedMetrics.sets
                                  ? `${parsedMetrics.sets} séries`
                                  : `${parsedMetrics.reps} reps`}
                            </Badge>
                          )}
                          {parsedMetrics.weightKg && (
                            <Badge tone="emerald" className="font-mono text-[10px]">
                              {parsedMetrics.weightKg} kg
                            </Badge>
                          )}
                          {parsedMetrics.duration && (
                            <Badge tone="cyan" className="font-mono text-[10px]">
                              {parsedMetrics.duration}
                            </Badge>
                          )}
                          {parsedMetrics.notes && (
                            <span className="text-[11px] text-[var(--text-muted)]">
                              {parsedMetrics.notes}
                            </span>
                          )}
                        </div>
                      ) : item.details ? (
                        <span className="mt-0.5 block text-[11px] text-[var(--text-muted)]">
                          {item.details}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => startEditItem(item)}
                        aria-label={`Editar ${item.name}`}
                        icon={<Pencil className="h-3 w-3" />}
                      />
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => onDeleteItem(item.id)}
                        aria-label={`Excluir ${item.name}`}
                        className="text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600"
                        icon={<Trash2 className="h-3 w-3" />}
                      />
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
