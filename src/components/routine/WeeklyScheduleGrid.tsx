'use client';

import { CalendarClock, Palette } from 'lucide-react';
import { useState } from 'react';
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

export function WeeklyScheduleGrid({
  blocks,
  categories,
  onSaveBlock,
  onDeleteBlock,
  onUpdateCategory,
}: WeeklyScheduleGridProps) {
  const { routineData, updateScheduleHours } = useLifeOs();
  const [isCatPanelOpen, setIsCatPanelOpen] = useState(false);

  // Modal/Drawer de edição de bloco ou criação em slot vazio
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
    // Ignora blocos totalmente fora da janela visível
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
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-lg shadow-black/20">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
            <CalendarClock className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
            Grade Horária Semanal ({startSlot} – {endSlot})
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Clique em qualquer bloco ou horário vazio para editar tarefa, categoria ou observação.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs">
            <label htmlFor="grid-start-slot" className="text-[11px] text-[var(--text-secondary)]">
              Início
            </label>
            <select
              id="grid-start-slot"
              value={startSlot}
              onChange={(e) => {
                const nextStart = e.target.value as TimeSlot;
                const nextStartIdx = TIME_SLOTS_30MIN.indexOf(nextStart);
                const nextEnd = nextStartIdx > endIdx ? nextStart : endSlot;
                updateScheduleHours(nextStart, nextEnd);
              }}
              className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-xs text-[var(--text-primary)] focus:outline-none"
            >
              {TIME_SLOTS_30MIN.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <span className="text-[var(--text-muted)]">–</span>
            <label htmlFor="grid-end-slot" className="text-[11px] text-[var(--text-secondary)]">
              Fim
            </label>
            <select
              id="grid-end-slot"
              value={endSlot}
              onChange={(e) => {
                const nextEnd = e.target.value as TimeSlot;
                const nextEndIdx = TIME_SLOTS_30MIN.indexOf(nextEnd);
                const nextStart = nextEndIdx < startIdx ? nextEnd : startSlot;
                updateScheduleHours(nextStart, nextEnd);
              }}
              className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-xs text-[var(--text-primary)] focus:outline-none"
            >
              {TIME_SLOTS_30MIN.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setIsCatPanelOpen((prev) => !prev)}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-cyan-500/40 hover:text-cyan-700 dark:hover:text-cyan-300"
          >
            <Palette className="mr-1.5 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />
            {isCatPanelOpen ? 'Ocultar categorias' : 'Gerenciar categorias'}
          </button>
        </div>
      </div>

      {/* Painel de Gerenciamento de Categorias & Legenda */}
      {isCatPanelOpen ? (
        <div className="mt-4 grid grid-cols-1 gap-2.5 rounded-xl border border-cyan-500/30 bg-[var(--bg-elevated)] p-4 sm:grid-cols-2 lg:grid-cols-4">
          {Object.values(categories).map((cat) => (
            <div
              key={cat.id}
              className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2"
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
              <input
                type="text"
                value={cat.label}
                onChange={(e) =>
                  onUpdateCategory(cat.id, {
                    label: e.target.value,
                    color: cat.color,
                  })
                }
                className="min-w-0 flex-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {Object.values(categories).map((cat) => (
            <span
              key={cat.id}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[11px] text-[var(--text-secondary)]"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: cat.color }}
              />
              {cat.label}
            </span>
          ))}
        </div>
      )}

      {/* Modal/Editor inline de Bloco */}
      {editingBlock && (
        <form
          onSubmit={handleSave}
          className="mt-4 rounded-xl border border-cyan-500/40 bg-[var(--bg-elevated)] p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-cyan-700 dark:text-cyan-300">
              {isNewBlock
                ? `Novo bloco — ${DAY_LABELS[editingBlock.day]} às ${editingBlock.startTime}`
                : `Editar bloco — ${DAY_LABELS[editingBlock.day]} às ${editingBlock.startTime}`}
            </h3>
            <button
              type="button"
              onClick={() => setEditingBlock(null)}
              className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Fechar
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">
                Atividade / Bloco
              </label>
              <input
                type="text"
                required
                value={editingBlock.title}
                onChange={(e) =>
                  setEditingBlock({ ...editingBlock, title: e.target.value })
                }
                placeholder="Ex: Treino Push, BYU-Pathway, Trabalho..."
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">
                Categoria
              </label>
              <select
                value={editingBlock.category}
                onChange={(e) =>
                  setEditingBlock({
                    ...editingBlock,
                    category: e.target.value as RoutineCategoryId,
                  })
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
              >
                {Object.values(categories).map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">
                Duração (blocos de 30min)
              </label>
              <input
                type="number"
                min="1"
                max="12"
                value={editingBlock.durationSlots}
                onChange={(e) =>
                  setEditingBlock({
                    ...editingBlock,
                    durationSlots: Number(e.target.value) || 1,
                  })
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="text"
              value={editingBlock.notes ?? ''}
              onChange={(e) =>
                setEditingBlock({ ...editingBlock, notes: e.target.value })
              }
              placeholder="Observação opcional..."
              className="min-w-[220px] flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
            />
            <div className="flex items-center gap-2">
              {!isNewBlock && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteBlock(editingBlock.id);
                    setEditingBlock(null);
                  }}
                  className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-500/20"
                >
                  Excluir
                </button>
              )}
              <button
                type="submit"
                className="rounded-lg bg-cyan-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
              >
                Salvar bloco
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Tabela Grade 30min */}
      <div className="mt-4 max-h-[540px] overflow-auto rounded-xl border border-[var(--border-subtle)]">
        <table className="w-full min-w-[860px] border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-[var(--bg-elevated)]">
            <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
              <th className="w-16 border-r border-[var(--border-subtle)] px-2 py-2 text-center font-mono">
                Hora
              </th>
              {DAYS_OF_WEEK.map((day) => (
                <th
                  key={day}
                  className="border-r border-[var(--border-subtle)] px-2 py-2 text-center font-medium last:border-r-0"
                >
                  {DAY_LABELS[day]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {visibleSlots.map((slot) => (
              <tr key={slot} className="h-8">
                <td className="border-r border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 px-2 py-1 text-center font-mono text-[11px] text-[var(--text-secondary)]">
                  {slot}
                </td>
                {DAYS_OF_WEEK.map((day) => {
                  const entry = cellLookup.get(`${day}:${slot}`);
                  if (entry && !entry.isStart) {
                    return null; // Coberto pelo rowSpan do bloco inicial
                  }

                  if (entry && entry.isStart) {
                    const cat = categories[entry.block.category];
                    const color = cat?.color ?? '#22d3ee';
                    return (
                      <td
                        key={`${day}:${slot}`}
                        rowSpan={entry.span}
                        className="border-r border-[var(--border-subtle)] p-1 align-top last:border-r-0"
                      >
                        <button
                          type="button"
                          onClick={() => openExistingBlock(entry.block)}
                          className="flex h-full w-full flex-col justify-between rounded-lg border p-1.5 text-left transition-all hover:brightness-110"
                          style={{
                            backgroundColor: `${color}1a`,
                            borderColor: `${color}55`,
                          }}
                        >
                          <span className="font-medium leading-tight text-[var(--text-primary)] line-clamp-2">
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
                      className="border-r border-[var(--border-subtle)]/40 p-0.5 last:border-r-0"
                    >
                      <button
                        type="button"
                        onClick={() => openNewBlock(day, slot)}
                        aria-label={`Adicionar bloco em ${DAY_LABELS[day]} às ${slot}`}
                        className="h-7 w-full rounded text-[10px] text-transparent transition-colors hover:bg-slate-800/50 hover:text-[var(--text-secondary)]"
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
    </section>
  );
}
