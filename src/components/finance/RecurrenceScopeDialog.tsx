'use client';

import { CalendarDays, CalendarRange, Repeat, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { cn } from '@/lib/cn';
import type { RecurrenceChanges, RecurrenceScope } from '@/lib/recurrence';

interface RecurrenceScopeDialogProps {
  action: 'edit' | 'delete';
  description: string;
  /** Efeito de "Este e os próximos meses" sobre as ocorrências futuras. */
  forwardChanges: RecurrenceChanges;
  isEn: boolean;
  onSelect: (scope: RecurrenceScope) => void;
  onClose: () => void;
}

function describeForward({ creates, updates, deletes }: RecurrenceChanges, isEn: boolean) {
  const count = (n: number, pt: [string, string], en: string) =>
    n > 0 ? `${n} ${isEn ? en : n === 1 ? pt[0] : pt[1]}` : null;
  const parts = [
    count(updates.length, ['será atualizado', 'serão atualizados'], 'to update'),
    count(creates.length, ['será criado', 'serão criados'], 'to create'),
    count(deletes.length, ['será excluído', 'serão excluídos'], 'to delete'),
  ].filter(Boolean);
  if (parts.length === 0) {
    return isEn ? 'No pending entries in upcoming months.' : 'Não há pendentes nos próximos meses.';
  }
  return isEn
    ? `Upcoming entries: ${parts.join(', ')}. Paid ones stay as they are.`
    : `Próximos lançamentos: ${parts.join(', ')}. Os já pagos não mudam.`;
}

/** Pergunta se a edição/exclusão de uma Conta Fixa vale só para o mês ou também para os próximos. */
export function RecurrenceScopeDialog({
  action,
  description,
  forwardChanges,
  isEn,
  onSelect,
  onClose,
}: RecurrenceScopeDialogProps) {
  const isDelete = action === 'delete';
  const options: Array<{
    scope: RecurrenceScope;
    icon: LucideIcon;
    title: string;
    hint: string;
  }> = [
    {
      scope: 'single',
      icon: CalendarDays,
      title: isEn ? 'This month only' : 'Apenas este mês',
      hint: isEn ? 'Other months stay as they are.' : 'Os outros meses continuam como estão.',
    },
    {
      scope: 'forward',
      icon: CalendarRange,
      title: isEn ? 'This and upcoming months' : 'Este e os próximos meses',
      hint: describeForward(forwardChanges, isEn),
    },
  ];

  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      icon={<Repeat />}
      title={
        isDelete
          ? isEn
            ? 'Delete fixed bill'
            : 'Excluir Conta Fixa'
          : isEn
            ? 'Edit fixed bill'
            : 'Editar Conta Fixa'
      }
      description={
        isDelete
          ? isEn
            ? `Where should "${description}" be deleted?`
            : `Onde excluir "${description}"?`
          : isEn
            ? `Where should the changes to "${description}" apply?`
            : `Onde aplicar as alterações de "${description}"?`
      }
      footer={
        <Button variant="outline" className="w-full justify-center sm:w-auto" onClick={onClose}>
          {isEn ? 'Cancel' : 'Cancelar'}
        </Button>
      }
    >
      <div className="space-y-2">
        {options.map(({ scope, icon: Icon, title, hint }) => (
          <button
            key={scope}
            type="button"
            onClick={() => onSelect(scope)}
            className={cn(
              'flex w-full min-w-0 cursor-pointer items-start gap-3 rounded-xl border border-[var(--border-subtle)] p-3 text-left transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
              isDelete
                ? 'hover:border-rose-500/40 hover:bg-rose-500/8'
                : 'hover:border-cyan-500/40 hover:bg-cyan-500/8',
            )}
          >
            <Icon
              className={cn(
                'mt-0.5 h-4 w-4 shrink-0',
                isDelete
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-cyan-600 dark:text-cyan-300',
              )}
              aria-hidden="true"
            />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-[var(--text-primary)]">
                {title}
              </span>
              <span className="block text-xs leading-relaxed text-[var(--text-secondary)]">
                {hint}
              </span>
            </span>
          </button>
        ))}
      </div>
    </Dialog>
  );
}
