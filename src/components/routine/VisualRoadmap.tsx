'use client';

import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Flag,
  ListTree,
  Map as MapIcon,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import type {
  RoadmapMilestone,
  RoadmapPhase,
  RoutineCategoryId,
} from '@/types/routine';

interface VisualRoadmapProps {
  roadmap: RoadmapPhase[];
  onToggleMilestone: (phaseId: string, milestoneId: string) => void;
  onAddPhase?: (payload: { phase: string; title: string; period: string }) => void;
  onEditPhase?: (
    phaseId: string,
    updates: { phase: string; title: string; period: string },
  ) => void;
  onDeletePhase?: (phaseId: string) => void;
  onAddMilestone?: (
    phaseId: string,
    payload: { title: string; category?: RoutineCategoryId },
  ) => void;
  onEditMilestone?: (phaseId: string, milestoneId: string, title: string) => void;
  onReorderMilestone?: (
    phaseId: string,
    milestoneId: string,
    direction: 'up' | 'down',
  ) => void;
  onDeleteMilestone?: (phaseId: string, milestoneId: string) => void;
  onAddSubMilestone?: (phaseId: string, milestoneId: string, title: string) => void;
  onToggleSubMilestone?: (phaseId: string, milestoneId: string, subId: string) => void;
  onDeleteSubMilestone?: (phaseId: string, milestoneId: string, subId: string) => void;
}

function isMilestoneEffectivelyDone(ms: RoadmapMilestone): boolean {
  const subs = ms.subMilestones ?? [];
  if (subs.length > 0) {
    return subs.every((s) => s.completed);
  }
  return Boolean(ms.completed);
}

function getMilestoneProgressFraction(ms: RoadmapMilestone): number {
  const subs = ms.subMilestones ?? [];
  if (subs.length > 0) {
    const done = subs.filter((s) => s.completed).length;
    return done / subs.length;
  }
  return ms.completed ? 1 : 0;
}

function buildWindingRoadGeometry(countWithFinish: number) {
  const isCompact = countWithFinish <= 3;
  const svgWidth =
    countWithFinish <= 2
      ? 340
      : countWithFinish === 3
        ? 440
        : Math.max(580, countWithFinish * 170);
  const svgHeight = 200;
  const padX = isCompact ? 64 : 70;
  const usableWidth = svgWidth - padX * 2;
  const stepX = countWithFinish > 1 ? usableWidth / (countWithFinish - 1) : 0;

  const points: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < countWithFinish; i += 1) {
    const x = padX + i * stepX;
    const y =
      i === countWithFinish - 1
        ? countWithFinish % 2 === 0
          ? 64
          : 136
        : i % 2 === 0
          ? 142
          : 58;
    points.push({ x, y });
  }

  let pathD = '';
  if (points.length > 0) {
    pathD = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i += 1) {
      const prev = points[i - 1];
      const curr = points[i];
      const midX = (prev.x + curr.x) / 2;
      pathD += ` C ${midX} ${prev.y}, ${midX} ${curr.y}, ${curr.x} ${curr.y}`;
    }
  }

  return { svgWidth, svgHeight, points, pathD };
}

