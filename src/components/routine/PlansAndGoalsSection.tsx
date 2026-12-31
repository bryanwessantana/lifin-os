'use client';

import {
  BookOpen,
  Check,
  Dumbbell,
  Minus,
  Pencil,
  Plus,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { DatePicker } from '@/components/ui/DatePicker';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { useLifeOs } from '@/context/LifeOsContext';
import { calculatePerformanceGoalPercent } from '@/lib/calculations';
import { cn } from '@/lib/cn';
import { formatDateBR, formatPercent } from '@/lib/format';
import { formatTrainingDetails, parseTrainingDetails } from '@/lib/trainingDetails';
import type {
  GoalStatus,
  PerformanceArea,
  PerformanceGoal,
  PlanType,
  RoadmapPhase,
  TrainingStudyPlan,
} from '@/types/routine';
import { VisualRoadmap } from './VisualRoadmap';

type ActiveTab = 'TREINOS' | 'ESTUDOS' | 'METAS';

interface PlansAndGoalsSectionProps {
  plans: TrainingStudyPlan[];
  performanceGoals: PerformanceGoal[];
  roadmap: RoadmapPhase[];
  onTogglePlanItem: (planId: string, itemId: string) => void;
  onUpdatePerformanceGoal: (
    goalId: string,
    updates: { currentValue: number; status: GoalStatus },
  ) => void;
  onToggleRoadmapMilestone: (phaseId: string, milestoneId: string) => void;
}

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

export function PlansAndGoalsSection({
  plans,
  performanceGoals,
  roadmap,
  onTogglePlanItem,
  onUpdatePerformanceGoal,
  onToggleRoadmapMilestone,
}: PlansAndGoalsSectionProps) {
  const {
    addTrainingStudyPlan,
    deleteTrainingStudyPlan,
    addPlanItem,
    editPlanItem,
    deletePlanItem,
    addPerformanceGoal,
    editPerformanceGoal,
    deletePerformanceGoal,
    addRoadmapPhase,
    editRoadmapPhase,
    deleteRoadmapPhase,
    addRoadmapMilestone,
    editRoadmapMilestone,
    reorderRoadmapMilestone,
    deleteRoadmapMilestone,
    addRoadmapSubMilestone,
    toggleRoadmapSubMilestone,
    deleteRoadmapSubMilestone,
    performancePrefs,
    updatePerformancePrefs,
    accountProfile,
  } = useLifeOs();
  const isEn = accountProfile.language === 'en';

  const [activeTab, setActiveTab] = useState<ActiveTab>('TREINOS');
  const [isNewPlanOpen, setIsNewPlanOpen] = useState(false);
  const [newPlanTitle, setNewPlanTitle] = useState('');
  const [newPlanType, setNewPlanType] = useState<PlanType>('ACADEMIA');
  const [newPlanFocus, setNewPlanFocus] = useState('');
  const [newPlanDuration, setNewPlanDuration] = useState('60');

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

  const trainingPlans = plans.filter(
    (p) => p.type === 'ACADEMIA' || p.type === 'ARTE_MARCIAL',
  );
  const studyPlans = plans.filter((p) => p.type === 'ESTUDO');

  const handleCreatePlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlanTitle.trim()) return;
    addTrainingStudyPlan({
      title: newPlanTitle,
      type: activeTab === 'ESTUDOS' ? 'ESTUDO' : newPlanType,
      scheduleDays: ['SEG', 'QUA', 'SEX'],
      durationMinutes: Number(newPlanDuration) || 60,
      focus: newPlanFocus.trim() || 'Consistência e evolução',
    });
    setNewPlanTitle('');
    setNewPlanFocus('');
    setIsNewPlanOpen(false);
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
        icon={<Dumbbell />}
        title={
          isEn
            ? 'Workouts, Studies & Performance Goals'
            : 'Planos de Treino, Estudos & Metas de Performance'
        }
        description={
          isEn
            ? 'Track workout sheets, study tracks, and goals with a visual roadmap.'
            : 'Acompanhe fichas de treino, trilhas de estudo e metas com roadmap visual até a linha de chegada.'
        }
        actions={
          <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            <Tabs
              value={activeTab}
              onValueChange={(v) => {
                setActiveTab(v as ActiveTab);
                setIsNewPlanOpen(false);
                setIsNewGoalOpen(false);
              }}
              className="w-full space-y-0 sm:w-auto"
            >
              <TabsList
                aria-label={isEn ? 'Plans and goals sections' : 'Seções de planos e metas'}
                className="grid w-full grid-cols-3 sm:inline-flex sm:w-auto"
              >
                <TabsTrigger value="TREINOS" className="w-full justify-center px-2 text-xs sm:w-auto sm:px-3">
                  {isEn ? 'Workouts' : 'Treinos'}
                </TabsTrigger>
                <TabsTrigger value="ESTUDOS" className="w-full justify-center px-2 text-xs sm:w-auto sm:px-3">
                  {isEn ? 'Studies' : 'Estudos'}
                </TabsTrigger>
                <TabsTrigger value="METAS" className="w-full justify-center px-1.5 text-xs sm:w-auto sm:px-3">
                  <span className="sm:hidden">{isEn ? 'Goals' : 'Metas'}</span>
                  <span className="hidden sm:inline">
                    {isEn ? 'Performance Goals' : 'Metas de Performance'}
                  </span>
                </TabsTrigger>
              </TabsList>
            </Tabs>

            {activeTab === 'METAS' ? (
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
            ) : (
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
                {isNewPlanOpen
                  ? isEn
                    ? 'Close'
                    : 'Fechar'
                  : activeTab === 'TREINOS'
                    ? isEn
                      ? 'New workout'
                      : 'Novo treino'
                    : isEn
                      ? 'New study'
                      : 'Novo estudo'}
              </Button>
            )}
          </div>
        }
      />

      <CardContent className="space-y-5">
        {isNewPlanOpen && activeTab !== 'METAS' && (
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
                  activeTab === 'TREINOS'
                    ? 'Ex.: Treino A (Superiores), Corrida 5K…'
                    : 'Ex.: Faculdade / Curso, Idiomas, Certificação…'
                }
              />
            </div>
            {activeTab === 'TREINOS' && (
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
                  activeTab === 'TREINOS'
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

        {/* Formulário limpo de Nova Meta de Performance (sem campo solto/vazio entre alvo e data) */}
        {isNewGoalOpen && activeTab === 'METAS' && (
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

        {/* Aba Treinos */}
        {activeTab === 'TREINOS' && (
          <div>
            {trainingPlans.length === 0 ? (
              <EmptyState
                compact
                icon={<Dumbbell />}
                title={isEn ? 'No workout plans yet' : 'Nenhum plano de treino cadastrado'}
                description={
                  isEn
                    ? 'Build your gym, cardio, or sports sheets with sets, reps, time, and load.'
                    : 'Monte suas fichas de musculação, cardio ou esporte com séries, repetições, tempo e carga.'
                }
                action={
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setIsNewPlanOpen(true)}
                    icon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                  >
                    {isEn ? 'New workout' : 'Novo treino'}
                  </Button>
                }
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {trainingPlans.map((plan) => (
                  <PlanCard
                    key={plan.id}
                    plan={plan}
                    accentClass="text-emerald-600 dark:text-emerald-400"
                    onToggleItem={(itemId) => onTogglePlanItem(plan.id, itemId)}
                    onAddItem={(name, details) => addPlanItem(plan.id, name, details)}
                    onEditItem={(itemId, updates) => editPlanItem(plan.id, itemId, updates)}
                    onDeleteItem={(itemId) => deletePlanItem(plan.id, itemId)}
                    onDeletePlan={() => deleteTrainingStudyPlan(plan.id)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Aba Estudos */}
        {activeTab === 'ESTUDOS' && (
          <div>
            {studyPlans.length === 0 ? (
              <EmptyState
                compact
                icon={<BookOpen />}
                title={isEn ? 'No study plans yet' : 'Nenhum plano de estudos cadastrado'}
                description={
                  isEn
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
                    {isEn ? 'New study' : 'Novo estudo'}
                  </Button>
                }
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {studyPlans.map((plan) => (
                  <PlanCard
                    key={plan.id}
                    plan={plan}
                    accentClass="text-amber-600 dark:text-amber-400"
                    onToggleItem={(itemId) => onTogglePlanItem(plan.id, itemId)}
                    onAddItem={(name, details) => addPlanItem(plan.id, name, details)}
                    onEditItem={(itemId, updates) => editPlanItem(plan.id, itemId, updates)}
                    onDeleteItem={(itemId) => deletePlanItem(plan.id, itemId)}
                    onDeletePlan={() => deleteTrainingStudyPlan(plan.id)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Aba Metas de Performance & Roadmap Visual */}
        {activeTab === 'METAS' && (
          <div className="space-y-6">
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
                                  onUpdatePerformanceGoal(goal.id, {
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
                              onUpdatePerformanceGoal(goal.id, {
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
                              onUpdatePerformanceGoal(goal.id, {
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

            {/* Roadmap Visual Interativo até a Linha de Chegada */}
            <div className="border-t border-[var(--border-subtle)] pt-5">
              <VisualRoadmap
                roadmap={roadmap}
                onToggleMilestone={onToggleRoadmapMilestone}
                onAddPhase={addRoadmapPhase}
                onEditPhase={editRoadmapPhase}
                onDeletePhase={deleteRoadmapPhase}
                onAddMilestone={addRoadmapMilestone}
                onEditMilestone={editRoadmapMilestone}
                onReorderMilestone={reorderRoadmapMilestone}
                onDeleteMilestone={deleteRoadmapMilestone}
                onAddSubMilestone={addRoadmapSubMilestone}
                onToggleSubMilestone={toggleRoadmapSubMilestone}
                onDeleteSubMilestone={deleteRoadmapSubMilestone}
              />
            </div>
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
