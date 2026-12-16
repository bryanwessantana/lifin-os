'use client';

import { X, Zap } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { UpgradeNotice } from '@/components/plans/FeatureGate';
import { useLifeOs } from '@/context/LifeOsContext';
import { getCurrentMonthKey, getTodayInTimezone } from '@/lib/dateUtils';
import { formatBRL } from '@/lib/format';
import type { FeatureId } from '@/lib/plans';
import { parseQuickAddInput, type QuickAddSuggestion } from '@/lib/quickAddParser';

const EXAMPLES: Array<{ text: string; feature: FeatureId }> = [
  { text: 'almoço 35 vr', feature: 'finance' },
  { text: 'aporte 500 reserva', feature: 'goals' },
  { text: 'freela 900 pix', feature: 'finance' },
  { text: 'ler 20min', feature: 'routine' },
  { text: 'treino academia', feature: 'routine' },
];

const SUGGESTION_FEATURES: Record<QuickAddSuggestion['kind'], FeatureId> = {
  EXPENSE: 'finance',
  INCOME: 'finance',
  GOAL_MOVEMENT: 'goals',
  ROUTINE_TASK: 'routine',
};

export function SmartQuickAddModal() {
  const { isQuickAddOpen } = useLifeOs();
  // Montado a cada abertura: o texto começa vazio sem reset em efeito
  return isQuickAddOpen ? <SmartQuickAddDialog /> : null;
}

function SmartQuickAddDialog() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');

  const {
    setQuickAddOpen,
    financeData,
    routineData,
    selectedMonthKey,
    accountProfile,
    addTransaction,
    addGoalMovement,
    addWeeklyTask,
    toggleHabitDay,
    entitlements,
  } = useLifeOs();

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const parsed = parseQuickAddInput(
    text,
    financeData.goals,
    routineData.dailyTasks,
  );
  // Sugestões de features fora do plano viram aviso de upgrade, nunca são aplicadas
  const lockedFeature = parsed && !entitlements.can(SUGGESTION_FEATURES[parsed.kind]) ? SUGGESTION_FEATURES[parsed.kind] : null;
  const suggestion = lockedFeature ? null : parsed;
  const examples = EXAMPLES.filter((ex) => entitlements.can(ex.feature));

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!suggestion) return;

    const currentMonth = getCurrentMonthKey(accountProfile.timezone);
    const txDate =
      selectedMonthKey === currentMonth
        ? getTodayInTimezone(accountProfile.timezone)
        : `${selectedMonthKey}-01`;

    if (suggestion.kind === 'EXPENSE') {
      addTransaction({
        kind: 'EXPENSE',
        description: suggestion.description,
        category: suggestion.category,
        amount: suggestion.amount,
        paymentMethod: suggestion.paymentMethod,
        date: txDate,
        status: 'PAGO',
        isPlanned: suggestion.isPlanned,
        isFixed: false,
      });
    } else if (suggestion.kind === 'INCOME') {
      addTransaction({
        kind: 'INCOME',
        description: suggestion.description,
        category: suggestion.category,
        amount: suggestion.amount,
        paymentMethod: suggestion.paymentMethod,
        date: txDate,
        status: 'PAGO',
        isPlanned: suggestion.isPlanned,
        isFixed: false,
      });
    } else if (suggestion.kind === 'GOAL_MOVEMENT') {
      addGoalMovement({
        goalId: suggestion.goalId,
        monthKey: selectedMonthKey,
        type: suggestion.movementType,
        amount: suggestion.amount,
        description: suggestion.description,
        paymentMethod: suggestion.paymentMethod,
      });
    } else if (suggestion.kind === 'ROUTINE_TASK') {
      if (suggestion.matchedHabitId) {
        toggleHabitDay(suggestion.matchedHabitId, 'SEG');
      }
      addWeeklyTask({
        title: suggestion.title,
        category: suggestion.category,
        targetCount: 1,
        priority: 'MEDIA',
      });
    }

    setQuickAddOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-20 backdrop-blur-xs"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setQuickAddOpen(false);
      }}
    >
      <div
        className="fixed inset-0"
        onClick={() => setQuickAddOpen(false)}
        aria-hidden="true"
      />
      <form
        onSubmit={handleConfirm}
        role="dialog"
        aria-label="Smart Quick Add"
        className="relative z-10 w-full max-w-lg rounded-2xl border border-cyan-500/40 bg-[var(--bg-surface)] p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
              Captura Rápida
            </span>
            <h2 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
              <Zap className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              Smart Quick Add
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setQuickAddOpen(false)}
            aria-label="Fechar"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <input
          ref={inputRef}
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder='Ex: "almoço 35 vr" ou "aporte 500 reserva"...'
          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-cyan-500 focus:outline-none"
        />

        <div className="flex flex-wrap gap-1.5">
          {examples.map(({ text: ex }) => (
            <button
              key={ex}
              type="button"
              onClick={() => setText(ex)}
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:border-cyan-500/40 hover:text-cyan-600 dark:hover:text-cyan-300"
            >
              {ex}
            </button>
          ))}
        </div>

        {lockedFeature && <UpgradeNotice feature={lockedFeature} compact />}

        {suggestion && (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs space-y-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Sugestão detectada
            </span>

            {suggestion.kind === 'EXPENSE' && (
              <p className="text-[var(--text-primary)]">
                <strong className="text-rose-600 dark:text-rose-400">Saída</strong> ·{' '}
                {suggestion.description} ·{' '}
                <strong className="font-mono">{formatBRL(suggestion.amount)}</strong>{' '}
                · {suggestion.category} · {suggestion.paymentMethod}
              </p>
            )}

            {suggestion.kind === 'INCOME' && (
              <p className="text-[var(--text-primary)]">
                <strong className="text-emerald-600 dark:text-emerald-400">Entrada</strong> ·{' '}
                {suggestion.description} ·{' '}
                <strong className="font-mono">{formatBRL(suggestion.amount)}</strong>{' '}
                · {suggestion.category} · {suggestion.paymentMethod}
              </p>
            )}

            {suggestion.kind === 'GOAL_MOVEMENT' && (
              <p className="text-[var(--text-primary)]">
                <strong className="text-cyan-600 dark:text-cyan-400">
                  {suggestion.movementType}
                </strong>{' '}
                em <strong>{suggestion.goalName}</strong> ·{' '}
                <strong className="font-mono">{formatBRL(suggestion.amount)}</strong>{' '}
                · {suggestion.paymentMethod}
              </p>
            )}

            {suggestion.kind === 'ROUTINE_TASK' && (
              <p className="text-[var(--text-primary)]">
                <strong className="text-amber-600 dark:text-amber-400">
                  Rotina (Weekly Task)
                </strong>{' '}
                · {suggestion.title} · {suggestion.category}
              </p>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setQuickAddOpen(false)}
            className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!suggestion}
            className="rounded-lg bg-cyan-600 dark:bg-cyan-500 px-4 py-1.5 text-xs font-semibold text-white dark:text-slate-950 hover:bg-cyan-500 dark:hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Confirmar
          </button>
        </div>
      </form>
    </div>
  );
}