export function VisualRoadmap({
  roadmap,
  onToggleMilestone,
  onAddPhase,
  onEditPhase,
  onDeletePhase,
  onAddMilestone,
  onEditMilestone,
  onReorderMilestone,
  onDeleteMilestone,
  onAddSubMilestone,
  onToggleSubMilestone,
  onDeleteSubMilestone,
}: VisualRoadmapProps) {
  const { accountProfile } = useLifeOs();
  const lang = accountProfile.language;
  const isEn = lang === 'en';

  const [selectedPhaseId, setSelectedPhaseId] = useState<string>(roadmap[0]?.id ?? '');
  const [isAddingPhase, setIsAddingPhase] = useState(false);
  const [newPhaseCode, setNewPhaseCode] = useState('');
  const [newPhaseTitle, setNewPhaseTitle] = useState('');
  const [newPhasePeriod, setNewPhasePeriod] = useState('');
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');

  // Editar / excluir etapa inteira
  const [isEditingPhase, setIsEditingPhase] = useState(false);
  const [editPhaseCode, setEditPhaseCode] = useState('');
  const [editPhaseTitle, setEditPhaseTitle] = useState('');
  const [editPhasePeriod, setEditPhasePeriod] = useState('');
  const [confirmDeletePhaseId, setConfirmDeletePhaseId] = useState<string | null>(null);

  // Gestão inline de marcos e submarcos
  const [expandedMilestoneId, setExpandedMilestoneId] = useState<string | null>(null);
  const [editingMilestoneId, setEditingMilestoneId] = useState<string | null>(null);
  const [editMilestoneTitle, setEditMilestoneTitle] = useState('');
  const [newSubTitles, setNewSubTitles] = useState<Record<string, string>>({});

  const activeIndex = Math.max(
    0,
    roadmap.findIndex((p) => p.id === selectedPhaseId),
  );
  const activePhase = roadmap[activeIndex] ?? roadmap[0] ?? null;

  const milestones = activePhase?.milestones ?? [];
  const totalMilestones = milestones.length;
  const completedCount = milestones.filter(isMilestoneEffectivelyDone).length;

  const weightedProgress =
    totalMilestones > 0
      ? milestones.reduce((acc, m) => acc + getMilestoneProgressFraction(m), 0) /
        totalMilestones
      : 0;
  const progressPercent = Math.round(weightedProgress * 100);
  const isFinished = totalMilestones > 0 && completedCount === totalMilestones;

  const nextPendingIndex = milestones.findIndex((m) => !isMilestoneEffectivelyDone(m));
  const geometry = buildWindingRoadGeometry(totalMilestones + 1);

  const handleCreatePhase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPhaseTitle.trim() || !onAddPhase) return;
    onAddPhase({
      phase: newPhaseCode.trim() || `${isEn ? 'Stage' : 'Etapa'} ${roadmap.length + 1}`,
      title: newPhaseTitle.trim(),
      period: newPhasePeriod.trim() || (isEn ? 'Open' : 'Em aberto'),
    });
    setNewPhaseCode('');
    setNewPhaseTitle('');
    setNewPhasePeriod('');
    setIsAddingPhase(false);
  };

  const startEditActivePhase = () => {
    if (!activePhase) return;
    setEditPhaseCode(activePhase.phase);
    setEditPhaseTitle(activePhase.title);
    setEditPhasePeriod(activePhase.period);
    setIsEditingPhase(true);
    setConfirmDeletePhaseId(null);
  };

  const handleSavePhaseEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePhase || !editPhaseTitle.trim() || !onEditPhase) return;
    onEditPhase(activePhase.id, {
      phase: editPhaseCode.trim() || activePhase.phase,
      title: editPhaseTitle.trim(),
      period: editPhasePeriod.trim() || activePhase.period,
    });
    setIsEditingPhase(false);
  };

  const handleDeleteActivePhase = (phaseId: string) => {
    if (!onDeletePhase) return;
    onDeletePhase(phaseId);
    setConfirmDeletePhaseId(null);
    setIsEditingPhase(false);
    setExpandedMilestoneId(null);
    const remaining = roadmap.filter((p) => p.id !== phaseId);
    setSelectedPhaseId(remaining[0]?.id ?? '');
  };

  const handleCreateMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePhase || !newMilestoneTitle.trim() || !onAddMilestone) return;
    onAddMilestone(activePhase.id, { title: newMilestoneTitle.trim() });
    setNewMilestoneTitle('');
  };

  const handleSaveMilestoneEdit = (e: React.FormEvent, milestoneId: string) => {
    e.preventDefault();
    if (!activePhase || !editMilestoneTitle.trim() || !onEditMilestone) return;
    onEditMilestone(activePhase.id, milestoneId, editMilestoneTitle.trim());
    setEditingMilestoneId(null);
  };

  const handleAddSub = (e: React.FormEvent, milestoneId: string) => {
    e.preventDefault();
    const text = (newSubTitles[milestoneId] ?? '').trim();
    if (!activePhase || !text || !onAddSubMilestone) return;
    onAddSubMilestone(activePhase.id, milestoneId, text);
    setNewSubTitles((prev) => ({ ...prev, [milestoneId]: '' }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <MapIcon className="h-4 w-4 text-amber-500" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            {t(lang, 'roadmap.title')}
          </h3>
        </div>
        {onAddPhase && (
          <Button
            variant={isAddingPhase ? 'outline' : 'secondary'}
            size="sm"
            className="w-full justify-center sm:w-auto"
            onClick={() => setIsAddingPhase((prev) => !prev)}
            icon={
              isAddingPhase ? (
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )
            }
          >
            {isAddingPhase ? t(lang, 'common.close') : t(lang, 'roadmap.newStage')}
          </Button>
        )}
      </div>

      {isAddingPhase && onAddPhase && (
        <form
          onSubmit={handleCreatePhase}
          className="grid grid-cols-1 gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 sm:grid-cols-4"
        >
          <Input
            inputSize="sm"
            type="text"
            value={newPhaseCode}
            onChange={(e) => setNewPhaseCode(e.target.value)}
            placeholder={isEn ? 'Stage (e.g. Q1, Phase 1)' : 'Fase (ex.: Q1, Etapa 1)'}
            aria-label={isEn ? 'Stage code' : 'Código da etapa'}
          />
          <Input
            inputSize="sm"
            type="text"
            required
            value={newPhaseTitle}
            onChange={(e) => setNewPhaseTitle(e.target.value)}
            placeholder={isEn ? 'Main stage goal' : 'Objetivo principal da etapa'}
            aria-label={isEn ? 'Stage title' : 'Título da etapa'}
            className="sm:col-span-2"
          />
          <div className="flex gap-2">
            <Input
              inputSize="sm"
              type="text"
              value={newPhasePeriod}
              onChange={(e) => setNewPhasePeriod(e.target.value)}
              placeholder={isEn ? 'Period (e.g. Jan–Mar)' : 'Período (ex.: Jan–Mar)'}
              aria-label={isEn ? 'Stage period' : 'Período da etapa'}
            />
            <Button type="submit" variant="success" size="sm">
              {t(lang, 'common.save')}
            </Button>
          </div>
        </form>
      )}

      {!activePhase ? (
        <EmptyState
          compact
          icon={<Flag />}
          title={t(lang, 'roadmap.emptyTitle')}
          description={t(lang, 'roadmap.emptyDescription')}
          action={
            onAddPhase ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsAddingPhase(true)}
                icon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                {t(lang, 'roadmap.createFirstStage')}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
          {/* Seletor de etapas */}
          <div className="scrollbar-none flex items-center gap-1.5 overflow-x-auto pb-1">
            {roadmap.map((phase) => {
              const isActive = phase.id === activePhase.id;
              const phaseDone = phase.milestones.filter(isMilestoneEffectivelyDone).length;
              const phaseTotal = phase.milestones.length;
              const phaseComplete = phaseTotal > 0 && phaseDone === phaseTotal;

              return (
                <div
                  key={phase.id}
                  className={cn(
                    'relative inline-flex shrink-0 items-center rounded-xl transition-colors',
                    isActive
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {isActive && (
                    <motion.span
                      layoutId="roadmap-phase-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)]"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPhaseId(phase.id);
                      setExpandedMilestoneId(null);
                      setIsEditingPhase(false);
                      setConfirmDeletePhaseId(null);
                    }}
                    className="relative z-10 inline-flex cursor-pointer items-center gap-2 px-3 py-2 text-xs font-medium"
                  >
                    <span
                      className={cn(
                        'h-2 w-2 rounded-full',
                        phaseComplete ? 'bg-emerald-500' : 'bg-amber-500',
                      )}
                    />
                    <span className="font-semibold">{phase.phase}</span>
                    <span className="hidden sm:inline">{phase.title}</span>
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">
                      {phaseDone}/{phaseTotal}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activePhase.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="space-y-5"
            >
              {/* Cabeçalho da etapa ativa com Editar / Excluir etapa */}
              {isEditingPhase ? (
                <form
                  onSubmit={handleSavePhaseEdit}
                  className="grid grid-cols-1 gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 sm:grid-cols-4"
                >
                  <Input
                    inputSize="sm"
                    type="text"
                    value={editPhaseCode}
                    onChange={(e) => setEditPhaseCode(e.target.value)}
                    placeholder={isEn ? 'Stage' : 'Fase'}
                    aria-label={isEn ? 'Edit stage code' : 'Editar código da etapa'}
                  />
                  <Input
                    inputSize="sm"
                    type="text"
                    required
                    value={editPhaseTitle}
                    onChange={(e) => setEditPhaseTitle(e.target.value)}
                    placeholder={isEn ? 'Stage title' : 'Título da etapa'}
                    aria-label={isEn ? 'Edit stage title' : 'Editar título da etapa'}
                    className="sm:col-span-2"
                  />
                  <div className="flex items-center gap-1.5">
                    <Input
                      inputSize="sm"
                      type="text"
                      value={editPhasePeriod}
                      onChange={(e) => setEditPhasePeriod(e.target.value)}
                      placeholder={isEn ? 'Period' : 'Período'}
                      aria-label={isEn ? 'Edit stage period' : 'Editar período da etapa'}
                    />
                    <Button
                      type="submit"
                      variant="success"
                      size="icon-sm"
                      aria-label={t(lang, 'common.save')}
                      icon={<Check className="h-3.5 w-3.5" />}
                    />
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setIsEditingPhase(false)}
                      aria-label={t(lang, 'common.cancel')}
                      icon={<X className="h-3.5 w-3.5" />}
                    />
                  </div>
                </form>
              ) : (
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={isFinished ? 'emerald' : 'amber'}>
                        {activePhase.phase}
                      </Badge>
                      <h4 className="text-base font-semibold text-[var(--text-primary)]">
                        {activePhase.title}
                      </h4>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      {isEn ? 'Period' : 'Período'}: {activePhase.period} ·{' '}
                      {t(lang, 'roadmap.hint')}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={isFinished ? 'emerald' : 'amber'} className="font-mono">
                      {completedCount}/{totalMilestones}{' '}
                      {isEn ? 'milestones' : 'marcos'}
                    </Badge>
                    <span
                      className={cn(
                        'font-mono text-lg font-bold tabular-nums',
                        isFinished
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400',
                      )}
                    >
                      {progressPercent}%
                    </span>

                    {(onEditPhase || onDeletePhase) && (
                      <div className="flex items-center gap-1 border-l border-[var(--border-subtle)] pl-2">
                        {onEditPhase && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={startEditActivePhase}
                            aria-label={isEn ? 'Edit stage' : 'Editar etapa'}
                            title={isEn ? 'Edit stage' : 'Editar etapa'}
                            icon={<Pencil className="h-3.5 w-3.5" />}
                          />
                        )}
                        {onDeletePhase &&
                          (confirmDeletePhaseId === activePhase.id ? (
                            <div className="flex items-center gap-1">
                              <Button
                                variant="danger"
                                size="xs"
                                onClick={() => handleDeleteActivePhase(activePhase.id)}
                              >
                                {isEn ? 'Delete stage' : 'Confirmar exclusão'}
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => setConfirmDeletePhaseId(null)}
                                aria-label={t(lang, 'common.cancel')}
                                icon={<X className="h-3.5 w-3.5" />}
                              />
                            </div>
                          ) : (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => setConfirmDeletePhaseId(activePhase.id)}
                              aria-label={isEn ? 'Delete stage' : 'Excluir etapa'}
                              title={isEn ? 'Delete stage' : 'Excluir etapa'}
                              className="text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                              icon={<Trash2 className="h-3.5 w-3.5" />}
                            />
                          ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Trilha Sinuosa em SVG (Sobe e Desce) */}
              {milestones.length === 0 ? (
                <EmptyState
                  compact
                  icon={<Flag />}
                  title={
                    isEn ? 'No milestones in this stage yet' : 'Nenhum marco nesta etapa ainda'
                  }
                  description={
                    isEn
                      ? 'Add the first milestone below or delete this stage above.'
                      : 'Adicione o primeiro marco abaixo para desenhar a trilha sinuosa, ou exclua esta etapa no topo.'
                  }
                />
              ) : (
                <div
                  className={cn(
                    'rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 p-3 sm:p-5',
                    totalMilestones > 2 ? 'overflow-x-auto' : 'overflow-hidden',
                  )}
                >
                  <div
                    className="relative mx-auto w-full"
                    style={
                      totalMilestones <= 2
                        ? { maxWidth: `${geometry.svgWidth}px` }
                        : {
                            minWidth: `${Math.min(geometry.svgWidth, 520)}px`,
                            maxWidth: `${geometry.svgWidth}px`,
                          }
                    }
                  >
                    <svg
                      viewBox={`0 0 ${geometry.svgWidth} ${geometry.svgHeight}`}
                      className="h-[205px] w-full overflow-visible"
                      role="img"
                      aria-label={`${activePhase.title} (${progressPercent}%)`}
                    >
                      <path
                        d={geometry.pathD}
                        fill="none"
                        stroke="var(--border-strong)"
                        strokeOpacity="0.45"
                        strokeWidth={12}
                        strokeLinecap="round"
                      />
                      <path
                        d={geometry.pathD}
                        fill="none"
                        stroke="var(--bg-surface)"
                        strokeOpacity="0.85"
                        strokeWidth={2}
                        strokeDasharray="7 7"
                        strokeLinecap="round"
                      />
                      <motion.path
                        d={geometry.pathD}
                        fill="none"
                        stroke={isFinished ? '#10b981' : '#f59e0b'}
                        strokeWidth={8}
                        strokeLinecap="round"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: weightedProgress }}
                        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                      />
                    </svg>

                    {milestones.map((ms, idx) => {
                      const pt = geometry.points[idx];
                      const done = isMilestoneEffectivelyDone(ms);
                      const isNextPending = idx === nextPendingIndex;
                      const subs = ms.subMilestones ?? [];
                      const subsDone = subs.filter((s) => s.completed).length;
                      const leftPct = (pt.x / geometry.svgWidth) * 100;
                      const topPct = (pt.y / geometry.svgHeight) * 100;
                      const labelAbove = pt.y > 100;

                      return (
                        <div
                          key={ms.id}
                          style={{
                            left: `${leftPct}%`,
                            top: `${topPct}%`,
                          }}
                          className="absolute -translate-x-1/2 -translate-y-1/2"
                        >
                          <div className="relative flex flex-col items-center">
                            {isNextPending && (
                              <span
                                className="pointer-events-none absolute inset-0 -m-1.5 rounded-full bg-amber-400/45 animate-ping"
                                aria-hidden="true"
                              />
                            )}

                            <button
                              type="button"
                              onClick={() => onToggleMilestone(activePhase.id, ms.id)}
                              title={
                                done
                                  ? `${ms.title} — ${isEn ? 'Click to undo' : 'Clique para desmarcar'}`
                                  : `${ms.title} — ${isEn ? 'Click to complete' : 'Clique para concluir'}`
                              }
                              className={cn(
                                'group/node relative z-10 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border-2 text-xs font-bold shadow-sm transition-transform hover:scale-110',
                                done
                                  ? 'border-emerald-500 bg-emerald-500 text-white'
                                  : isNextPending
                                    ? 'border-amber-500 bg-amber-500 text-slate-950 shadow-amber-500/35'
                                    : 'border-amber-500/65 bg-[var(--bg-surface)] text-amber-600 dark:text-amber-400',
                              )}
                            >
                              {done ? (
                                <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
                              ) : (
                                <>
                                  <span className="font-mono group-hover/node:hidden">
                                    {idx + 1}
                                  </span>
                                  <Check
                                    className="hidden h-4 w-4 group-hover/node:block"
                                    strokeWidth={3}
                                    aria-hidden="true"
                                  />
                                </>
                              )}
                            </button>

                            <div
                              className={cn(
                                'absolute left-1/2 w-32 -translate-x-1/2 text-center',
                                labelAbove ? 'bottom-12' : 'top-12',
                              )}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedMilestoneId((prev) =>
                                    prev === ms.id ? null : ms.id,
                                  )
                                }
                                className={cn(
                                  'line-clamp-2 cursor-pointer text-[11px] leading-tight font-semibold transition-colors',
                                  done
                                    ? 'text-emerald-700 dark:text-emerald-300'
                                    : isNextPending
                                      ? 'text-amber-700 dark:text-amber-300'
                                      : 'text-[var(--text-primary)] hover:text-amber-600',
                                )}
                              >
                                {ms.title}
                              </button>
                              {subs.length > 0 && (
                                <span className="mt-0.5 block font-mono text-[10px] text-[var(--text-muted)]">
                                  {subsDone}/{subs.length} sub
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {/* Bandeira de Linha de Chegada */}
                    {(() => {
                      const finishPt = geometry.points[geometry.points.length - 1];
                      const leftPct = (finishPt.x / geometry.svgWidth) * 100;
                      const topPct = (finishPt.y / geometry.svgHeight) * 100;
                      const labelAbove = finishPt.y > 100;
                      return (
                        <div
                          style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                          className="absolute -translate-x-1/2 -translate-y-1/2"
                        >
                          <div className="relative flex flex-col items-center">
                            <motion.div
                              animate={isFinished ? { scale: [1, 1.15, 1] } : { scale: 1 }}
                              transition={{ duration: 0.45 }}
                              className={cn(
                                'relative z-10 flex h-11 w-11 items-center justify-center rounded-full border-2 shadow-sm transition-colors',
                                isFinished
                                  ? 'border-emerald-500 bg-emerald-500 text-white'
                                  : 'border-dashed border-amber-500/60 bg-[var(--bg-surface)] text-amber-600 dark:text-amber-400',
                              )}
                            >
                              <Flag className="h-4 w-4" aria-hidden="true" />
                            </motion.div>
                            <span
                              className={cn(
                                'absolute left-1/2 w-28 -translate-x-1/2 text-center text-[11px] font-semibold',
                                labelAbove ? 'bottom-13' : 'top-13',
                                isFinished
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-[var(--text-muted)]',
                              )}
                            >
                              {isFinished
                                ? t(lang, 'roadmap.completed')
                                : t(lang, 'roadmap.finishLine')}
                            </span>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}

              {/* Lista gerenciável de Marcos com botão claro "Concluir" / "Concluído" */}
              {milestones.length > 0 && (
                <div className="space-y-2">
                  {milestones.map((ms, idx) => {
                    const done = isMilestoneEffectivelyDone(ms);
                    const isNextPending = idx === nextPendingIndex;
                    const subs = ms.subMilestones ?? [];
                    const subsDone = subs.filter((s) => s.completed).length;
                    const isExpanded = expandedMilestoneId === ms.id;
                    const isEditing = editingMilestoneId === ms.id;

                    return (
                      <div
                        key={ms.id}
                        className={cn(
                          'rounded-xl border p-3 transition-colors',
                          done
                            ? 'border-emerald-500/35 bg-emerald-500/6'
                            : isNextPending
                              ? 'border-amber-500/45 bg-amber-500/6'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/35',
                        )}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2.5">
                          <div className="flex min-w-0 flex-1 items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={done}
                              onChange={() => onToggleMilestone(activePhase.id, ms.id)}
                              aria-label={`${done ? (isEn ? 'Uncheck' : 'Desmarcar') : (isEn ? 'Complete' : 'Concluir')} ${ms.title}`}
                              className="h-4 w-4 shrink-0 cursor-pointer rounded border-[var(--border-strong)] accent-emerald-600"
                            />

                            {isEditing ? (
                              <form
                                onSubmit={(e) => handleSaveMilestoneEdit(e, ms.id)}
                                className="flex min-w-0 flex-1 items-center gap-1.5"
                              >
                                <Input
                                  inputSize="sm"
                                  type="text"
                                  required
                                  value={editMilestoneTitle}
                                  onChange={(e) => setEditMilestoneTitle(e.target.value)}
                                  aria-label={isEn ? 'Edit milestone title' : 'Editar título do marco'}
                                  className="min-w-0 flex-1"
                                />
                                <Button
                                  type="submit"
                                  variant="success"
                                  size="icon-sm"
                                  aria-label={t(lang, 'common.save')}
                                  icon={<Check className="h-3.5 w-3.5" />}
                                />
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  onClick={() => setEditingMilestoneId(null)}
                                  aria-label={t(lang, 'common.cancel')}
                                  icon={<X className="h-3.5 w-3.5" />}
                                />
                              </form>
                            ) : (
                              <div className="min-w-0 flex-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedMilestoneId((prev) =>
                                      prev === ms.id ? null : ms.id,
                                    )
                                  }
                                  className={cn(
                                    'block truncate text-left text-xs font-semibold sm:text-sm',
                                    done
                                      ? 'text-[var(--text-muted)] line-through'
                                      : 'text-[var(--text-primary)]',
                                  )}
                                >
                                  <span className="mr-1.5 font-mono text-[11px] text-[var(--text-muted)]">
                                    #{idx + 1}
                                  </span>
                                  {ms.title}
                                </button>
                                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                                  {isNextPending && (
                                    <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                                      <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                                      {t(lang, 'roadmap.nextFocus')}
                                    </span>
                                  )}
                                  {subs.length > 0 && (
                                    <span className="font-mono">
                                      {subsDone}/{subs.length}{' '}
                                      {isEn ? 'sub-milestones done' : 'submarcos concluídos'}
                                    </span>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Botão explícito Concluir / Concluído + Submarcos + Reordenar + Editar + Excluir */}
                          <div className="flex flex-wrap shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onToggleMilestone(activePhase.id, ms.id)}
                              className={cn(
                                'inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors',
                                done
                                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-300'
                                  : 'border-amber-500/40 bg-amber-500/12 text-amber-800 hover:bg-amber-500/20 dark:text-amber-300',
                              )}
                            >
                              {done ? (
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              ) : (
                                <Circle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              )}
                              <span>
                                {done
                                  ? t(lang, 'roadmap.completed')
                                  : t(lang, 'roadmap.completeAction')}
                              </span>
                            </button>

                            <Button
                              variant="ghost"
                              size="xs"
                              onClick={() =>
                                setExpandedMilestoneId((prev) =>
                                  prev === ms.id ? null : ms.id,
                                )
                              }
                              icon={<ListTree className="h-3.5 w-3.5" aria-hidden="true" />}
                            >
                              <span className="hidden sm:inline">
                                {isEn ? 'Sub-steps' : 'Submarcos'}
                              </span>
                              {isExpanded ? (
                                <ChevronUp className="h-3 w-3" aria-hidden="true" />
                              ) : (
                                <ChevronDown className="h-3 w-3" aria-hidden="true" />
                              )}
                            </Button>

                            {onReorderMilestone && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  disabled={idx === 0}
                                  onClick={() =>
                                    onReorderMilestone(activePhase.id, ms.id, 'up')
                                  }
                                  aria-label={isEn ? 'Move up' : `Mover marco ${ms.title} para cima`}
                                  title={isEn ? 'Move up' : 'Subir na trilha'}
                                  icon={<ArrowUp className="h-3.5 w-3.5" />}
                                />
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  disabled={idx === milestones.length - 1}
                                  onClick={() =>
                                    onReorderMilestone(activePhase.id, ms.id, 'down')
                                  }
                                  aria-label={isEn ? 'Move down' : `Mover marco ${ms.title} para baixo`}
                                  title={isEn ? 'Move down' : 'Descer na trilha'}
                                  icon={<ArrowDown className="h-3.5 w-3.5" />}
                                />
                              </>
                            )}

                            {onEditMilestone && !isEditing && (
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => {
                                  setEditingMilestoneId(ms.id);
                                  setEditMilestoneTitle(ms.title);
                                }}
                                aria-label={isEn ? 'Edit milestone' : `Editar marco ${ms.title}`}
                                title={isEn ? 'Edit milestone' : 'Editar marco'}
                                icon={<Pencil className="h-3.5 w-3.5" />}
                              />
                            )}

                            {onDeleteMilestone && (
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => onDeleteMilestone(activePhase.id, ms.id)}
                                aria-label={isEn ? 'Delete milestone' : `Excluir marco ${ms.title}`}
                                title={isEn ? 'Delete milestone' : 'Excluir marco'}
                                className="text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600"
                                icon={<Trash2 className="h-3.5 w-3.5" />}
                              />
                            )}
                          </div>
                        </div>

                        {/* Área de Submarcos */}
                        {isExpanded && (
                          <div className="mt-3 space-y-2 border-t border-[var(--border-subtle)] pt-3 pl-6">
                            {subs.length === 0 ? (
                              <p className="text-[11px] text-[var(--text-muted)]">
                                {isEn
                                  ? 'No sub-milestones yet. Add smaller steps below — the parent milestone turns green when all are checked.'
                                  : 'Nenhum submarco ainda. Adicione passos menores abaixo — o marco principal fica verde quando todos forem concluídos.'}
                              </p>
                            ) : (
                              <div className="space-y-1.5">
                                {subs.map((sub) => (
                                  <div
                                    key={sub.id}
                                    className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
                                  >
                                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                                      <input
                                        type="checkbox"
                                        checked={sub.completed}
                                        onChange={() =>
                                          onToggleSubMilestone?.(
                                            activePhase.id,
                                            ms.id,
                                            sub.id,
                                          )
                                        }
                                        className="h-3.5 w-3.5 cursor-pointer rounded border-[var(--border-strong)] accent-emerald-600"
                                      />
                                      <span
                                        className={cn(
                                          'truncate',
                                          sub.completed
                                            ? 'text-[var(--text-muted)] line-through'
                                            : 'text-[var(--text-primary)]',
                                        )}
                                      >
                                        {sub.title}
                                      </span>
                                    </label>
                                    {onDeleteSubMilestone && (
                                      <Button
                                        variant="ghost"
                                        size="icon-sm"
                                        onClick={() =>
                                          onDeleteSubMilestone(
                                            activePhase.id,
                                            ms.id,
                                            sub.id,
                                          )
                                        }
                                        aria-label={isEn ? 'Remove sub-milestone' : `Remover submarco ${sub.title}`}
                                        className="h-6 w-6 text-[var(--text-muted)] hover:text-rose-600"
                                        icon={<X className="h-3 w-3" />}
                                      />
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}

                            {onAddSubMilestone && (
                              <form
                                onSubmit={(e) => handleAddSub(e, ms.id)}
                                className="flex items-center gap-2 pt-1"
                              >
                                <Input
                                  inputSize="sm"
                                  type="text"
                                  maxLength={100}
                                  value={newSubTitles[ms.id] ?? ''}
                                  onChange={(e) =>
                                    setNewSubTitles((prev) => ({
                                      ...prev,
                                      [ms.id]: e.target.value,
                                    }))
                                  }
                                  placeholder={
                                    isEn
                                      ? 'Add sub-milestone (e.g. Step 1, Review…)'
                                      : 'Adicionar submarco (ex.: Etapa 1, Revisão…)'
                                  }
                                  aria-label={isEn ? 'New sub-milestone' : `Novo submarco para ${ms.title}`}
                                  className="min-w-0 flex-1"
                                />
                                <Button
                                  type="submit"
                                  variant="secondary"
                                  size="xs"
                                  disabled={!(newSubTitles[ms.id] ?? '').trim()}
                                  icon={<Plus className="h-3 w-3" aria-hidden="true" />}
                                >
                                  {isEn ? 'Add' : 'Submarco'}
                                </Button>
                              </form>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Adicionar novo marco na etapa ativa */}
              {onAddMilestone && (
                <form
                  onSubmit={handleCreateMilestone}
                  className="flex flex-col gap-2 sm:flex-row sm:items-center"
                >
                  <Input
                    inputSize="sm"
                    type="text"
                    maxLength={120}
                    value={newMilestoneTitle}
                    onChange={(e) => setNewMilestoneTitle(e.target.value)}
                    placeholder={
                      isEn
                        ? `Add milestone to "${activePhase.title}"…`
                        : `Adicionar marco em "${activePhase.title}"…`
                    }
                    aria-label={isEn ? 'New milestone' : 'Novo marco do roadmap'}
                    className="w-full sm:min-w-[200px] sm:flex-1"
                  />
                  <Button
                    type="submit"
                    variant="secondary"
                    size="sm"
                    disabled={!newMilestoneTitle.trim()}
                    className="w-full justify-center sm:w-auto"
                    icon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                  >
                    {t(lang, 'roadmap.addMilestone')}
                  </Button>
                </form>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
