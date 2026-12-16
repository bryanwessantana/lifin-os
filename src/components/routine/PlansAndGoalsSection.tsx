'use client';

import { Check, Dumbbell, Map, Minus, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useLifeOs } from '@/context/LifeOsContext';
import { calculatePerformanceGoalPercent } from '@/lib/calculations';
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

const STATUS_STYLE: Record<GoalStatus, string> = {
  EM_ANDAMENTO: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300',
  CONCLUIDA: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  ATRASADA: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  PLANEJADA: 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
};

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
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-lg shadow-black/20">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
            <Dumbbell className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
            Planos de Treino, Estudos &amp; Metas de Performance
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Acompanhe fichas, trilhas de estudo e objetivos estratégicos do ano.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1">
            {(
              [
                { id: 'TREINOS', label: 'Treinos' },
                { id: 'ESTUDOS', label: 'Estudos' },
                { id: 'METAS', label: 'Metas de Performance' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setIsNewPlanOpen(false);
                    setIsNewGoalOpen(false);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeTab === 'METAS' ? (
            <button
              type="button"
              onClick={() => setIsNewGoalOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-cyan-500 dark:bg-cyan-500 dark:text-slate-950"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Nova meta
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsNewPlanOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-cyan-500 dark:bg-cyan-500 dark:text-slate-950"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {activeTab === 'TREINOS' ? 'Novo treino' : 'Novo estudo'}
            </button>
          )}
        </div>
      </div>

      {isNewPlanOpen && activeTab !== 'METAS' && (
        <form
          onSubmit={handleCreatePlan}
          className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-cyan-500/30 bg-[var(--bg-elevated)] p-3.5 sm:grid-cols-2 lg:grid-cols-5"
        >
          <input
            type="text"
            required
            value={newPlanTitle}
            onChange={(e) => setNewPlanTitle(e.target.value)}
            placeholder={
              activeTab === 'TREINOS'
                ? 'Título do treino (ex.: Push / Pull)'
                : 'Título do estudo (ex.: Inglês / TypeScript)'
            }
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
          />
          {activeTab === 'TREINOS' && (
            <select
              value={newPlanType}
              onChange={(e) => setNewPlanType(e.target.value as PlanType)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
            >
              <option value="ACADEMIA">Academia</option>
              <option value="ARTE_MARCIAL">Arte Marcial / Cardio</option>
            </select>
          )}
          <input
            type="text"
            value={newPlanFocus}
            onChange={(e) => setNewPlanFocus(e.target.value)}
            placeholder="Foco / objetivo..."
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
          />
          <input
            type="number"
            min="10"
            max="300"
            value={newPlanDuration}
            onChange={(e) => setNewPlanDuration(e.target.value)}
            placeholder="Duração (min)"
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
          />
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="flex-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              Criar plano
            </button>
            <button
              type="button"
              onClick={() => setIsNewPlanOpen(false)}
              aria-label="Cancelar"
              className="rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--text-secondary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
      )}

      {isNewGoalOpen && activeTab === 'METAS' && (
        <form
          onSubmit={handleCreatePerfGoal}
          className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-cyan-500/30 bg-[var(--bg-elevated)] p-3.5 sm:grid-cols-2 lg:grid-cols-6"
        >
          <input
            type="text"
            required
            value={newGoalTitle}
            onChange={(e) => setNewGoalTitle(e.target.value)}
            placeholder="Título da meta (ex.: Ler 12 livros)"
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none lg:col-span-2"
          />
          <select
            value={newGoalArea}
            onChange={(e) => setNewGoalArea(e.target.value as PerformanceArea)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
          >
            <option value="SAUDE">Saúde</option>
            <option value="CARREIRA_TECH">Carreira / Tech</option>
            <option value="EDUCACAO">Educação</option>
            <option value="ESPIRITUAL">Espiritual</option>
            <option value="FINANCAS">Finanças</option>
          </select>
          <div className="flex gap-2">
            <input
              type="number"
              min="1"
              required
              value={newGoalTarget}
              onChange={(e) => setNewGoalTarget(e.target.value)}
              placeholder="Alvo"
              className="w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
            />
            <input
              type="text"
              value={newGoalUnit}
              onChange={(e) => setNewGoalUnit(e.target.value)}
              placeholder="Unidade"
              className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <input
            type="date"
            value={newGoalDeadline}
            onChange={(e) => setNewGoalDeadline(e.target.value)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
          />
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="flex-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              Criar meta
            </button>
            <button
              type="button"
              onClick={() => setIsNewGoalOpen(false)}
              aria-label="Cancelar"
              className="rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--text-secondary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
      )}

      {/* Aba Treinos */}
      {activeTab === 'TREINOS' && (
        <div className="mt-4">
          {trainingPlans.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-secondary)]">
              <p>Nenhum plano de treino cadastrado nesta rotina.</p>
              <button
                type="button"
                onClick={() => setIsNewPlanOpen(true)}
                className="mt-2 inline-flex items-center gap-1 rounded-lg bg-cyan-500/15 px-3 py-1.5 font-semibold text-cyan-700 hover:bg-cyan-500/25 dark:text-cyan-300"
              >
                <Plus className="h-3.5 w-3.5" /> Criar primeiro treino
              </button>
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
        <div className="mt-4">
          {studyPlans.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-secondary)]">
              <p>Nenhuma trilha de estudos cadastrada ainda.</p>
              <button
                type="button"
                onClick={() => setIsNewPlanOpen(true)}
                className="mt-2 inline-flex items-center gap-1 rounded-lg bg-cyan-500/15 px-3 py-1.5 font-semibold text-cyan-700 hover:bg-cyan-500/25 dark:text-cyan-300"
              >
                <Plus className="h-3.5 w-3.5" /> Criar primeira trilha de estudo
              </button>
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
        <div className="mt-4 space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {performanceGoals.map((goal) => {
              const pct = calculatePerformanceGoalPercent(
                goal.currentValue,
                goal.targetValue,
              );
              return (
                <div
                  key={goal.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                        {goal.area} · Prazo: {formatDateBR(goal.deadline)}
                      </span>
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        {goal.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <select
                        aria-label={`Status de ${goal.title}`}
                        value={goal.status}
                        onChange={(e) =>
                          onUpdatePerformanceGoal(goal.id, {
                            currentValue: goal.currentValue,
                            status: e.target.value as GoalStatus,
                          })
                        }
                        className={`rounded-md px-2 py-1 text-[11px] font-semibold focus:outline-none ${STATUS_STYLE[goal.status]}`}
                      >
                        <option value="EM_ANDAMENTO">Em andamento</option>
                        <option value="CONCLUIDA">Concluída</option>
                        <option value="ATRASADA">Atrasada</option>
                        <option value="PLANEJADA">Planejada</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingGoalId(goal.id);
                          setEditGoalTitle(goal.title);
                          setEditGoalMetric(goal.metricLabel);
                          setEditGoalTarget(String(goal.targetValue));
                          setEditGoalUnit(goal.unit);
                          setEditGoalDeadline(goal.deadline);
                        }}
                        aria-label={`Editar meta ${goal.title}`}
                        className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      {confirmDeleteGoalId === goal.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            deletePerformanceGoal(goal.id);
                            setConfirmDeleteGoalId(null);
                          }}
                          className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-semibold text-white"
                        >
                          Confirmar
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteGoalId(goal.id)}
                          aria-label={`Excluir meta ${goal.title}`}
                          className="rounded p-1 text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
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
                      className="grid grid-cols-2 gap-2 rounded-lg border border-cyan-500/30 bg-[var(--bg-surface)] p-2.5 text-xs"
                    >
                      <input
                        type="text"
                        required
                        value={editGoalTitle}
                        onChange={(e) => setEditGoalTitle(e.target.value)}
                        className="col-span-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs"
                      />
                      <input
                        type="number"
                        min="1"
                        required
                        value={editGoalTarget}
                        onChange={(e) => setEditGoalTarget(e.target.value)}
                        className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs"
                      />
                      <input
                        type="text"
                        value={editGoalUnit}
                        onChange={(e) => setEditGoalUnit(e.target.value)}
                        className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs"
                      />
                      <div className="col-span-2 flex justify-end gap-1.5">
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1 rounded bg-emerald-500 px-2 py-1 text-[11px] font-semibold text-slate-950"
                        >
                          <Check className="h-3 w-3" /> Salvar
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingGoalId(null)}
                          className="rounded border border-[var(--border-subtle)] px-2 py-1 text-[11px]"
                        >
                          Cancelar
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className="h-full rounded-full bg-cyan-400 transition-all duration-300"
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
                      <button
                        type="button"
                        onClick={() =>
                          onUpdatePerformanceGoal(goal.id, {
                            currentValue: Math.max(0, goal.currentValue - 1),
                            status: goal.status,
                          })
                        }
                        aria-label="Diminuir valor"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdatePerformanceGoal(goal.id, {
                            currentValue: goal.currentValue + 1,
                            status: goal.status,
                          })
                        }
                        aria-label="Aumentar valor"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <span className="ml-1 font-mono font-semibold text-cyan-700 dark:text-cyan-300">
                        {formatPercent(pct)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Roadmap Trimestral */}
          <div className="space-y-3">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              <Map className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              Roadmap 2026
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {roadmap.map((phase) => (
                <div
                  key={phase.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 space-y-2.5"
                >
                  <div>
                    <span className="text-[11px] font-semibold text-cyan-600 dark:text-cyan-400">
                      {phase.phase} · {phase.period}
                    </span>
                    <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                      {phase.title}
                    </h4>
                  </div>
                  <div className="space-y-1.5">
                    {phase.milestones.map((ms) => (
                      <label
                        key={ms.id}
                        className="flex cursor-pointer items-start gap-2 text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={ms.completed}
                          onChange={() =>
                            onToggleRoadmapMilestone(phase.id, ms.id)
                          }
                          className="mt-0.5 h-3.5 w-3.5 rounded border-slate-600 bg-[var(--bg-subtle)] text-emerald-500"
                        />
                        <span
                          className={
                            ms.completed
                              ? 'line-through text-[var(--text-muted)]'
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
    </section>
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
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span className={`text-[11px] font-semibold uppercase tracking-wider ${accentClass}`}>
            {plan.scheduleDays.join(' · ')} · {plan.durationMinutes} min
          </span>
          <h3 className="truncate text-base font-semibold text-[var(--text-primary)]">
            {plan.title}
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{plan.focus}</p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setIsAddingItem((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-cyan-500/40"
          >
            <Plus className="h-3 w-3" /> Item
          </button>
          {confirmDeletePlan ? (
            <button
              type="button"
              onClick={() => {
                onDeletePlan();
                setConfirmDeletePlan(false);
              }}
              className="rounded-lg bg-rose-600 px-2 py-1 text-[10px] font-semibold text-white"
            >
              Confirmar
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDeletePlan(true)}
              aria-label={`Excluir plano ${plan.title}`}
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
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
          className="flex flex-wrap items-center gap-2 rounded-lg border border-cyan-500/30 bg-[var(--bg-surface)] p-2.5"
        >
          <input
            type="text"
            required
            value={newItemName}
            onChange={(e) => setNewItemName(e.target.value)}
            placeholder="Nome do exercício/módulo..."
            className="min-w-[140px] flex-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs"
          />
          <input
            type="text"
            value={newItemDetails}
            onChange={(e) => setNewItemDetails(e.target.value)}
            placeholder="Detalhes (ex.: 4x10 ou 45min)"
            className="min-w-[120px] flex-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs"
          />
          <button
            type="submit"
            className="rounded bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-slate-950"
          >
            Adicionar
          </button>
        </form>
      )}

      <div className="space-y-2 pt-1">
        {plan.items.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[var(--border-subtle)] p-3 text-center text-xs text-[var(--text-muted)]">
            Nenhum item ainda. Clique em <strong>+ Item</strong> para adicionar.
          </p>
        ) : (
          plan.items.map((item) => (
            <div
              key={item.id}
              className="flex items-start gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5"
            >
              <input
                type="checkbox"
                checked={Boolean(item.completed)}
                onChange={() => onToggleItem(item.id)}
                aria-label={item.name}
                className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-[var(--bg-subtle)] text-cyan-500"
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
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="min-w-[120px] flex-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs"
                  />
                  <input
                    type="text"
                    value={editDetails}
                    onChange={(e) => setEditDetails(e.target.value)}
                    className="min-w-[100px] flex-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs"
                  />
                  <button
                    type="submit"
                    aria-label="Salvar item"
                    className="rounded bg-emerald-500 p-1 text-slate-950"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingItemId(null)}
                    aria-label="Cancelar edição"
                    className="rounded p-1 text-[var(--text-muted)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </form>
              ) : (
                <>
                  <div
                    onClick={() => onToggleItem(item.id)}
                    className="min-w-0 flex-1 cursor-pointer"
                  >
                    <span
                      className={`block text-xs font-medium ${
                        item.completed
                          ? 'line-through text-[var(--text-muted)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {item.name}
                    </span>
                    <span className="block text-[11px] text-[var(--text-secondary)]">
                      {item.details}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingItemId(item.id);
                        setEditName(item.name);
                        setEditDetails(item.details);
                      }}
                      aria-label={`Editar ${item.name}`}
                      className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteItem(item.id)}
                      aria-label={`Excluir ${item.name}`}
                      className="rounded p-1 text-[var(--text-muted)] hover:text-rose-600"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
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
