'use client';

import {
  AlertTriangle,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Copy,
  FilePlus2,
  LayoutTemplate,
  type LucideIcon,
} from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { UpgradeNotice } from '@/components/plans/FeatureGate';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Switch } from '@/components/ui/Switch';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import { formatBRL } from '@/lib/format';
import {
  buildPlannedMonthEntries,
  getMonthLabel,
  monthHasEntries,
  shiftMonthKey,
  type PlanMonthMode,
} from '@/lib/months';
import type { MonthKey } from '@/types/finance';

const MONTH_ROUTES = ['/home', '/finances', '/performance'];

export function PlanMonthDialog() {
  const { planMonthTarget, entitlements, closePlanMonth } = useLifeOs();
  if (!planMonthTarget) return null;
  if (!entitlements.can('monthPlanning')) {
    return (
      <Dialog open onClose={closePlanMonth} title="Planejar mês" icon={<CalendarPlus />} size="sm">
        <UpgradeNotice feature="monthPlanning" />
      </Dialog>
    );
  }
  // `key` remonta o diálogo a cada abertura com estado inicial limpo
  return <PlanMonthDialogContent key={planMonthTarget} initialTarget={planMonthTarget} />;
}

function PlanMonthDialogContent({ initialTarget }: { initialTarget: MonthKey }) {
  const router = useRouter();
  const pathname = usePathname();
  const { closePlanMonth, financeData, monthTemplates, planFutureMonth } = useLifeOs();

  const [target, setTarget] = useState<MonthKey>(initialTarget);
  const [mode, setMode] = useState<PlanMonthMode>(() => {
    const prev = financeData.months[shiftMonthKey(initialTarget, -1)];
    const canCopy = monthHasEntries(prev) || financeData.fixedBills.some((b) => b.isActive);
    return canCopy ? 'copy-recurring' : monthTemplates.length > 0 ? 'template' : 'blank';
  });
  const [templateId, setTemplateId] = useState(monthTemplates[0]?.id ?? '');
  const [replaceExisting, setReplaceExisting] = useState(false);

  const sourceKey = shiftMonthKey(target, -1);
  const sourceHasData = monthHasEntries(financeData.months[sourceKey]);
  const hasActiveBills = financeData.fixedBills.some((b) => b.isActive);

  const template = monthTemplates.find((t) => t.id === templateId);
  const preview = useMemo(
    () => buildPlannedMonthEntries(financeData, target, { mode, template, replaceExisting, idSeed: 'preview' }),
    [financeData, target, mode, template, replaceExisting],
  );

  const existing = financeData.months[target];
  const existingCount = existing ? existing.incomes.length + existing.expenses.length : 0;
  const label = getMonthLabel(target);

  const options: Array<{ id: PlanMonthMode; icon: LucideIcon; title: string; description: string; disabled?: boolean }> = [
    {
      id: 'copy-recurring',
      icon: Copy,
      title: 'Copiar recorrências',
      description: sourceHasData
        ? `Entradas planejadas e contas fixas de ${getMonthLabel(sourceKey)}${hasActiveBills ? ' + contas fixas cadastradas' : ''}, tudo como pendente.`
        : hasActiveBills
          ? 'Usa as contas fixas cadastradas (o mês anterior está vazio).'
          : `${getMonthLabel(sourceKey)} não tem lançamentos para copiar.`,
      disabled: !sourceHasData && !hasActiveBills,
    },
    {
      id: 'template',
      icon: LayoutTemplate,
      title: 'Aplicar template',
      description: 'Começa com um modelo de mês salvo (padrão ou seu).',
      disabled: monthTemplates.length === 0,
    },
    {
      id: 'blank',
      icon: FilePlus2,
      title: 'Começar do zero',
      description: 'Abre o mês vazio para você montar orçamento e metas.',
    },
  ];

  const confirm = () => {
    planFutureMonth(target, { mode, templateId: mode === 'template' ? templateId : undefined, replaceExisting });
    closePlanMonth();
    if (!MONTH_ROUTES.includes(pathname)) router.push('/finances');
  };

  const balance = preview.totalIncomes - preview.totalExpenses;

  return (
    <Dialog
      open
      onClose={closePlanMonth}
      icon={<CalendarPlus />}
      title="Planejar mês"
      description="Monte orçamento e contas de um mês antes de ele começar. Você pode editar tudo depois."
      footer={
        <>
          <Button variant="outline" onClick={closePlanMonth}>Cancelar</Button>
          <Button variant="primary" onClick={confirm} icon={<CalendarPlus className="h-4 w-4" />} disabled={mode === 'template' && !template}>
            {existing?.planned || existingCount > 0 ? `Atualizar ${label}` : `Criar ${label}`}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {/* Mês alvo */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2">
          <Button variant="ghost" size="icon-sm" aria-label="Mês anterior" onClick={() => setTarget(shiftMonthKey(target, -1))} icon={<ChevronLeft className="h-4 w-4" />} />
          <div className="text-center">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Mês a planejar</p>
            <p className="text-base font-semibold text-[var(--text-primary)] tabular-nums">{label}</p>
          </div>
          <Button variant="ghost" size="icon-sm" aria-label="Próximo mês" onClick={() => setTarget(shiftMonthKey(target, 1))} icon={<ChevronRight className="h-4 w-4" />} />
        </div>

        {/* Modo */}
        <fieldset className="space-y-2">
          <legend className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">Como começar</legend>
          {options.map((opt) => {
            const Icon = opt.icon;
            const selected = mode === opt.id;
            return (
              <label
                key={opt.id}
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors',
                  selected ? 'border-cyan-500/50 bg-cyan-500/8 ring-1 ring-cyan-500/30' : 'border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)]',
                  opt.disabled && 'cursor-not-allowed opacity-50',
                )}
              >
                <input type="radio" name="plan-mode" className="sr-only" checked={selected} disabled={opt.disabled} onChange={() => setMode(opt.id)} />
                <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', selected ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300' : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]')}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-[var(--text-primary)]">{opt.title}</span>
                  <span className="block text-xs leading-relaxed text-[var(--text-secondary)]">{opt.description}</span>
                  {opt.id === 'template' && selected && (
                    <select
                      aria-label="Template"
                      value={templateId}
                      onChange={(e) => setTemplateId(e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                      className="mt-2 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
                    >
                      {monthTemplates.map((t) => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                    </select>
                  )}
                </span>
              </label>
            );
          })}
        </fieldset>

        {/* Prévia */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-[var(--bg-elevated)] p-2.5">
            <p className="text-[10px] uppercase tracking-wide text-[var(--text-muted)]">Entradas</p>
            <p className="text-sm font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">{formatBRL(preview.totalIncomes)}</p>
            <p className="text-[10px] text-[var(--text-muted)] tabular-nums">{preview.incomes.length} itens</p>
          </div>
          <div className="rounded-xl bg-[var(--bg-elevated)] p-2.5">
            <p className="text-[10px] uppercase tracking-wide text-[var(--text-muted)]">Saídas</p>
            <p className="text-sm font-semibold text-rose-600 tabular-nums dark:text-rose-400">{formatBRL(preview.totalExpenses)}</p>
            <p className="text-[10px] text-[var(--text-muted)] tabular-nums">{preview.expenses.length} itens</p>
          </div>
          <div className="rounded-xl bg-[var(--bg-elevated)] p-2.5">
            <p className="text-[10px] uppercase tracking-wide text-[var(--text-muted)]">Saldo previsto</p>
            <p className={cn('text-sm font-semibold tabular-nums', balance >= 0 ? 'text-cyan-600 dark:text-cyan-400' : 'text-rose-600 dark:text-rose-400')}>{formatBRL(balance)}</p>
          </div>
        </div>

        {existingCount > 0 && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/8 p-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <div className="flex-1 text-xs text-[var(--text-secondary)]">
              <p className="font-semibold text-[var(--text-primary)]">{label} já tem {existingCount} lançamentos.</p>
              <p>Por padrão os novos itens são somados aos existentes.</p>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
              Substituir
              <Switch checked={replaceExisting} onCheckedChange={setReplaceExisting} label="Substituir lançamentos existentes" />
            </label>
          </div>
        )}
      </div>
    </Dialog>
  );
}
