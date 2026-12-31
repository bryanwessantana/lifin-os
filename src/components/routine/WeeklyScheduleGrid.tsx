'use client';

import {
  CalendarClock,
  Clock,
  GripHorizontal,
  Pencil,
  Plus,
  SlidersHorizontal,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { TimePicker } from '@/components/ui/TimePicker';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { createLocalId } from '@/lib/ids';
import {
  DAYS_OF_WEEK,
  DAY_LABELS,
  TIME_SLOTS_30MIN,
  type DayOfWeek,
  type RoutineCategoryConfig,
  type RoutineCategoryId,
  type ScheduleBlock,
  type TimeSlot,
} from '@/types/routine';
import { RoutineCategoriesManager } from './RoutineCategoriesManager';

interface WeeklyScheduleGridProps {
  blocks: ScheduleBlock[];
  categories: Record<string, RoutineCategoryConfig>;
  onSaveBlock: (block: ScheduleBlock) => void;
  onDeleteBlock: (blockId: string) => void;
  onUpdateCategory: (
    id: RoutineCategoryId,
    updates: { label: string; color: string },
  ) => void;
}

const SLOT_ROW_HEIGHT_PX = 34;

const DAY_LABELS_EN: Record<DayOfWeek, string> = {
  SEG: 'Monday',
  TER: 'Tuesday',
  QUA: 'Wednesday',
  QUI: 'Thursday',
  SEX: 'Friday',
  SAB: 'Saturday',
  DOM: 'Sunday',
};

function computeEndTimeLabel(startTime: TimeSlot, durationSlots: number): string {
  const [hStr, mStr] = startTime.split(':');
  const totalMinutes = Number(hStr) * 60 + Number(mStr) + Math.max(1, durationSlots) * 30;
  const endH = Math.floor(totalMinutes / 60) % 24;
  const endM = totalMinutes % 60;
  return `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
}

function formatDurationHuman(durationSlots: number): string {
  const mins = Math.max(1, durationSlots) * 30;
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem === 0 ? `${h}h` : `${h}h${String(rem).padStart(2, '0')}`;
}

export function WeeklyScheduleGrid({
  blocks,
  categories,
  onSaveBlock,
  onDeleteBlock,
  onUpdateCategory,
}: WeeklyScheduleGridProps) {
  const {
    routineData,
    accountProfile,
    updateScheduleHours,
    addRoutineCategory,
    deleteRoutineCategory,
  } = useLifeOs();
  const lang = accountProfile.language;
  const isEn = lang === 'en';
  const dayLabels = isEn ? DAY_LABELS_EN : DAY_LABELS;

  const [isConfigOpen, setIsConfigOpen] = useState(false);

  // Formulário inline de NOVO bloco (com preview fantasma ao vivo na grade!)
  const [draftNewBlock, setDraftNewBlock] = useState<ScheduleBlock | null>(null);

  // Modal limpo para detalhes/edição de bloco existente
  const [activeBlockId, setActiveBlockId] = useState<string | null>(null);
  const [modalEditBlock, setModalEditBlock] = useState<ScheduleBlock | null>(null);

  // Drag & Drop state
  const [draggingBlockId, setDraggingBlockId] = useState<string | null>(null);
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);

  // Resize pela borda inferior
  const [resizingState, setResizingState] = useState<{
    blockId: string;
    previewSlots: number;
  } | null>(null);
  const suppressClickAfterResizeRef = useRef(false);

  const startSlot = routineData.scheduleStartTime ?? TIME_SLOTS_30MIN[0];
  const endSlot =
    routineData.scheduleEndTime ?? TIME_SLOTS_30MIN[TIME_SLOTS_30MIN.length - 1];
  const rawStartIdx = TIME_SLOTS_30MIN.indexOf(startSlot);
  const rawEndIdx = TIME_SLOTS_30MIN.indexOf(endSlot);
  const startIdx = rawStartIdx >= 0 ? rawStartIdx : 0;
  const endIdx = rawEndIdx >= startIdx ? rawEndIdx : TIME_SLOTS_30MIN.length - 1;
  const visibleSlots = TIME_SLOTS_30MIN.slice(startIdx, endIdx + 1);

  const categoryList = Object.values(categories);
  const defaultCategoryId = (categoryList[0]?.id ?? 'TRABALHO') as RoutineCategoryId;

  const activeBlock = activeBlockId
    ? blocks.find((b) => b.id === activeBlockId) ?? null
    : null;

  useEffect(() => {
    if (!activeBlockId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveBlockId(null);
        setModalEditBlock(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeBlockId]);

  // Mapa rápido (day, slotIndex) -> { block, isStart, span, effectiveDuration, isPreview }
  const fullIndexMap = new Map<TimeSlot, number>();
  TIME_SLOTS_30MIN.forEach((slot, idx) => fullIndexMap.set(slot, idx));

  const cellLookup = new Map<
    string,
    {
      block: ScheduleBlock;
      isStart: boolean;
      span: number;
      effectiveDuration: number;
      isPreview?: boolean;
    }
  >();

  for (const blk of blocks) {
    const blkStart = fullIndexMap.get(blk.startTime);
    if (blkStart === undefined) continue;
    const effectiveDuration =
      resizingState?.blockId === blk.id
        ? resizingState.previewSlots
        : Math.max(1, blk.durationSlots);
    const blkEnd = blkStart + effectiveDuration - 1;
    if (blkEnd < startIdx || blkStart > endIdx) continue;

    const clippedStart = Math.max(blkStart, startIdx);
    const clippedEnd = Math.min(blkEnd, endIdx);
    const span = clippedEnd - clippedStart + 1;

    for (let idx = clippedStart; idx <= clippedEnd; idx++) {
      const slot = TIME_SLOTS_30MIN[idx];
      cellLookup.set(`${blk.day}:${slot}`, {
        block: blk,
        isStart: idx === clippedStart,
        span,
        effectiveDuration,
        isPreview: false,
      });
    }
  }

  // Insere bloco-fantasma (preview em tempo real) quando o usuário está criando um novo bloco
  if (draftNewBlock) {
    const draftStart = fullIndexMap.get(draftNewBlock.startTime);
    if (draftStart !== undefined) {
      const dur = Math.max(1, Math.min(12, draftNewBlock.durationSlots || 1));
      const draftEnd = draftStart + dur - 1;
      if (draftEnd >= startIdx && draftStart <= endIdx) {
        const clippedStart = Math.max(draftStart, startIdx);
        const clippedEnd = Math.min(draftEnd, endIdx);
        // Só desenha o preview onde não colide com um bloco já salvo
        let collides = false;
        for (let idx = clippedStart; idx <= clippedEnd; idx++) {
          if (cellLookup.has(`${draftNewBlock.day}:${TIME_SLOTS_30MIN[idx]}`)) {
            collides = true;
            break;
          }
        }
        if (!collides) {
          const span = clippedEnd - clippedStart + 1;
          for (let idx = clippedStart; idx <= clippedEnd; idx++) {
            const slot = TIME_SLOTS_30MIN[idx];
            cellLookup.set(`${draftNewBlock.day}:${slot}`, {
              block: draftNewBlock,
              isStart: idx === clippedStart,
              span,
              effectiveDuration: dur,
              isPreview: true,
            });
          }
        }
      }
    }
  }

  const openNewBlock = (day: DayOfWeek, startTime: TimeSlot) => {
    setActiveBlockId(null);
    setModalEditBlock(null);
    setDraftNewBlock({
      id: createLocalId('blk'),
      day,
      startTime,
      durationSlots: 2,
      title: '',
      category: defaultCategoryId,
      notes: '',
    });
  };

  const openBlockDetailModal = (block: ScheduleBlock) => {
    if (suppressClickAfterResizeRef.current) {
      suppressClickAfterResizeRef.current = false;
      return;
    }
    setActiveBlockId(block.id);
    setModalEditBlock(null);
  };

  const handleSaveNewBlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftNewBlock || !draftNewBlock.title.trim()) return;
    onSaveBlock({
      ...draftNewBlock,
      title: draftNewBlock.title.trim(),
      durationSlots: Math.max(1, Math.min(12, draftNewBlock.durationSlots)),
      notes: draftNewBlock.notes?.trim() ?? '',
    });
    setDraftNewBlock(null);
  };

  const handleSaveModalEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalEditBlock || !modalEditBlock.title.trim()) return;
    onSaveBlock({
      ...modalEditBlock,
      title: modalEditBlock.title.trim(),
      durationSlots: Math.max(1, Math.min(12, modalEditBlock.durationSlots)),
      notes: modalEditBlock.notes?.trim() ?? '',
    });
    setModalEditBlock(null);
  };

  const handleBlockDrop = (targetDay: DayOfWeek, targetSlot: TimeSlot) => {
    const dragged = blocks.find((b) => b.id === draggingBlockId);
    setDraggingBlockId(null);
    setDropTargetKey(null);
    if (!dragged) return;
    if (dragged.day === targetDay && dragged.startTime === targetSlot) return;

    const updated: ScheduleBlock = {
      ...dragged,
      day: targetDay,
      startTime: targetSlot,
    };
    onSaveBlock(updated);
    if (modalEditBlock?.id === dragged.id) {
      setModalEditBlock(updated);
    }
  };

  const startResizeBlock = (
    event: React.PointerEvent<HTMLDivElement>,
    block: ScheduleBlock,
  ) => {
    event.preventDefault();
    event.stopPropagation();

    const startY = event.clientY;
    const initialSlots = Math.max(1, block.durationSlots);
    const blkStartIdx = fullIndexMap.get(block.startTime) ?? 0;
    const maxSlotsByEndOfDay = Math.min(12, TIME_SLOTS_30MIN.length - blkStartIdx);

    let latestSlots = initialSlots;
    setResizingState({ blockId: block.id, previewSlots: initialSlots });

    const onPointerMove = (moveEvt: PointerEvent) => {
      const deltaY = moveEvt.clientY - startY;
      const deltaSlots = Math.round(deltaY / SLOT_ROW_HEIGHT_PX);
      const nextSlots = Math.max(1, Math.min(maxSlotsByEndOfDay, initialSlots + deltaSlots));
      if (nextSlots !== latestSlots) {
        latestSlots = nextSlots;
        setResizingState({ blockId: block.id, previewSlots: nextSlots });
        // Sincroniza imediatamente com o formulário aberto (se for o mesmo bloco)
        setModalEditBlock((prev) =>
          prev && prev.id === block.id ? { ...prev, durationSlots: nextSlots } : prev,
        );
      }
    };

    const onPointerUp = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      setResizingState(null);
      if (latestSlots !== initialSlots) {
        suppressClickAfterResizeRef.current = true;
        const updated: ScheduleBlock = { ...block, durationSlots: latestSlots };
        onSaveBlock(updated);
        setModalEditBlock((prev) =>
          prev && prev.id === block.id ? { ...prev, durationSlots: latestSlots } : prev,
        );
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  const detailModalNode =
    activeBlock && typeof document !== 'undefined'
      ? createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-slate-950/55 backdrop-blur-sm animate-fade-in"
              onClick={() => {
                setActiveBlockId(null);
                setModalEditBlock(null);
              }}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label={activeBlock.title}
              className="relative z-10 flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl animate-fade-in"
            >
              {(() => {
                const cat = categories[activeBlock.category];
                const color = cat?.color ?? '#0891b2';
                const endLabel = computeEndTimeLabel(
                  activeBlock.startTime,
                  activeBlock.durationSlots,
                );

                if (modalEditBlock) {
                  const editEndLabel = computeEndTimeLabel(
                    modalEditBlock.startTime,
                    modalEditBlock.durationSlots,
                  );
                  return (
                    <form onSubmit={handleSaveModalEdit} className="flex min-h-0 flex-1 flex-col">
                      <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
                        <h3 className="text-base font-semibold text-[var(--text-primary)]">
                          {isEn ? 'Edit schedule block' : 'Editar bloco da grade'}
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveBlockId(null);
                            setModalEditBlock(null);
                          }}
                          aria-label={t(lang, 'common.close')}
                          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
                        <div>
                          <label
                            htmlFor="modal-blk-title"
                            className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                          >
                            {isEn ? 'Activity / Block' : 'Atividade / Bloco'}
                          </label>
                          <Input
                            id="modal-blk-title"
                            inputSize="sm"
                            type="text"
                            required
                            value={modalEditBlock.title}
                            onChange={(e) =>
                              setModalEditBlock({ ...modalEditBlock, title: e.target.value })
                            }
                          />
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="modal-blk-day"
                              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                            >
                              {isEn ? 'Day' : 'Dia'}
                            </label>
                            <Select
                              id="modal-blk-day"
                              selectSize="sm"
                              value={modalEditBlock.day}
                              onChange={(e) =>
                                setModalEditBlock({
                                  ...modalEditBlock,
                                  day: e.target.value as DayOfWeek,
                                })
                              }
                            >
                              {DAYS_OF_WEEK.map((d) => (
                                <option key={d} value={d}>
                                  {dayLabels[d]}
                                </option>
                              ))}
                            </Select>
                          </div>

                          <div>
                            <label
                              htmlFor="modal-blk-time"
                              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                            >
                              {isEn ? 'Start time' : 'Horário de início'}
                            </label>
                            <TimePicker
                              id="modal-blk-time"
                              size="sm"
                              value={modalEditBlock.startTime}
                              onChange={(slot) =>
                                setModalEditBlock({ ...modalEditBlock, startTime: slot })
                              }
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="modal-blk-cat"
                              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                            >
                              {isEn ? 'Category' : 'Categoria'}
                            </label>
                            <Select
                              id="modal-blk-cat"
                              selectSize="sm"
                              value={
                                modalEditBlock.category in categories
                                  ? modalEditBlock.category
                                  : defaultCategoryId
                              }
                              onChange={(e) =>
                                setModalEditBlock({
                                  ...modalEditBlock,
                                  category: e.target.value as RoutineCategoryId,
                                })
                              }
                            >
                              {categoryList.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.label}
                                </option>
                              ))}
                            </Select>
                          </div>

                          <div>
                            <label
                              htmlFor="modal-blk-dur"
                              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                            >
                              {isEn ? 'Duration' : 'Duração'} ({formatDurationHuman(modalEditBlock.durationSlots)} ·{' '}
                              {isEn ? 'until' : 'até'} {editEndLabel})
                            </label>
                            <Input
                              id="modal-blk-dur"
                              inputSize="sm"
                              type="number"
                              min={1}
                              max={12}
                              value={modalEditBlock.durationSlots}
                              onChange={(e) =>
                                setModalEditBlock({
                                  ...modalEditBlock,
                                  durationSlots: Math.max(
                                    1,
                                    Math.min(12, Number(e.target.value) || 1),
                                  ),
                                })
                              }
                              className="font-mono"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="modal-blk-notes"
                            className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]"
                          >
                            <StickyNote className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                            {isEn ? 'Notes / Observations' : 'Notas / Observações'}
                          </label>
                          <textarea
                            id="modal-blk-notes"
                            rows={3}
                            value={modalEditBlock.notes ?? ''}
                            onChange={(e) =>
                              setModalEditBlock({ ...modalEditBlock, notes: e.target.value })
                            }
                            placeholder={
                              isEn
                                ? 'Details, checklist, meeting link, or reminders…'
                                : 'Detalhes, checklist rápido, link da reunião ou lembretes…'
                            }
                            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--brand-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]/20"
                          />
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center justify-between border-t border-[var(--border-subtle)] px-5 py-3.5">
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => {
                            onDeleteBlock(activeBlock.id);
                            setActiveBlockId(null);
                            setModalEditBlock(null);
                          }}
                          icon={<Trash2 className="h-3.5 w-3.5" />}
                        >
                          {isEn ? 'Delete' : 'Excluir'}
                        </Button>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setModalEditBlock(null)}
                          >
                            {t(lang, 'common.cancel')}
                          </Button>
                          <Button type="submit" variant="primary" size="sm">
                            {t(lang, 'common.save')}
                          </Button>
                        </div>
                      </div>
                    </form>
                  );
                }

                return (
                  <>
                    <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
                      <div className="min-w-0 space-y-1.5">
                        <Badge tone="neutral">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: color }}
                          />
                          {cat?.label ?? activeBlock.category}
                        </Badge>
                        <h3 className="text-base font-semibold leading-snug text-[var(--text-primary)]">
                          {activeBlock.title}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveBlockId(null)}
                        aria-label={t(lang, 'common.close')}
                        className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
                      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3.5 py-2.5">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                          <CalendarClock className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                          {dayLabels[activeBlock.day]}
                        </span>
                        <span className="text-[var(--border-strong)]">•</span>
                        <span className="inline-flex items-center gap-1.5 font-mono text-[var(--text-primary)]">
                          <Clock className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                          {activeBlock.startTime} – {endLabel} ({formatDurationHuman(activeBlock.durationSlots)})
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          <StickyNote className="h-3.5 w-3.5" aria-hidden="true" />
                          {isEn ? 'Notes / Observations' : 'Notas / Observações'}
                        </span>
                        {activeBlock.notes?.trim() ? (
                          <p className="whitespace-pre-wrap rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-3 text-xs leading-relaxed text-[var(--text-primary)]">
                            {activeBlock.notes}
                          </p>
                        ) : (
                          <p className="rounded-xl border border-dashed border-[var(--border-subtle)] p-3 text-xs text-[var(--text-muted)]">
                            {isEn
                              ? 'No notes added yet. Click Edit to add observations or links.'
                              : 'Nenhuma nota registrada ainda. Clique em Editar para adicionar observações.'}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center justify-between border-t border-[var(--border-subtle)] px-5 py-3.5">
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => {
                          onDeleteBlock(activeBlock.id);
                          setActiveBlockId(null);
                        }}
                        icon={<Trash2 className="h-3.5 w-3.5" />}
                      >
                        {isEn ? 'Delete' : 'Excluir'}
                      </Button>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setActiveBlockId(null)}
                        >
                          {t(lang, 'common.close')}
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => setModalEditBlock({ ...activeBlock })}
                          icon={<Pencil className="h-3.5 w-3.5" />}
                        >
                          {isEn ? 'Edit' : 'Editar'}
                        </Button>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <Card>
      <CardHeader
        icon={<CalendarClock />}
        title={t(lang, 'schedule.title')}
        description={t(lang, 'schedule.description')}
        actions={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <Button
              variant={draftNewBlock ? 'outline' : 'primary'}
              size="sm"
              className="w-full sm:w-auto"
              onClick={() => {
                if (draftNewBlock) {
                  setDraftNewBlock(null);
                } else {
                  openNewBlock('SEG', visibleSlots[0] ?? '08:00');
                }
              }}
              icon={
                draftNewBlock ? (
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                )
              }
            >
              {draftNewBlock ? t(lang, 'common.close') : t(lang, 'schedule.newBlock')}
            </Button>
            <Button
              variant={isConfigOpen ? 'secondary' : 'outline'}
              size="sm"
              className="w-full sm:w-auto"
              onClick={() => setIsConfigOpen((prev) => !prev)}
              icon={
                isConfigOpen ? (
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                )
              }
            >
              {isConfigOpen
                ? isEn
                  ? 'Close settings'
                  : 'Fechar configurações'
                : t(lang, 'schedule.configure')}
            </Button>
          </div>
        }
      />

      <CardContent className="space-y-4">
        {/* Painel recolhível de configurações da grade */}
        {isConfigOpen && (
          <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  {isEn ? 'Visible time window' : 'Janela de horários visível'}
                </h3>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  {isEn
                    ? 'Choose the first and last slot shown on the weekly grid.'
                    : 'Escolha o primeiro e o último horário exibidos na tabela semanal.'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center">
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="grid-start-slot"
                    className="shrink-0 text-xs font-medium text-[var(--text-muted)]"
                  >
                    {isEn ? 'Start' : 'Início'}
                  </label>
                  <div className="min-w-0 flex-1 sm:w-28 sm:flex-none">
                    <TimePicker
                      id="grid-start-slot"
                      size="sm"
                      value={startSlot}
                      ariaLabel={isEn ? 'Grid start time' : 'Horário inicial da grade'}
                      onChange={(nextStart) => {
                        const nextStartIdx = TIME_SLOTS_30MIN.indexOf(nextStart);
                        const nextEnd = nextStartIdx > endIdx ? nextStart : endSlot;
                        updateScheduleHours(nextStart, nextEnd);
                      }}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="grid-end-slot"
                    className="shrink-0 text-xs font-medium text-[var(--text-muted)]"
                  >
                    {isEn ? 'End' : 'Fim'}
                  </label>
                  <div className="min-w-0 flex-1 sm:w-28 sm:flex-none">
                    <TimePicker
                      id="grid-end-slot"
                      size="sm"
                      align="right"
                      value={endSlot}
                      ariaLabel={isEn ? 'Grid end time' : 'Horário final da grade'}
                      onChange={(nextEnd) => {
                        const nextEndIdx = TIME_SLOTS_30MIN.indexOf(nextEnd);
                        const nextStart = nextEndIdx < startIdx ? nextEnd : startSlot;
                        updateScheduleHours(nextStart, nextEnd);
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <RoutineCategoriesManager
              scope="weekly"
              categories={categories}
              onUpdateCategory={onUpdateCategory}
              onAddCategory={addRoutineCategory}
              onDeleteCategory={deleteRoutineCategory}
            />
          </div>
        )}

        {/* Estado vazio discreto */}
        {blocks.length === 0 && !draftNewBlock && (
          <EmptyState
            compact
            icon={<CalendarClock />}
            title={
              isEn ? 'No blocks scheduled yet' : 'Nenhum bloco agendado na grade ainda'
            }
            description={
              isEn
                ? 'Click any empty time slot (+) below or add your first block now.'
                : 'Clique em qualquer horário vazio (+) na tabela abaixo ou adicione seu primeiro bloco agora.'
            }
            action={
              <Button
                variant="primary"
                size="sm"
                onClick={() => openNewBlock('SEG', visibleSlots[0] ?? '08:00')}
                icon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                {isEn ? 'Add first block' : 'Adicionar primeiro bloco'}
              </Button>
            }
          />
        )}

        {/* Formulário inline de NOVO Bloco (gera preview fantasma ao vivo na grade abaixo) */}
        {draftNewBlock && (
          <form
            onSubmit={handleSaveNewBlock}
            className="space-y-3.5 rounded-2xl border border-cyan-500/35 bg-[var(--bg-elevated)] p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {isEn ? 'New block' : 'Novo bloco'} — {dayLabels[draftNewBlock.day]}{' '}
                  {draftNewBlock.startTime}–
                  {computeEndTimeLabel(draftNewBlock.startTime, draftNewBlock.durationSlots)}
                </h3>
                <Badge tone="cyan" className="text-[10px]">
                  {isEn ? 'Live preview on grid' : 'Prévia ao vivo na grade'}
                </Badge>
              </div>
              <Button variant="ghost" size="xs" onClick={() => setDraftNewBlock(null)}>
                {t(lang, 'common.close')}
              </Button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <div className="sm:col-span-2">
                <label
                  htmlFor="blk-title"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  {isEn ? 'Activity / Block' : 'Atividade / Bloco'}
                </label>
                <Input
                  id="blk-title"
                  inputSize="sm"
                  type="text"
                  required
                  value={draftNewBlock.title}
                  onChange={(e) =>
                    setDraftNewBlock({ ...draftNewBlock, title: e.target.value })
                  }
                  placeholder={
                    isEn
                      ? 'e.g. Workout, Course, Deep work, Personal project…'
                      : 'Ex.: Treino, Faculdade / Curso, Trabalho, Projeto pessoal…'
                  }
                />
              </div>

              <div>
                <label
                  htmlFor="blk-day"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  {isEn ? 'Day' : 'Dia'}
                </label>
                <Select
                  id="blk-day"
                  selectSize="sm"
                  value={draftNewBlock.day}
                  onChange={(e) =>
                    setDraftNewBlock({ ...draftNewBlock, day: e.target.value as DayOfWeek })
                  }
                >
                  {DAYS_OF_WEEK.map((d) => (
                    <option key={d} value={d}>
                      {dayLabels[d]}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label
                  htmlFor="blk-time"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  {isEn ? 'Start' : 'Horário'}
                </label>
                <TimePicker
                  id="blk-time"
                  size="sm"
                  value={draftNewBlock.startTime}
                  ariaLabel={isEn ? 'Block start time' : 'Horário de início do bloco'}
                  onChange={(slot) => setDraftNewBlock({ ...draftNewBlock, startTime: slot })}
                />
              </div>

              <div>
                <label
                  htmlFor="blk-cat"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  {isEn ? 'Category' : 'Categoria'}
                </label>
                <Select
                  id="blk-cat"
                  selectSize="sm"
                  value={
                    draftNewBlock.category in categories
                      ? draftNewBlock.category
                      : defaultCategoryId
                  }
                  onChange={(e) =>
                    setDraftNewBlock({
                      ...draftNewBlock,
                      category: e.target.value as RoutineCategoryId,
                    })
                  }
                >
                  {categoryList.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label
                  htmlFor="blk-duration"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  {isEn ? 'Duration' : 'Duração'} ({formatDurationHuman(draftNewBlock.durationSlots)})
                </label>
                <Input
                  id="blk-duration"
                  inputSize="sm"
                  type="number"
                  min={1}
                  max={12}
                  value={draftNewBlock.durationSlots}
                  onChange={(e) =>
                    setDraftNewBlock({
                      ...draftNewBlock,
                      durationSlots: Math.max(1, Math.min(12, Number(e.target.value) || 1)),
                    })
                  }
                  className="font-mono"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="blk-notes"
                className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]"
              >
                <StickyNote className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                {isEn ? 'Notes / Observations' : 'Notas / Observações'}
              </label>
              <textarea
                id="blk-notes"
                rows={2}
                value={draftNewBlock.notes ?? ''}
                onChange={(e) =>
                  setDraftNewBlock({ ...draftNewBlock, notes: e.target.value })
                }
                placeholder={
                  isEn
                    ? 'Details, quick checklist, meeting link, or reminders…'
                    : 'Detalhes, checklist rápido, link da reunião ou lembretes deste bloco…'
                }
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--brand-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]/20"
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setDraftNewBlock(null)}>
                {t(lang, 'common.cancel')}
              </Button>
              <Button type="submit" variant="primary" size="sm">
                {isEn ? 'Save block' : 'Salvar bloco'}
              </Button>
            </div>
          </form>
        )}

        {/* Tabela Grade 30min com table-fixed (largura uniforme de colunas), Preview, Drag & Resize */}
        <div className="max-h-[560px] overflow-auto rounded-xl border border-[var(--border-subtle)]">
          <table className="w-full min-w-[860px] table-fixed border-collapse text-xs">
            <colgroup>
              <col className="w-16" />
              {DAYS_OF_WEEK.map((day) => (
                <col key={`col-${day}`} />
              ))}
            </colgroup>
            <thead className="sticky top-0 z-10 bg-[var(--bg-elevated)]">
              <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                <th className="w-16 border-r border-[var(--border-subtle)] px-2 py-2.5 text-center font-mono">
                  {isEn ? 'Time' : 'Hora'}
                </th>
                {DAYS_OF_WEEK.map((day) => (
                  <th
                    key={day}
                    className="truncate border-r border-[var(--border-subtle)] px-2 py-2.5 text-center font-medium last:border-r-0"
                  >
                    {dayLabels[day]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {visibleSlots.map((slot) => (
                <tr key={slot} style={{ height: `${SLOT_ROW_HEIGHT_PX}px` }}>
                  <td className="border-r border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-2 py-1 text-center font-mono text-[11px] text-[var(--text-muted)]">
                    {slot}
                  </td>
                  {DAYS_OF_WEEK.map((day) => {
                    const cellKey = `${day}:${slot}`;
                    const entry = cellLookup.get(cellKey);
                    if (entry && !entry.isStart) {
                      return null;
                    }

                    if (entry && entry.isStart) {
                      const cat = categories[entry.block.category];
                      const color = cat?.color ?? '#0891b2';

                      // Bloco-fantasma (preview ao vivo durante a criação)
                      if (entry.isPreview) {
                        return (
                          <td
                            key={cellKey}
                            rowSpan={entry.span}
                            style={{ height: `${entry.span * SLOT_ROW_HEIGHT_PX}px` }}
                            className="overflow-hidden border-r border-[var(--border-subtle)] p-1 align-top last:border-r-0"
                          >
                            <div
                              className="flex h-full w-full flex-col justify-start overflow-hidden rounded-lg border-2 border-dashed p-1.5 text-left animate-pulse"
                              style={{
                                backgroundColor: `${color}18`,
                                borderColor: color,
                              }}
                            >
                              <span className="truncate font-semibold leading-tight text-[var(--text-primary)]">
                                {entry.block.title.trim() ||
                                  (isEn ? 'New block (preview)' : 'Novo bloco (prévia)')}
                              </span>
                              <span
                                className="mt-0.5 truncate text-[10px] font-medium"
                                style={{ color }}
                              >
                                {cat?.label ?? entry.block.category} ({formatDurationHuman(entry.effectiveDuration)})
                              </span>
                            </div>
                          </td>
                        );
                      }

                      const isDraggingThis = draggingBlockId === entry.block.id;
                      const isResizingThis = resizingState?.blockId === entry.block.id;
                      const hasNotes = Boolean(entry.block.notes?.trim());

                      return (
                        <td
                          key={cellKey}
                          rowSpan={entry.span}
                          style={{ height: `${entry.span * SLOT_ROW_HEIGHT_PX}px` }}
                          className="overflow-hidden border-r border-[var(--border-subtle)] p-1 align-top last:border-r-0"
                          onDragOver={(e) => {
                            if (draggingBlockId && draggingBlockId !== entry.block.id) {
                              e.preventDefault();
                              setDropTargetKey(cellKey);
                            }
                          }}
                          onDragLeave={() => {
                            if (dropTargetKey === cellKey) setDropTargetKey(null);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            handleBlockDrop(day, slot);
                          }}
                        >
                          <div
                            draggable
                            onDragStart={(e) => {
                              setDraggingBlockId(entry.block.id);
                              e.dataTransfer.effectAllowed = 'move';
                              e.dataTransfer.setData('text/plain', entry.block.id);
                            }}
                            onDragEnd={() => {
                              setDraggingBlockId(null);
                              setDropTargetKey(null);
                            }}
                            onClick={() => openBlockDetailModal(entry.block)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                openBlockDetailModal(entry.block);
                              }
                            }}
                            title={entry.block.title}
                            className={cn(
                              'group relative flex h-full w-full cursor-grab flex-col justify-between overflow-hidden rounded-lg border p-1.5 text-left transition-all select-none hover:brightness-105 active:cursor-grabbing',
                              isDraggingThis && 'opacity-45',
                              isResizingThis && 'ring-2 ring-cyan-500/70',
                              dropTargetKey === cellKey && 'ring-2 ring-cyan-500',
                            )}
                            style={{
                              backgroundColor: `${color}16`,
                              borderColor: `${color}48`,
                            }}
                          >
                            <div className="min-w-0 overflow-hidden">
                              <div className="flex items-start justify-between gap-1">
                                <span className="min-w-0 flex-1 truncate font-medium leading-tight text-[var(--text-primary)]">
                                  {entry.block.title}
                                </span>
                                {hasNotes && (
                                  <StickyNote
                                    className="mt-0.5 h-3 w-3 shrink-0 opacity-75"
                                    style={{ color }}
                                    aria-label={isEn ? 'Has notes' : 'Possui notas'}
                                  />
                                )}
                              </div>
                              <span
                                className="mt-0.5 block truncate text-[10px] font-medium"
                                style={{ color }}
                              >
                                {cat?.label ?? entry.block.category} ({formatDurationHuman(entry.effectiveDuration)})
                              </span>
                            </div>

                            {/* Alça inferior para redimensionar em incrementos de 30min */}
                            <div
                              onPointerDown={(e) => startResizeBlock(e, entry.block)}
                              onClick={(e) => e.stopPropagation()}
                              title={
                                isEn
                                  ? 'Drag to resize duration (30m steps)'
                                  : 'Arraste para aumentar ou diminuir duração (blocos de 30 min)'
                              }
                              className="mt-0.5 flex h-2.5 w-full cursor-ns-resize items-center justify-center rounded-b opacity-40 transition-opacity hover:bg-black/10 hover:opacity-100 group-hover:opacity-90 dark:hover:bg-white/15"
                            >
                              <GripHorizontal className="h-3 w-3 text-[var(--text-muted)]" aria-hidden="true" />
                            </div>
                          </div>
                        </td>
                      );
                    }

                    const isDropHere = dropTargetKey === cellKey;
                    return (
                      <td
                        key={cellKey}
                        onDragOver={(e) => {
                          if (!draggingBlockId) return;
                          e.preventDefault();
                          setDropTargetKey(cellKey);
                        }}
                        onDragLeave={() => {
                          if (dropTargetKey === cellKey) setDropTargetKey(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          handleBlockDrop(day, slot);
                        }}
                        className={cn(
                          'overflow-hidden border-r border-[var(--border-subtle)]/50 p-0.5 transition-colors last:border-r-0',
                          isDropHere && 'bg-cyan-500/15 ring-1 ring-inset ring-cyan-500/50',
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => openNewBlock(day, slot)}
                          aria-label={`${isEn ? 'Add block on' : 'Adicionar bloco em'} ${dayLabels[day]} ${slot}`}
                          className="h-7 w-full cursor-pointer rounded text-[10px] text-transparent transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-muted)]"
                        >
                          +
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>

      {detailModalNode}
    </Card>
  );
}
