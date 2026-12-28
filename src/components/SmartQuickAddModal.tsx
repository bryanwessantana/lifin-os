'use client';

import { Mic, Square, X, Zap } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { UpgradeNotice } from '@/components/plans/FeatureGate';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import { getCurrentMonthKey, getTodayInTimezone } from '@/lib/dateUtils';
import { formatBRL } from '@/lib/format';
import type { FeatureId } from '@/lib/plans';
import { parseQuickAddInput, type QuickAddSuggestion } from '@/lib/quickAddParser';
import {
  getSpeechRecognitionCtor,
  type SpeechRecognitionLike,
} from '@/lib/speechRecognition';
import { useAnimatedPresence } from '@/lib/useAnimatedPresence';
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
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const speechBaseRef = useRef('');

  const [text, setText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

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

  const lang: AppLanguage = accountProfile.language === 'en' ? 'en' : 'pt-BR';
  const isEn = lang === 'en';

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => {
      window.clearTimeout(t);
      document.body.style.overflow = prevOverflow;
      try {
        recognitionRef.current?.abort?.();
      } catch {
        // ignore
      }
    };
  }, []);

  const parsed = parseQuickAddInput(
    text,
    financeData.goals,
    routineData.dailyTasks,
  );
  // Sugestões de features fora do plano viram aviso de upgrade, nunca são aplicadas
  const lockedFeature =
    parsed && !entitlements.can(SUGGESTION_FEATURES[parsed.kind])
      ? SUGGESTION_FEATURES[parsed.kind]
      : null;
  const suggestion = lockedFeature ? null : parsed;
  const examples = EXAMPLES_BY_LANG[lang].filter((ex) => entitlements.can(ex.feature));

  const toggleVoiceInput = () => {
    setVoiceNotice(null);

    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceNotice(
        isEn
          ? 'Voice dictation is not supported in this browser.'
          : 'Ditado por voz não suportado neste navegador.',
      );
      return;
    }

    try {
      const recognition = new Ctor();
      recognition.lang = isEn ? 'en-US' : 'pt-BR';
      recognition.continuous = false;
      recognition.interimResults = true;
      speechBaseRef.current = text.trim();

      recognition.onresult = (event) => {
        const parts: string[] = [];
        for (let i = 0; i < event.results.length; i++) {
          const transcript = event.results[i]?.[0]?.transcript;
          if (transcript) parts.push(transcript);
        }
        const spoken = parts.join(' ').trim();
        const prefix = speechBaseRef.current;
        setText(prefix ? `${prefix} ${spoken}` : spoken);
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setVoiceNotice(
            isEn
              ? 'Microphone permission denied. Allow access in your browser.'
              : 'Permissão de microfone negada. Libere o acesso no navegador.',
          );
        } else if (event.error && event.error !== 'no-speech' && event.error !== 'aborted') {
          setVoiceNotice(
            isEn
              ? 'Could not transcribe audio right now.'
              : 'Não foi possível transcrever o áudio agora.',
          );
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceNotice(
        isEn
          ? 'Could not start microphone on this device.'
          : 'Não foi possível iniciar o microfone neste dispositivo.',
      );
    }
  };

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!suggestion) return;

    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
    }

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
        status: suggestion.status,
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
        status: suggestion.status,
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
              className="h-11 min-w-0 flex-1 border-0 bg-transparent text-sm text-[var(--text-primary)] outline-none ring-0 placeholder:text-[var(--text-muted)] focus:border-0 focus:outline-none focus:ring-0 focus-visible:outline-none"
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
              onClick={toggleVoiceInput}
              aria-label={
                isListening
                  ? isEn
                    ? 'Stop voice input'
                    : 'Parar gravação de voz'
                  : isEn
                    ? 'Voice input'
                    : 'Ditar por microfone'
              }
              title={
                isListening
                  ? isEn
                    ? 'Stop recording'
                    : 'Parar gravação'
                  : isEn
                    ? 'Speak to fill'
                    : 'Falar para preencher'
              }
              className={cn(
                'flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors',
                isListening
                  ? 'bg-rose-500/15 text-rose-600 animate-pulse dark:text-rose-400'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]',
              )}
            >
              {isListening ? (
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              ) : (
                <Mic className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>

          {isListening && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 animate-fade-in"
            >
              <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" aria-hidden="true" />
              <span>{isEn ? 'Listening…' : 'Ouvindo…'}</span>
            </div>
          )}

          {voiceNotice && (
            <div
              role="status"
              className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-200 animate-fade-in"
            >
              <span>{voiceNotice}</span>
              <button
                type="button"
                onClick={() => setVoiceNotice(null)}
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
                · {suggestion.category} · {suggestion.paymentMethod} ·{' '}
                {suggestion.status === 'PENDENTE' ? 'Pendente' : 'Pago'}
              </p>
            )}

            {suggestion.kind === 'INCOME' && (
              <p className="text-[var(--text-primary)]">
                <strong className="text-emerald-600 dark:text-emerald-400">Entrada</strong> ·{' '}
                {suggestion.description} ·{' '}
                <strong className="font-mono">{formatBRL(suggestion.amount)}</strong>{' '}
                · {suggestion.category} · {suggestion.paymentMethod} ·{' '}
                {suggestion.status === 'PENDENTE' ? 'Pendente' : 'Pago'}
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
