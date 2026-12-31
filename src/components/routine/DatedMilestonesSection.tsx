'use client';

import { Check, Flag, Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { DatePicker } from '@/components/ui/DatePicker';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import {
  daysBetween,
  getMilestonePhase,
  getMilestoneStatus,
  getMilestoneYears,
  isMilestoneClosed,
  matchesMilestoneFilter,
  sortMilestones,
  toggleMilestoneCompleted,
} from '@/lib/datedMilestones';
import { getTodayInTimezone } from '@/lib/dateUtils';
import { formatDateBR } from '@/lib/format';
import { createLocalId } from '@/lib/ids';
import { MONTH_CODES, MONTH_NAMES, MONTH_NAMES_EN, getMonthLabel } from '@/lib/months';
import type { MonthKey, MonthString } from '@/types/finance';
import {
  MILESTONE_STATUSES,
  type DatedMilestone,
  type MilestoneStatus,
  type RoutineCategoryConfig,
} from '@/types/routine';

interface DatedMilestonesSectionProps {
  milestones: DatedMilestone[];
  categories: Record<string, RoutineCategoryConfig>;
  onSave: (milestone: DatedMilestone) => void;
  onDelete: (id: string) => void;
}

const STATUS_LABELS: Record<MilestoneStatus, { pt: string; en: string }> = {
  pending: { pt: 'Pendente', en: 'Pending' },
  in_progress: { pt: 'Em andamento', en: 'In progress' },
  completed: { pt: 'Concluído', en: 'Completed' },
  canceled: { pt: 'Cancelado', en: 'Canceled' },
};

const FIELD_LABEL = 'mb-1.5 block text-xs font-medium text-[var(--text-secondary)]';

/** Lista cronológica de eventos com data real, separada da grade semanal recorrente. */
export function DatedMilestonesSection({
  milestones,
  categories,
  onSave,
  onDelete,
}: DatedMilestonesSectionProps) {
  const { accountProfile } = useLifeOs();
  const isEn = accountProfile.language === 'en';
  const today = getTodayInTimezone(accountProfile.timezone);

  const [year, setYear] = useState<string | null>(null);
  const [month, setMonth] = useState<MonthString | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const [draft, setDraft] = useState<DatedMilestone | null>(null);
  const closeDialog = useCallback(() => setDraft(null), [setDraft]);

  const inPeriod = sortMilestones(milestones).filter((m) =>
    matchesMilestoneFilter(m, { year, month }),
  );
  const visible = inPeriod.filter((m) => showClosed || !isMilestoneClosed(m, today));
  const hiddenClosed = inPeriod.length - visible.length;
  const isEditing = draft !== null && milestones.some((m) => m.id === draft.id);

  const groups: Array<{ key: MonthKey; items: DatedMilestone[] }> = [];
  for (const item of visible) {
    const key = item.startDate.slice(0, 7) as MonthKey;
    const last = groups.at(-1);
    if (last?.key === key) last.items.push(item);
    else groups.push({ key, items: [item] });
  }

  const openNew = () =>
    setDraft({
      id: createLocalId('ms'),
      title: '',
      startDate: today,
      endDate: today,
      category: categories.PLANEJAMENTO ? 'PLANEJAMENTO' : (Object.keys(categories)[0] ?? 'PLANEJAMENTO'),
      status: 'pending',
    });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft?.title.trim()) return;
    onSave({ ...draft, title: draft.title.trim(), notes: draft.notes?.trim() || undefined });
    setDraft(null);
  };

  const statusLabel = (status: MilestoneStatus) => STATUS_LABELS[status][isEn ? 'en' : 'pt'];

  const statusBadge = (item: DatedMilestone) => {
    const status = getMilestoneStatus(item);
    if (status !== 'in_progress' && status !== 'canceled') return null;
    return (
      <Badge tone={status === 'canceled' ? 'neutral' : 'violet'}>{statusLabel(status)}</Badge>
    );
  };

  const dateBadge = (item: DatedMilestone) => {
    const status = getMilestoneStatus(item);
    // A contagem de dias não interessa para o que já foi concluído ou cancelado
    if (status === 'completed' || status === 'canceled') return null;
    const phase = getMilestonePhase(item, today);
    if (phase === 'past') return <Badge tone="neutral">{isEn ? 'Past' : 'Encerrado'}</Badge>;
    if (phase === 'ongoing') {
      const label =
        item.startDate === item.endDate
          ? isEn
            ? 'Today'
            : 'Hoje'
          : isEn
            ? 'Happening now'
            : 'Acontecendo agora';
      return <Badge tone="emerald">{label}</Badge>;
    }
    const days = daysBetween(today, item.startDate);
    return (
      <Badge tone={days <= 7 ? 'amber' : 'cyan'}>
        {days === 1
          ? isEn
            ? 'Tomorrow'
            : 'Amanhã'
          : isEn
            ? `In ${days} days`
            : `Em ${days} dias`}
      </Badge>
    );
  };

  const newButton = (
    <Button
      variant="primary"
      size="sm"
      className="w-full justify-center sm:w-auto"
      onClick={openNew}
      icon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
    >
      {isEn ? 'New milestone' : 'Novo marco'}
    </Button>
  );

  return (
    <Card>
      <CardHeader
        icon={<Flag />}
        title={isEn ? 'Milestones & Deadlines' : 'Marcos & Prazos'}
        description={
          isEn
            ? 'Events with a real date. They do not repeat or show up in the weekly grid.'
            : 'Eventos com data real. Não se repetem nem aparecem na grade semanal.'
        }
        actions={newButton}
      />

      <CardContent className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <div className="min-w-0 sm:w-44">
              <Select
                selectSize="sm"
                aria-label={isEn ? 'Filter by month' : 'Filtrar por mês'}
                value={month ?? ''}
                onChange={(e) => setMonth((e.target.value || null) as MonthString | null)}
              >
                <option value="">{isEn ? 'Month: all' : 'Mês: todos'}</option>
                {MONTH_CODES.map((code) => (
                  <option key={code} value={code}>
                    {(isEn ? MONTH_NAMES_EN : MONTH_NAMES)[code]}
                  </option>
                ))}
              </Select>
            </div>
            <div className="min-w-0 sm:w-40">
              <Select
                selectSize="sm"
                aria-label={isEn ? 'Filter by year' : 'Filtrar por ano'}
                value={year ?? ''}
                onChange={(e) => setYear(e.target.value || null)}
              >
                <option value="">{isEn ? 'Year: all' : 'Ano: todos'}</option>
                {getMilestoneYears(milestones, today).map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
            <Switch
              checked={showClosed}
              onCheckedChange={setShowClosed}
              label={isEn ? 'Show closed' : 'Mostrar encerrados'}
            />
            {isEn ? 'Show closed' : 'Mostrar encerrados'}
            {hiddenClosed > 0 && ` (${hiddenClosed})`}
          </label>
        </div>

        {visible.length === 0 ? (
          <EmptyState
            compact
            icon={<Flag />}
            title={
              milestones.length === 0
                ? isEn
                  ? 'No milestones yet'
                  : 'Nenhum marco cadastrado'
                : isEn
                  ? 'Nothing for this filter'
                  : 'Nada para este filtro'
            }
            description={
              hiddenClosed > 0
                ? isEn
                  ? 'Only past, completed or canceled milestones match. Turn on "Show closed" to see them.'
                  : 'Só há marcos passados, concluídos ou cancelados. Ative "Mostrar encerrados" para vê-los.'
                : isEn
                  ? 'Add exams, trips, deliveries and other dates that matter.'
                  : 'Cadastre provas, viagens, entregas e outras datas importantes.'
            }
          />
        ) : (
          groups.map((group) => (
            <section key={group.key} aria-label={getMonthLabel(group.key, accountProfile.language)}>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {getMonthLabel(group.key, accountProfile.language)}
              </h3>
              <ul className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)]">
                {group.items.map((item) => {
                  const completed = getMilestoneStatus(item) === 'completed';
                  return (
                    <li key={item.id} className="flex min-w-0 items-start gap-2 p-3">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={completed}
                        aria-label={`${isEn ? 'Completed' : 'Concluído'}: ${item.title}`}
                        title={
                          completed
                            ? isEn
                              ? 'Reopen as pending'
                              : 'Voltar para pendente'
                            : isEn
                              ? 'Mark as completed'
                              : 'Marcar como concluído'
                        }
                        onClick={() => onSave(toggleMilestoneCompleted(item))}
                        className="group -my-1.5 -ml-1.5 flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                      >
                        <span
                          className={cn(
                            'flex h-5 w-5 items-center justify-center rounded-md border transition-colors',
                            completed
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-[var(--text-muted)] group-hover:border-emerald-600',
                          )}
                        >
                          {completed && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                        </span>
                      </button>
                      <div
                        className={cn(
                          'min-w-0 flex-1 space-y-1',
                          isMilestoneClosed(item, today) && 'opacity-60',
                        )}
                      >
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <p
                            className={cn(
                              'min-w-0 break-words text-sm font-medium text-[var(--text-primary)]',
                              completed && 'line-through',
                            )}
                          >
                            {item.title}
                          </p>
                          {statusBadge(item)}
                          {dateBadge(item)}
                        </div>
                        <p className="text-xs text-[var(--text-secondary)]">
                          <span className="tabular-nums">
                            {formatDateBR(item.startDate)}
                            {item.endDate !== item.startDate && ` – ${formatDateBR(item.endDate)}`}
                          </span>
                          {' · '}
                          <span
                            className="mr-1 inline-block h-2 w-2 rounded-full"
                            style={{
                              backgroundColor:
                                categories[item.category]?.color ?? 'var(--text-muted)',
                            }}
                            aria-hidden="true"
                          />
                          {categories[item.category]?.label ?? item.category}
                        </p>
                        {item.notes && (
                          <p className="whitespace-pre-wrap break-words text-xs text-[var(--text-muted)]">
                            {item.notes}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => setDraft(item)}
                          aria-label={`${isEn ? 'Edit' : 'Editar'} ${item.title}`}
                          icon={<Pencil className="h-3.5 w-3.5" />}
                        />
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => onDelete(item.id)}
                          aria-label={`${isEn ? 'Delete' : 'Excluir'} ${item.title}`}
                          className="text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                          icon={<Trash2 className="h-3.5 w-3.5" />}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
      </CardContent>

      {draft && (
        <Dialog
          open
          onClose={closeDialog}
          icon={<Flag />}
          title={
            isEditing
              ? isEn
                ? 'Edit milestone'
                : 'Editar marco'
              : isEn
                ? 'New milestone'
                : 'Novo marco'
          }
          footer={
            <>
              <Button
                variant="outline"
                className="w-full justify-center sm:w-auto"
                onClick={closeDialog}
              >
                {isEn ? 'Cancel' : 'Cancelar'}
              </Button>
              <Button
                type="submit"
                form="milestone-form"
                variant="primary"
                className="w-full justify-center sm:w-auto"
              >
                {isEn ? 'Save' : 'Salvar'}
              </Button>
            </>
          }
        >
          <form id="milestone-form" onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="milestone-title" className={FIELD_LABEL}>
                {isEn ? 'Title' : 'Título'}
              </label>
              <Input
                id="milestone-title"
                required
                maxLength={120}
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder={isEn ? 'E.g. Certification exam' : 'Ex.: Prova de certificação'}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="milestone-start" className={FIELD_LABEL}>
                  {isEn ? 'Start' : 'Início'}
                </label>
                <DatePicker
                  id="milestone-start"
                  value={draft.startDate}
                  onChange={(startDate) => {
                    if (!startDate) return;
                    // Evento de um dia acompanha o início; período nunca termina antes dele
                    const follows =
                      draft.endDate === draft.startDate || draft.endDate < startDate;
                    setDraft({
                      ...draft,
                      startDate,
                      endDate: follows ? startDate : draft.endDate,
                    });
                  }}
                  ariaLabel={isEn ? 'Start date' : 'Data de início'}
                />
              </div>
              <div>
                <label htmlFor="milestone-end" className={FIELD_LABEL}>
                  {isEn ? 'End' : 'Término'}
                </label>
                <DatePicker
                  id="milestone-end"
                  value={draft.endDate}
                  onChange={(endDate) =>
                    endDate &&
                    setDraft({
                      ...draft,
                      endDate: endDate < draft.startDate ? draft.startDate : endDate,
                    })
                  }
                  ariaLabel={isEn ? 'End date' : 'Data de término'}
                />
              </div>
            </div>
            <div>
              <label htmlFor="milestone-status" className={FIELD_LABEL}>
                Status
              </label>
              <Select
                id="milestone-status"
                value={getMilestoneStatus(draft)}
                onChange={(e) =>
                  setDraft({ ...draft, status: e.target.value as MilestoneStatus })
                }
              >
                {MILESTONE_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {statusLabel(status)}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label htmlFor="milestone-category" className={FIELD_LABEL}>
                {isEn ? 'Category' : 'Categoria'}
              </label>
              <Select
                id="milestone-category"
                value={draft.category}
                onChange={(e) => setDraft({ ...draft, category: e.target.value })}
              >
                {!categories[draft.category] && (
                  <option value={draft.category}>{draft.category}</option>
                )}
                {Object.values(categories).map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label htmlFor="milestone-notes" className={FIELD_LABEL}>
                {isEn ? 'Notes (optional)' : 'Notas (opcional)'}
              </label>
              <textarea
                id="milestone-notes"
                rows={3}
                maxLength={1000}
                value={draft.notes ?? ''}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-base text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] md:text-sm"
              />
            </div>
          </form>
        </Dialog>
      )}
    </Card>
  );
}
