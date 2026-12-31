'use client';

import { Loader2, Mic, Square, X, Zap } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { UpgradeNotice } from '@/components/plans/FeatureGate';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import { getCurrentMonthKey, getTodayInTimezone } from '@/lib/dateUtils';
import {
  SUGGESTED_COST_CENTERS,
  encodeCostCenterNote,
} from '@/lib/costCenters';
import { formatBRL } from '@/lib/format';
import { createLocalId } from '@/lib/ids';
import { encodeCustomPaymentNote } from '@/lib/paymentMethods';
import type { FeatureId } from '@/lib/plans';
import { parseQuickAddInput, type QuickAddSuggestion } from '@/lib/quickAddParser';
import { useAnimatedPresence } from '@/lib/useAnimatedPresence';
import { useAudioRecorder } from '@/lib/useAudioRecorder';
import type { AppLanguage } from '@/types/settings';

const EXAMPLES_BY_LANG: Record<
  AppLanguage,
  Array<{ text: string; feature: FeatureId }>
> = {
  'pt-BR': [
    { text: 'Almoço 35 VR', feature: 'finance' },
    { text: 'Aporte 500 reserva', feature: 'goals' },
    { text: 'Freela 900 Pix', feature: 'finance' },
    { text: 'Ler 20min', feature: 'routine' },
    { text: 'Treino academia', feature: 'routine' },
  ],
  en: [
    { text: 'Lunch 35 VR', feature: 'finance' },
    { text: 'Deposit 500 reserve', feature: 'goals' },
    { text: 'Freelance 900 Pix', feature: 'finance' },
    { text: 'Read 20min', feature: 'routine' },
    { text: 'Gym workout', feature: 'routine' },
  ],
};

const SUGGESTION_FEATURES: Record<QuickAddSuggestion['kind'], FeatureId> = {
  EXPENSE: 'finance',
  INCOME: 'finance',
  GOAL_MOVEMENT: 'goals',
  ROUTINE_TASK: 'routine',
};

export function SmartQuickAddModal() {
  const { isQuickAddOpen } = useLifeOs();
  const { shouldRender, isVisible } = useAnimatedPresence(isQuickAddOpen, 190);
  if (!shouldRender || typeof document === 'undefined') return null;
  return createPortal(<SmartQuickAddDialog isVisible={isVisible} />, document.body);
}

