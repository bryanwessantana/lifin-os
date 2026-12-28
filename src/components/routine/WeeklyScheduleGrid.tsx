'use client';

import { CalendarClock, Palette } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useLifeOs } from '@/context/LifeOsContext';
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

interface WeeklyScheduleGridProps {
  blocks: ScheduleBlock[];
  categories: Record<RoutineCategoryId, RoutineCategoryConfig>;
  onSaveBlock: (block: ScheduleBlock) => void;
  onDeleteBlock: (blockId: string) => void;
  onUpdateCategory: (
    id: RoutineCategoryId,
    updates: { label: string; color: string },
  ) => void;
}

const SLOT_ROW_HEIGHT_PX = 32;

export function WeeklyScheduleGrid({
  blocks,
  categories,
  onSaveBlock,
  onDeleteBlock,
  onUpdateCategory,
}: WeeklyScheduleGridProps) {
  const { routineData, updateScheduleHours } = useLifeOs();
  const [isCatPanelOpen, setIsCatPanelOpen] = useState(false);

  // Editor inline de bloco ou criação em slot vazio
  const [editingBlock, setEditingBlock] = useState<ScheduleBlock | null>(null);
  const [isNewBlock, setIsNewBlock] = useState(false);

  const startSlot = routineData.scheduleStartTime ?? TIME_SLOTS_30MIN[0];
  const endSlot =
    routineData.scheduleEndTime ?? TIME_SLOTS_30MIN[TIME_SLOTS_30MIN.length - 1];
  const rawStartIdx = TIME_SLOTS_30MIN.indexOf(startSlot);
  const rawEndIdx = TIME_SLOTS_30MIN.indexOf(endSlot);
  const startIdx = rawStartIdx >= 0 ? rawStartIdx : 0;
  const endIdx = rawEndIdx >= startIdx ? rawEndIdx : TIME_SLOTS_30MIN.length - 1;
  const visibleSlots = TIME_SLOTS_30MIN.slice(startIdx, endIdx + 1);

  // Mapa rápido (day, slotIndex) -> { block, isStart }
  const fullIndexMap = new Map<TimeSlot, number>();
  TIME_SLOTS_30MIN.forEach((slot, idx) => fullIndexMap.set(slot, idx));

  const cellLookup = new Map<
    string,
    { block: ScheduleBlock; isStart: boolean; span: number }
  >();

  for (const blk of blocks) {
    const blkStart = fullIndexMap.get(blk.startTime);
    if (blkStart === undefined) continue;
    const blkEnd = blkStart + Math.max(1, blk.durationSlots) - 1;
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
      });
    }
  }

  const openNewBlock = (day: DayOfWeek, startTime: TimeSlot) => {
    setIsNewBlock(true);
    setEditingBlock({
      id: createLocalId('blk'),
      day,
      startTime,
      durationSlots: 2,
      title: '',
      category: 'TRABALHO',
      notes: '',
    });
  };

  const openExistingBlock = (block: ScheduleBlock) => {
    setIsNewBlock(false);
    setEditingBlock({ ...block });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBlock || !editingBlock.title.trim()) return;
    onSaveBlock({
      ...editingBlock,
      title: editingBlock.title.trim(),
      durationSlots: Math.max(1, Math.min(12, editingBlock.durationSlots)),
    });
    setEditingBlock(null);
  };

  return (
    <Card>
      <CardHeader
        icon={<CalendarClock />}
        title={`Grade Horária Semanal (${startSlot} – ${endSlot})`}
        description="Clique em qualquer bloco ou horário vazio para editar atividade, categoria ou observação."
        actions={
          <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
              <div className="flex items-center gap-1.5">
                <label
                  htmlFor="grid-start-slot"
                  className="shrink-0 text-xs font-medium text-[var(--text-muted)]"
                >
                  Início
                </label>
                <div className="min-w-0 flex-1 sm:w-24 sm:flex-none">
                  <Select
                    id="grid-start-slot"
                    selectSize="sm"
                    value={startSlot}
                    onChange={(e) => {
                      const nextStart = e.target.value as TimeSlot;
                      const nextStartIdx = TIME_SLOTS_30MIN.indexOf(nextStart);
                      const nextEnd = nextStartIdx > endIdx ? nextStart : endSlot;
                      updateScheduleHours(nextStart, nextEnd);
                    }}
                    className="font-mono"
                  >
                    {TIME_SLOTS_30MIN.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <label
                  htmlFor="grid-end-slot"
                  className="shrink-0 text-xs font-medium text-[var(--text-muted)]"
                >
                  Fim
                </label>
                <div className="min-w-0 flex-1 sm:w-24 sm:flex-none">
                  <Select
                    id="grid-end-slot"
                    selectSize="sm"
                    value={endSlot}
                    onChange={(e) => {
                      const nextEnd = e.target.value as TimeSlot;
                      const nextEndIdx = TIME_SLOTS_30MIN.indexOf(nextEnd);
                      const nextStart = nextEndIdx < startIdx ? nextEnd : startSlot;
                      updateScheduleHours(nextStart, nextEnd);
                    }}
                    className="font-mono"
                  >
                    {TIME_SLOTS_30MIN.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
            </div>

            <Button
              variant="secondary"
              size="sm"
              className="w-full sm:w-auto"
              onClick={() => setIsCatPanelOpen((prev) => !prev)}
              icon={<Palette className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              {isCatPanelOpen ? 'Ocultar categorias' : 'Categorias'}
            </Button>
          </div>
        }
      />

      <CardContent className="space-y-4">
        {/* Painel de Gerenciamento de Categorias & Legenda */}
        {isCatPanelOpen ? (
          <div className="grid grid-cols-1 gap-2.5 rounded-2xl bg-[var(--bg-elevated)] p-4 sm:grid-cols-2 lg:grid-cols-4">
            {Object.values(categories).map((cat) => (
              <div
                key={cat.id}
                className="flex items-center gap-2 rounded-xl bg-[var(--bg-surface)] p-2"
              >
                <input
                  type="color"
                  aria-label={`Cor de ${cat.label}`}
                  value={cat.color}
                  onChange={(e) =>
                    onUpdateCategory(cat.id, {
                      label: cat.label,
                      color: e.target.value,
                    })
                  }
                  className="h-7 w-7 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
                />
                <Input
                  inputSize="sm"
                  type="text"
                  value={cat.label}
                  onChange={(e) =>
                    onUpdateCategory(cat.id, {
                      label: e.target.value,
                      color: cat.color,
                    })
                  }
                  aria-label={`Nome da categoria ${cat.label}`}
                  className="min-w-0 flex-1"
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {Object.values(categories).map((cat) => (
              <Badge key={cat.id} tone="neutral">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: cat.color }}
                />
                {cat.label}
              </Badge>
            ))}
          </div>
        )}

        {/* Editor inline de Bloco */}
        {editingBlock && (
          <form
            onSubmit={handleSave}
            className="space-y-3.5 rounded-2xl bg-[var(--bg-elevated)] p-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                {isNewBlock
                  ? `Novo bloco — ${DAY_LABELS[editingBlock.day]} às ${editingBlock.startTime}`
                  : `Editar bloco — ${DAY_LABELS[editingBlock.day]} às ${editingBlock.startTime}`}
              </h3>
              <Button variant="ghost" size="xs" onClick={() => setEditingBlock(null)}>
                Fechar
              </Button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="blk-title"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Atividade / Bloco
                </label>
                <Input
                  id="blk-title"
                  inputSize="sm"
                  type="text"
                  required
                  value={editingBlock.title}
                  onChange={(e) =>
                    setEditingBlock({ ...editingBlock, title: e.target.value })
                  }
                  placeholder="Ex: Treino Push, BYU-Pathway, Trabalho…"
                />
              </div>

              <div>
                <label
                  htmlFor="blk-cat"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Categoria
                </label>
                <Select
                  id="blk-cat"
                  selectSize="sm"
                  value={editingBlock.category}
                  onChange={(e) =>
                    setEditingBlock({
                      ...editingBlock,
                      category: e.target.value as RoutineCategoryId,
                    })
                  }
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
                  htmlFor="blk-duration"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Duração (blocos de 30min)
                </label>
                <Input
                  id="blk-duration"
                  inputSize="sm"
                  type="number"
                  min={1}
                  max={12}
                  value={editingBlock.durationSlots}
                  onChange={(e) =>
                    setEditingBlock({
                      ...editingBlock,
                      durationSlots: Number(e.target.value) || 1,
                    })
                  }
                  className="font-mono"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Input
                inputSize="sm"
                type="text"
                value={editingBlock.notes ?? ''}
                onChange={(e) =>
                  setEditingBlock({ ...editingBlock, notes: e.target.value })
                }
                placeholder="Observação opcional…"
                aria-label="Observação do bloco"
                className="min-w-[220px] flex-1"
              />
              <div className="flex items-center gap-2">
                {!isNewBlock && (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      onDeleteBlock(editingBlock.id);
                      setEditingBlock(null);
                    }}
                  >
                    Excluir
                  </Button>
                )}
                <Button type="submit" variant="primary" size="sm">
                  Salvar bloco
                </Button>
              </div>
            </div>
          </form>
        )}

        {/* Tabela Grade 30min */}
        <div className="max-h-[540px] overflow-auto rounded-xl border border-[var(--border-subtle)]">
          <table className="w-full min-w-[860px] border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-[var(--bg-elevated)]">
              <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                <th className="w-16 border-r border-[var(--border-subtle)] px-2 py-2.5 text-center font-mono">
                  Hora
                </th>
                {DAYS_OF_WEEK.map((day) => (
                  <th
                    key={day}
                    className="border-r border-[var(--border-subtle)] px-2 py-2.5 text-center font-medium last:border-r-0"
                  >
                    {DAY_LABELS[day]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {visibleSlots.map((slot) => (
                <tr key={slot} className="h-8">
                  <td className="border-r border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-2 py-1 text-center font-mono text-[11px] text-[var(--text-muted)]">
                    {slot}
                  </td>
                  {DAYS_OF_WEEK.map((day) => {
                    const entry = cellLookup.get(`${day}:${slot}`);
                    if (entry && !entry.isStart) {
                      return null; // Coberto pelo rowSpan do bloco inicial
                    }

                    if (entry && entry.isStart) {
                      const cat = categories[entry.block.category];
                      const color = cat?.color ?? '#0891b2';
                      return (
                        <td
                          key={`${day}:${slot}`}
                          rowSpan={entry.span}
                          style={{ height: `${entry.span * SLOT_ROW_HEIGHT_PX}px` }}
                          className="border-r border-[var(--border-subtle)] p-1 align-top last:border-r-0"
                        >
                          <button
                            type="button"
                            onClick={() => openExistingBlock(entry.block)}
                            className="flex h-full w-full cursor-pointer flex-col justify-start rounded-lg border p-1.5 text-left transition-all hover:brightness-105"
                            style={{
                              backgroundColor: `${color}16`,
                              borderColor: `${color}48`,
                            }}
                          >
                            <span className="line-clamp-2 font-medium leading-tight text-[var(--text-primary)]">
                              {entry.block.title}
                            </span>
                            <span
                              className="mt-1 inline-block text-[10px] font-medium"
                              style={{ color }}
                            >
                              {cat?.label ?? entry.block.category} ({entry.span * 30}m)
                            </span>
                          </button>
                        </td>
                      );
                    }

                    return (
                      <td
                        key={`${day}:${slot}`}
                        className="border-r border-[var(--border-subtle)]/50 p-0.5 last:border-r-0"
                      >
                        <button
                          type="button"
                          onClick={() => openNewBlock(day, slot)}
                          aria-label={`Adicionar bloco em ${DAY_LABELS[day]} às ${slot}`}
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
    </Card>
  );
}
