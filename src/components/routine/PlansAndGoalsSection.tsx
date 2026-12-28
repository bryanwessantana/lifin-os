'use client';

import { Check, Dumbbell, Map, Minus, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { useLifeOs } from '@/context/LifeOsContext';
import { calculatePerformanceGoalPercent } from '@/lib/calculations';
import { cn } from '@/lib/cn';
import { formatDateBR, formatPercent } from '@/lib/format';
import type {
  GoalStatus,
  PerformanceArea,
  PerformanceGoal,
  PlanType,
  RoadmapPhase,
  TrainingStudyPlan,
} from '@/types/routine';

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
  } = useLifeOs();

  const [activeTab, setActiveTab] = useState<ActiveTab>('TREINOS');
  const [isNewPlanOpen, setIsNewPlanOpen] = useState(false);
  const [newPlanTitle, setNewPlanTitle] = useState('');
  const [newPlanType, setNewPlanType] = useState<PlanType>('ACADEMIA');
  const [newPlanFocus, setNewPlanFocus] = useState('');
  const [newPlanDuration, setNewPlanDuration] = useState('60');

  const [isNewGoalOpen, setIsNewGoalOpen] = useState(false);
  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [newGoalArea, setNewGoalArea] = useState<PerformanceArea>('SAUDE');
  const newGoalMetric = 'Sessões';
  const [newGoalTarget, setNewGoalTarget] = useState('12');
  const [newGoalUnit, setNewGoalUnit] = useState('un');
  const [newGoalDeadline, setNewGoalDeadline] = useState('2026-12-31');

  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [editGoalTitle, setEditGoalTitle] = useState('');
  const [editGoalMetric, setEditGoalMetric] = useState('');
  const [editGoalTarget, setEditGoalTarget] = useState('1');
  const [editGoalUnit, setEditGoalUnit] = useState('');
  const [editGoalDeadline, setEditGoalDeadline] = useState('');
  const [confirmDeleteGoalId, setConfirmDeleteGoalId] = useState<string | null>(null);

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
      focus: newPlanFocus || 'Consistência e evolução',
    });
    setNewPlanTitle('');
    setNewPlanFocus('');
    setIsNewPlanOpen(false);
  };

  const handleCreatePerfGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGoalTitle.trim()) return;
    addPerformanceGoal({
      title: newGoalTitle,
      area: newGoalArea,
      metricLabel: newGoalMetric,
      targetValue: Number(newGoalTarget) || 1,
      unit: newGoalUnit,
      deadline: newGoalDeadline,
    });
    setNewGoalTitle('');
    setIsNewGoalOpen(false);
  };

  return (
    <Card>
      <CardHeader
        icon={<Dumbbell />}
        title="Planos de Treino, Estudos & Metas de Performance"
        description="Acompanhe fichas, trilhas de estudo e objetivos estratégicos do ano."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Tabs
              value={activeTab}
              onValueChange={(v) => {
                setActiveTab(v as ActiveTab);
                setIsNewPlanOpen(false);
                setIsNewGoalOpen(false);
              }}
              className="space-y-0"
            >
              <TabsList aria-label="Seções de planos e metas">
                <TabsTrigger value="TREINOS">Treinos</TabsTrigger>
                <TabsTrigger value="ESTUDOS">Estudos</TabsTrigger>
                <TabsTrigger value="METAS">Metas de Performance</TabsTrigger>
              </TabsList>
            </Tabs>

            {activeTab === 'METAS' ? (
              <Button
                variant={isNewGoalOpen ? 'outline' : 'primary'}
                size="sm"
                onClick={() => setIsNewGoalOpen((prev) => !prev)}
                icon={
                  isNewGoalOpen ? (
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  )
                }
              >
                {isNewGoalOpen ? 'Fechar' : 'Nova meta'}
              </Button>
            ) : (
              <Button
                variant={isNewPlanOpen ? 'outline' : 'primary'}
                size="sm"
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
                  ? 'Fechar'
                  : activeTab === 'TREINOS'
                    ? 'Novo treino'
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
            <Input
              inputSize="sm"
              type="text"
              required
              value={newPlanTitle}
              onChange={(e) => setNewPlanTitle(e.target.value)}
              placeholder={
                activeTab === 'TREINOS'
                  ? 'Título do treino (ex.: Push / Pull)'
                  : 'Título do estudo (ex.: Inglês / TypeScript)'
              }
              aria-label="Título do plano"
            />
            {activeTab === 'TREINOS' && (
              <Select
                selectSize="sm"
                value={newPlanType}
                onChange={(e) => setNewPlanType(e.target.value as PlanType)}
                aria-label="Tipo de treino"
              >
                <option value="ACADEMIA">Academia</option>
                <option value="ARTE_MARCIAL">Arte Marcial / Cardio</option>
              </Select>
            )}
            <Input
              inputSize="sm"
              type="text"
              value={newPlanFocus}
              onChange={(e) => setNewPlanFocus(e.target.value)}
              placeholder="Foco / objetivo…"
              aria-label="Foco do plano"
            />
            <Input
              inputSize="sm"
              type="number"
              min={10}
              max={300}
              value={newPlanDuration}
              onChange={(e) => setNewPlanDuration(e.target.value)}
              placeholder="Duração (min)"
              aria-label="Duração em minutos"
              className="font-mono"
            />
            <div className="flex items-center gap-2">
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

        {isNewGoalOpen && activeTab === 'METAS' && (
          <form
            onSubmit={handleCreatePerfGoal}
            className="grid grid-cols-1 gap-3 rounded-2xl bg-[var(--bg-elevated)] p-4 sm:grid-cols-2 lg:grid-cols-6"
          >
            <Input
              inputSize="sm"
              type="text"
              required
              value={newGoalTitle}
              onChange={(e) => setNewGoalTitle(e.target.value)}
              placeholder="Título da meta (ex.: Ler 12 livros)"
              aria-label="Título da meta"
              className="lg:col-span-2"
            />
            <Select
              selectSize="sm"
              value={newGoalArea}
              onChange={(e) => setNewGoalArea(e.target.value as PerformanceArea)}
              aria-label="Área da meta"
            >
              <option value="SAUDE">Saúde</option>
              <option value="CARREIRA_TECH">Carreira / Tech</option>
              <option value="EDUCACAO">Educação</option>
              <option value="ESPIRITUAL">Espiritual</option>
              <option value="FINANCAS">Finanças</option>
            </Select>
            <div className="flex gap-2">
              <Input
                inputSize="sm"
                type="number"
                min={1}
                required
                value={newGoalTarget}
                onChange={(e) => setNewGoalTarget(e.target.value)}
                placeholder="Alvo"
                aria-label="Alvo numérico"
                className="w-20 font-mono"
              />
              <Input
                inputSize="sm"
                type="text"
                value={newGoalUnit}
                onChange={(e) => setNewGoalUnit(e.target.value)}
                placeholder="Unidade"
                aria-label="Unidade"
                className="min-w-0 flex-1"
              />
            </div>
            <Input
              inputSize="sm"
              type="date"
              value={newGoalDeadline}
              onChange={(e) => setNewGoalDeadline(e.target.value)}
              aria-label="Prazo da meta"
            />
            <div className="flex items-center gap-2">
              <Button type="submit" variant="success" size="sm" className="flex-1">
                Criar meta
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setIsNewGoalOpen(false)}
                aria-label="Cancelar"
                icon={<X className="h-3.5 w-3.5" />}
              />
            </div>
          </form>
        )}

        {/* Aba Treinos */}
        {activeTab === 'TREINOS' && (
          <div>
            {trainingPlans.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-8 text-center text-xs text-[var(--text-muted)]">
                <p>Nenhum plano de treino cadastrado nesta rotina.</p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsNewPlanOpen(true)}
                  className="mt-3"
                  icon={<Plus className="h-3.5 w-3.5" />}
                >
                  Criar primeiro treino
                </Button>
              </div>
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
              <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-8 text-center text-xs text-[var(--text-muted)]">
                <p>Nenhuma trilha de estudos cadastrada ainda.</p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsNewPlanOpen(true)}
                  className="mt-3"
                  icon={<Plus className="h-3.5 w-3.5" />}
                >
                  Criar primeira trilha de estudo
                </Button>
              </div>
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

        {/* Aba Metas de Performance & Roadmap */}
        {activeTab === 'METAS' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {performanceGoals.map((goal) => {
                const pct = calculatePerformanceGoalPercent(
                  goal.currentValue,
                  goal.targetValue,
                );
                return (
                  <div
                    key={goal.id}
                    className="space-y-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5"
                  >
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <span className="text-[11px] font-medium text-[var(--text-muted)]">
                          {goal.area} · Prazo: {formatDateBR(goal.deadline)}
                        </span>
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                          {goal.title}
                        </h3>
                      </div>
                      <div className="flex w-full shrink-0 items-center gap-1.5 sm:w-auto">
                        <div className="min-w-[9.5rem] flex-1 sm:flex-none">
                          <Select
                            selectSize="sm"
                            aria-label={`Status de ${goal.title}`}
                            value={goal.status}
                            onChange={(e) =>
                              onUpdatePerformanceGoal(goal.id, {
                                currentValue: goal.currentValue,
                                status: e.target.value as GoalStatus,
                              })
                            }
                          >
                            <option value="EM_ANDAMENTO">Em andamento</option>
                            <option value="CONCLUIDA">Concluída</option>
                            <option value="ATRASADA">Atrasada</option>
                            <option value="PLANEJADA">Planejada</option>
                          </Select>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => {
                            setEditingGoalId(goal.id);
                            setEditGoalTitle(goal.title);
                            setEditGoalMetric(goal.metricLabel);
                            setEditGoalTarget(String(goal.targetValue));
                            setEditGoalUnit(goal.unit);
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

                    {editingGoalId === goal.id && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          editPerformanceGoal(goal.id, {
                            title: editGoalTitle,
                            metricLabel: editGoalMetric,
                            targetValue: Number(editGoalTarget) || goal.targetValue,
                            unit: editGoalUnit,
                            deadline: editGoalDeadline,
                          });
                          setEditingGoalId(null);
                        }}
                        className="grid grid-cols-2 gap-2.5 rounded-xl bg-[var(--bg-elevated)] p-3"
                      >
                        <Input
                          inputSize="sm"
                          type="text"
                          required
                          value={editGoalTitle}
                          onChange={(e) => setEditGoalTitle(e.target.value)}
                          className="col-span-2"
                        />
                        <Input
                          inputSize="sm"
                          type="number"
                          min={1}
                          required
                          value={editGoalTarget}
                          onChange={(e) => setEditGoalTarget(e.target.value)}
                          className="font-mono"
                        />
                        <Input
                          inputSize="sm"
                          type="text"
                          value={editGoalUnit}
                          onChange={(e) => setEditGoalUnit(e.target.value)}
                        />
                        <div className="col-span-2 flex justify-end gap-1.5">
                          <Button
                            type="submit"
                            variant="success"
                            size="xs"
                            icon={<Check className="h-3 w-3" />}
                          >
                            Salvar
                          </Button>
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() => setEditingGoalId(null)}
                          >
                            Cancelar
                          </Button>
                        </div>
                      </form>
                    )}

                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div
                        className="h-full rounded-full bg-cyan-500 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[var(--text-secondary)]">
                        {goal.metricLabel}:{' '}
                        <strong className="font-mono text-[var(--text-primary)]">
                          {goal.currentValue} / {goal.targetValue} {goal.unit}
                        </strong>
                      </span>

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
                          aria-label="Diminuir valor"
                          icon={<Minus className="h-3.5 w-3.5" />}
                        />
                        <Button
                          variant="outline"
                          size="icon-sm"
                          onClick={() =>
                            onUpdatePerformanceGoal(goal.id, {
                              currentValue: goal.currentValue + 1,
                              status: goal.status,
                            })
                          }
                          aria-label="Aumentar valor"
                          icon={<Plus className="h-3.5 w-3.5" />}
                        />
                        <Badge tone={pct >= 100 ? 'emerald' : 'cyan'} className="ml-1 font-mono">
                          {formatPercent(pct)}
                        </Badge>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Roadmap Trimestral */}
            <div className="space-y-3 border-t border-[var(--border-subtle)] pt-5">
              <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <Map className="h-4 w-4 shrink-0" aria-hidden="true" />
                Roadmap 2026
              </h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {roadmap.map((phase) => (
                  <div
                    key={phase.id}
                    className="space-y-3 rounded-2xl bg-[var(--bg-elevated)] p-4"
                  >
                    <div>
                      <span className="text-[11px] font-medium text-cyan-700 dark:text-cyan-400">
                        {phase.phase} · {phase.period}
                      </span>
                      <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                        {phase.title}
                      </h4>
                    </div>
                    <div className="space-y-2">
                      {phase.milestones.map((ms) => (
                        <label
                          key={ms.id}
                          className="flex cursor-pointer items-start gap-2 text-xs"
                        >
                          <input
                            type="checkbox"
                            checked={ms.completed}
                            onChange={() => onToggleRoadmapMilestone(phase.id, ms.id)}
                            className="mt-0.5 h-3.5 w-3.5 rounded border-[var(--border-strong)] accent-emerald-600"
                          />
                          <span
                            className={
                              ms.completed
                                ? 'text-[var(--text-muted)] line-through'
                                : 'text-[var(--text-secondary)]'
                            }
                          >
                            {ms.title}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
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
  const [isAddingItem, setIsAddingItem] = useState(false);
  const [newItemName, setNewItemName] = useState('');
  const [newItemDetails, setNewItemDetails] = useState('');
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDetails, setEditDetails] = useState('');
  const [confirmDeletePlan, setConfirmDeletePlan] = useState(false);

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
            Item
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
          onSubmit={(e) => {
            e.preventDefault();
            if (!newItemName.trim()) return;
            onAddItem(newItemName, newItemDetails);
            setNewItemName('');
            setNewItemDetails('');
            setIsAddingItem(false);
          }}
          className="flex flex-wrap items-center gap-2 rounded-xl bg-[var(--bg-elevated)] p-3"
        >
          <Input
            inputSize="sm"
            type="text"
            required
            value={newItemName}
            onChange={(e) => setNewItemName(e.target.value)}
            placeholder="Nome do exercício/módulo…"
            className="min-w-[140px] flex-1"
          />
          <Input
            inputSize="sm"
            type="text"
            value={newItemDetails}
            onChange={(e) => setNewItemDetails(e.target.value)}
            placeholder="Detalhes (ex.: 4x10 ou 45min)"
            className="min-w-[120px] flex-1"
          />
          <Button type="submit" variant="success" size="xs">
            Adicionar
          </Button>
        </form>
      )}

      <div className="divide-y divide-[var(--border-subtle)] rounded-xl bg-[var(--bg-elevated)]/60">
        {plan.items.length === 0 ? (
          <p className="p-4 text-center text-xs text-[var(--text-muted)]">
            Nenhum item ainda. Clique em <strong>+ Item</strong> para adicionar.
          </p>
        ) : (
          plan.items.map((item) => (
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
                  onSubmit={(e) => {
                    e.preventDefault();
                    onEditItem(item.id, { name: editName, details: editDetails });
                    setEditingItemId(null);
                  }}
                  className="flex flex-1 flex-wrap items-center gap-1.5"
                >
                  <Input
                    inputSize="sm"
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="min-w-[120px] flex-1"
                  />
                  <Input
                    inputSize="sm"
                    type="text"
                    value={editDetails}
                    onChange={(e) => setEditDetails(e.target.value)}
                    className="min-w-[100px] flex-1"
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
                    <span className="block text-[11px] text-[var(--text-muted)]">
                      {item.details}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => {
                        setEditingItemId(item.id);
                        setEditName(item.name);
                        setEditDetails(item.details);
                      }}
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
          ))
        )}
      </div>
    </div>
  );
}
