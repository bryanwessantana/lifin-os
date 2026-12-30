'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import type { RoutineCategoryConfig, RoutineCategoryId } from '@/types/routine';

interface RoutineCategoriesManagerProps {
  categories: Record<string, RoutineCategoryConfig>;
  onUpdateCategory: (
    id: RoutineCategoryId,
    updates: { label: string; color: string },
  ) => void;
  onAddCategory: (payload: { label: string; color: string }) => RoutineCategoryId | null;
  onDeleteCategory: (id: RoutineCategoryId) => void;
}

const PRESET_COLORS = [
  '#0891b2',
  '#10b981',
  '#0ea5e9',
  '#f59e0b',
  '#8b5cf6',
  '#ec4899',
  '#6366f1',
  '#64748b',
];

function CircleColorSwatch({
  color,
  ariaLabel,
  onChange,
}: {
  color: string;
  ariaLabel: string;
  onChange: (nextColor: string) => void;
}) {
  return (
    <label
      title="Alterar cor"
      className="relative inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full ring-2 ring-inset ring-black/10 transition-transform hover:scale-105 dark:ring-white/20"
      style={{ backgroundColor: color }}
    >
      <input
        type="color"
        aria-label={ariaLabel}
        value={color}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </label>
  );
}

export function RoutineCategoriesManager({
  categories,
  onUpdateCategory,
  onAddCategory,
  onDeleteCategory,
}: RoutineCategoriesManagerProps) {
  const [newLabel, setNewLabel] = useState('');
  const [newColor, setNewColor] = useState(PRESET_COLORS[0]);

  const list = Object.values(categories);
  const canDelete = list.length > 1;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim()) return;
    onAddCategory({ label: newLabel.trim(), color: newColor });
    setNewLabel('');
  };

  return (
    <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Categorias da rotina
          </h3>
          <p className="text-[11px] text-[var(--text-muted)]">
            Clique na cor circular para personalizar ou adicione novas categorias para tarefas, hábitos e grade horária.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((cat) => (
          <div
            key={cat.id}
            className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2"
          >
            <CircleColorSwatch
              color={cat.color}
              ariaLabel={`Cor de ${cat.label}`}
              onChange={(color) =>
                onUpdateCategory(cat.id, {
                  label: cat.label,
                  color,
                })
              }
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
            {canDelete && (
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => onDeleteCategory(cat.id)}
                aria-label={`Remover categoria ${cat.label}`}
                title="Remover categoria"
                className="shrink-0 text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                icon={<Trash2 className="h-3.5 w-3.5" />}
              />
            )}
          </div>
        ))}
      </div>

      <form
        onSubmit={handleAdd}
        className="flex flex-wrap items-center gap-2.5 border-t border-[var(--border-subtle)] pt-3"
      >
        <CircleColorSwatch
          color={newColor}
          ariaLabel="Cor da nova categoria"
          onChange={setNewColor}
        />
        <Input
          inputSize="sm"
          type="text"
          maxLength={36}
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          placeholder="Nova categoria (ex.: Projeto pessoal, Idiomas, Família…)"
          aria-label="Nome da nova categoria"
          className="min-w-[180px] flex-1"
        />
        <Button
          type="submit"
          variant="secondary"
          size="sm"
          disabled={!newLabel.trim()}
          icon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          Adicionar categoria
        </Button>
      </form>
    </div>
  );
}