function SmartQuickAddDialog({ isVisible }: { isVisible: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);

  const [text, setText] = useState('');
  const [costCenter, setCostCenter] = useState('');
  const [customCategoryOverride, setCustomCategoryOverride] = useState('');
  const [saveCustomCategory, setSaveCustomCategory] = useState(false);
  const [customPaymentOverride, setCustomPaymentOverride] = useState('');
  const [saveCustomPayment, setSaveCustomPayment] = useState(false);

  const {
    setQuickAddOpen,
    financeData,
    routineData,
    performancePrefs,
    updatePerformancePrefs,
    activeWorkspace,
    selectedMonthKey,
    accountProfile,
    addTransaction,
    addGoalMovement,
    addWeeklyTask,
    toggleHabitDay,
    entitlements,
  } = useLifeOs();

  const lang: AppLanguage = accountProfile.language === 'en' ? 'en' : 'pt-BR';
  const isEn = lang === 'en';
  const isBusinessWorkspace = activeWorkspace.type === 'business';

  const audioRecorder = useAudioRecorder({
    language: lang,
    onTranscript: (spoken) => {
      setText((prev) => {
        const base = prev.trim();
        return base ? `${base} ${spoken}` : spoken;
      });
      inputRef.current?.focus();
    },
  });

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => {
      window.clearTimeout(t);
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const parsed = parseQuickAddInput(
    text,
    financeData.goals,
    routineData.dailyTasks,
    performancePrefs.customPaymentMethods,
  );
  // Sugestões de features fora do plano viram aviso de upgrade, nunca são aplicadas
  const lockedFeature =
    parsed && !entitlements.can(SUGGESTION_FEATURES[parsed.kind])
      ? SUGGESTION_FEATURES[parsed.kind]
      : null;
  const suggestion = lockedFeature ? null : parsed;
  const examples = EXAMPLES_BY_LANG[lang].filter((ex) => entitlements.can(ex.feature));

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!suggestion) return;

    if (audioRecorder.isRecording) {
      audioRecorder.cancelRecording();
    }

    const currentMonth = getCurrentMonthKey(accountProfile.timezone);
    const txDate =
      selectedMonthKey === currentMonth
        ? getTodayInTimezone(accountProfile.timezone)
        : `${selectedMonthKey}-01`;

    const buildTxNotes = (customPm?: string) => {
      const pmNote = encodeCustomPaymentNote(customPm);
      return isBusinessWorkspace ? encodeCostCenterNote(costCenter, pmNote) : pmNote;
    };

    if (suggestion.kind === 'EXPENSE' || suggestion.kind === 'INCOME') {
      const txKind = suggestion.kind;
      const customCats = performancePrefs.customCategories ?? [];
      const customPms = performancePrefs.customPaymentMethods ?? [];

      const resolvedCategory =
        suggestion.category === 'Outros' && customCategoryOverride.trim()
          ? customCategoryOverride.trim()
          : suggestion.category;

      if (
        suggestion.category === 'Outros' &&
        customCategoryOverride.trim() &&
        saveCustomCategory &&
        !customCats.some(
          (c) =>
            c.kind === txKind &&
            c.name.toLowerCase() === resolvedCategory.toLowerCase(),
        )
      ) {
        updatePerformancePrefs({
          customCategories: [
            ...customCats,
            {
              id: createLocalId('cat'),
              name: resolvedCategory,
              kind: txKind,
              color: txKind === 'INCOME' ? '#10b981' : '#0891b2',
            },
          ],
        });
      }

      const resolvedCustomPm =
        customPaymentOverride.trim() || suggestion.customPaymentMethodName;

      if (
        customPaymentOverride.trim() &&
        saveCustomPayment &&
        !customPms.some(
          (m) => m.name.toLowerCase() === customPaymentOverride.trim().toLowerCase(),
        )
      ) {
        updatePerformancePrefs({
          customPaymentMethods: [
            ...customPms,
            {
              id: createLocalId('pm'),
              name: customPaymentOverride.trim(),
              category: suggestion.paymentMethod,
            },
          ],
        });
      }

      addTransaction({
        kind: txKind,
        description: suggestion.description,
        category: resolvedCategory,
        amount: suggestion.amount,
        paymentMethod: suggestion.paymentMethod,
        date: txDate,
        status: suggestion.status,
        isPlanned: suggestion.isPlanned,
        isFixed: false,
        notes: buildTxNotes(resolvedCustomPm),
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
      className={cn(
        'fixed inset-0 z-50 flex items-start justify-center px-3 pt-16 sm:px-4 sm:pt-20',
        !isVisible && 'pointer-events-none',
      )}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setQuickAddOpen(false);
      }}
    >
      <div
        className={cn(
          'fixed inset-0 bg-slate-950/55 backdrop-blur-sm transition-opacity duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]',
          isVisible ? 'opacity-100' : 'opacity-0',
        )}
        onClick={() => setQuickAddOpen(false)}
        aria-hidden="true"
      />
      <form
        onSubmit={handleConfirm}
        role="dialog"
        aria-modal="true"
        aria-label="Smart Quick Add"
        className={cn(
          'relative z-10 max-h-[calc(100dvh-5rem)] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-2xl',
          'transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]',
          isVisible
            ? 'translate-y-0 scale-100 opacity-100'
            : 'translate-y-2 scale-[0.97] opacity-0',
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
              {isEn ? 'Quick Capture' : 'Captura Rápida'}
            </span>
            <h2 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
              <Zap className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              Smart Quick Add
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setQuickAddOpen(false)}
            aria-label={isEn ? 'Close' : 'Fechar'}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Campo com foco único no container, botão X de limpar e microfone */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-3.5 pr-1.5 transition-colors focus-within:border-[var(--brand-primary)] focus-within:ring-2 focus-within:ring-[var(--focus-ring)]/20">
            <input
              ref={inputRef}
              type="text"
              data-no-focus-ring="true"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                isEn
                  ? 'e.g., Lunch 35 VR or Deposit 500 reserve…'
                  : 'Ex.: Almoço 35 VR ou Aporte 500 reserva…'
              }
              className="h-11 min-w-0 flex-1 border-0 bg-transparent text-base text-[var(--text-primary)] outline-none ring-0 placeholder:text-[var(--text-muted)] focus:border-0 focus:outline-none focus:ring-0 focus-visible:outline-none md:text-sm"
            />

            {text.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setText('');
                  inputRef.current?.focus();
                }}
                aria-label={isEn ? 'Clear input' : 'Limpar texto'}
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              disabled={audioRecorder.isTranscribing}
              onClick={audioRecorder.toggleRecording}
              aria-label={
                audioRecorder.isRecording
                  ? isEn
                    ? 'Stop and transcribe voice'
                    : 'Parar e transcrever voz'
                  : isEn
                    ? 'Record voice'
                    : 'Gravar fala por microfone'
              }
              title={
                audioRecorder.isRecording
                  ? isEn
                    ? 'Stop and transcribe'
                    : 'Parar e transcrever'
                  : isEn
                    ? 'Speak to fill'
                    : 'Falar para preencher'
              }
              className={cn(
                'flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors disabled:opacity-45',
                audioRecorder.isRecording
                  ? 'bg-rose-500/15 text-rose-600 animate-pulse dark:text-rose-400'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]',
              )}
            >
              {audioRecorder.isTranscribing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : audioRecorder.isRecording ? (
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              ) : (
                <Mic className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>

          {audioRecorder.isRecording && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 animate-fade-in"
            >
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" aria-hidden="true" />
                <span>{isEn ? 'Recording' : 'Gravando'}</span>
                <span className="font-mono tabular-nums">{audioRecorder.formattedDuration}</span>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={audioRecorder.stopAndTranscribe}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-rose-700"
                >
                  <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                  {isEn ? 'Stop & transcribe' : 'Parar e transcrever'}
                </button>
                <button
                  type="button"
                  onClick={audioRecorder.cancelRecording}
                  aria-label={isEn ? 'Cancel recording' : 'Cancelar gravação'}
                  className="rounded p-1 hover:bg-rose-500/15"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            </div>
          )}

          {audioRecorder.isTranscribing && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-cyan-500/25 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-800 dark:text-cyan-200 animate-fade-in"
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>{isEn ? 'Transcribing audio…' : 'Transcrevendo áudio…'}</span>
            </div>
          )}

          {audioRecorder.error && (
            <div
              role="status"
              className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-200 animate-fade-in"
            >
              <span>{audioRecorder.error}</span>
              <button
                type="button"
                onClick={audioRecorder.clearError}
                aria-label={isEn ? 'Dismiss notice' : 'Fechar aviso'}
                className="shrink-0 rounded p-0.5 hover:bg-amber-500/15"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {examples.map(({ text: ex }) => (
            <button
              key={ex}
              type="button"
              onClick={() => {
                setText(ex);
                inputRef.current?.focus();
              }}
              className="cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              {ex}
            </button>
          ))}
        </div>

        {isBusinessWorkspace && (
          <div className="space-y-1">
            <label
              htmlFor="quick-add-cc"
              className="block text-[11px] font-medium text-[var(--text-secondary)]"
            >
              {isEn ? 'Project / Cost Center (optional)' : 'Projeto / Centro de Custo (opcional)'}
            </label>
            <input
              id="quick-add-cc"
              type="text"
              list="quickadd-cost-centers"
              maxLength={60}
              value={costCenter}
              onChange={(e) => setCostCenter(e.target.value)}
              placeholder={
                isEn
                  ? 'e.g. Operations, Marketing, Client Project…'
                  : 'Ex.: Operacional, Marketing, Projeto Cliente…'
              }
              className="h-9 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--brand-primary)] focus:outline-none md:text-xs"
            />
            <datalist id="quickadd-cost-centers">
              {SUGGESTED_COST_CENTERS.map((cc) => (
                <option key={cc} value={cc} />
              ))}
            </datalist>
          </div>
        )}

        {lockedFeature && <UpgradeNotice feature={lockedFeature} compact />}

        {suggestion && (
          <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              {isEn ? 'Detected suggestion' : 'Sugestão detectada'}
            </span>

            {suggestion.kind === 'EXPENSE' && (
              <p className="text-[var(--text-primary)]">
                <strong className="text-rose-600 dark:text-rose-400">Saída</strong> ·{' '}
                {suggestion.description} ·{' '}
                <strong className="font-mono">{formatBRL(suggestion.amount)}</strong>{' '}
                · {suggestion.category} ·{' '}
                {suggestion.customPaymentMethodName ?? suggestion.paymentMethod} ·{' '}
                {suggestion.status === 'PENDENTE' ? 'Pendente' : 'Pago'}
                {isBusinessWorkspace && costCenter.trim() ? ` · ${costCenter.trim()}` : ''}
              </p>
            )}

            {suggestion.kind === 'INCOME' && (
              <p className="text-[var(--text-primary)]">
                <strong className="text-emerald-600 dark:text-emerald-400">Entrada</strong> ·{' '}
                {suggestion.description} ·{' '}
                <strong className="font-mono">{formatBRL(suggestion.amount)}</strong>{' '}
                · {suggestion.category} ·{' '}
                {suggestion.customPaymentMethodName ?? suggestion.paymentMethod} ·{' '}
                {suggestion.status === 'PENDENTE' ? 'Pendente' : 'Pago'}
                {isBusinessWorkspace && costCenter.trim() ? ` · ${costCenter.trim()}` : ''}
              </p>
            )}

            {(suggestion.kind === 'EXPENSE' || suggestion.kind === 'INCOME') && (
              <div className="mt-2.5 space-y-2 border-t border-[var(--border-subtle)] pt-2.5">
                {suggestion.category === 'Outros' && (
                  <div className="space-y-1">
                    <input
                      type="text"
                      maxLength={48}
                      value={customCategoryOverride}
                      onChange={(e) => setCustomCategoryOverride(e.target.value)}
                      placeholder={
                        isEn
                          ? 'Specify category (Other)…'
                          : 'Especificar categoria ("Outros")… Ex.: Pet, Presentes'
                      }
                      aria-label={isEn ? 'Specify other category' : 'Especificar outra categoria'}
                      className="h-8 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--brand-primary)] focus:outline-none md:text-xs"
                    />
                    {customCategoryOverride.trim() && (
                      <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                        <input
                          type="checkbox"
                          checked={saveCustomCategory}
                          onChange={(e) => setSaveCustomCategory(e.target.checked)}
                          className="h-3 w-3 rounded border-[var(--border-strong)] accent-cyan-600"
                        />
                        {isEn ? 'Save as custom category' : 'Salvar como categoria personalizada'}
                      </label>
                    )}
                  </div>
                )}

                <div className="space-y-1">
                  <input
                    type="text"
                    maxLength={48}
                    value={customPaymentOverride}
                    onChange={(e) => setCustomPaymentOverride(e.target.value)}
                    placeholder={
                      isEn
                        ? 'Custom payment method (optional)…'
                        : 'Outra forma de pagamento (opcional)… Ex.: Cartão Inter'
                    }
                    aria-label={isEn ? 'Custom payment method' : 'Outra forma de pagamento'}
                    className="h-8 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--brand-primary)] focus:outline-none md:text-xs"
                  />
                  {customPaymentOverride.trim() && (
                    <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                      <input
                        type="checkbox"
                        checked={saveCustomPayment}
                        onChange={(e) => setSaveCustomPayment(e.target.checked)}
                        className="h-3 w-3 rounded border-[var(--border-strong)] accent-cyan-600"
                      />
                      {isEn ? 'Save in preferences' : 'Salvar nas preferências'}
                    </label>
                  )}
                </div>
              </div>
            )}

            {suggestion.kind === 'GOAL_MOVEMENT' && (
              <p className="text-[var(--text-primary)]">
                <strong className="text-cyan-600 dark:text-cyan-400">
                  {suggestion.movementType}
                </strong>{' '}
                em <strong>{suggestion.goalName}</strong> ·{' '}
                <strong className="font-mono">{formatBRL(suggestion.amount)}</strong>{' '}
                · {suggestion.customPaymentMethodName ?? suggestion.paymentMethod}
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

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => setQuickAddOpen(false)}
            className="h-9 cursor-pointer rounded-xl border border-[var(--border-subtle)] px-3.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            {isEn ? 'Cancel' : 'Cancelar'}
          </button>
          <button
            type="submit"
            disabled={!suggestion}
            className="h-9 cursor-pointer rounded-xl bg-[#111827] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1f2937] disabled:cursor-not-allowed disabled:bg-[var(--bg-subtle)] disabled:text-[var(--text-muted)] dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400 dark:disabled:bg-[var(--bg-subtle)] dark:disabled:text-[var(--text-muted)]"
          >
            {isEn ? 'Confirm' : 'Confirmar'}
          </button>
        </div>
      </form>
    </div>
  );
}
