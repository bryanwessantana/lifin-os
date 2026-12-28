'use client';

import { CheckCircle2, X } from 'lucide-react';
import { useEffect } from 'react';
import { useLifeOs } from '@/context/LifeOsContext';

/**
 * Região aria-live discreta para anunciar salvamentos, ações e desfazer (Ctrl/Cmd+Z).
 */
export function ActionLiveRegion() {
  const { lastActionNotice, clearActionNotice, canUndo, undo } = useLifeOs();

  useEffect(() => {
    if (!lastActionNotice) return;
    const timer = window.setTimeout(() => {
      clearActionNotice();
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [lastActionNotice, clearActionNotice]);

  return (
    <>
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {lastActionNotice ?? ''}
      </div>

      {lastActionNotice && (
        <div
          role="status"
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-4 right-4 z-40 flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] shadow-lg animate-fade-in sm:left-auto sm:max-w-sm md:bottom-6 md:right-6"
        >
          <CheckCircle2
            className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
            aria-hidden="true"
          />
          <span className="min-w-0 flex-1 truncate">{lastActionNotice}</span>
          {canUndo && !lastActionNotice.startsWith('Ação desfeita:') && (
            <button
              type="button"
              onClick={undo}
              className="shrink-0 font-semibold text-cyan-600 hover:underline dark:text-cyan-400"
            >
              Desfazer
            </button>
          )}
          <button
            type="button"
            onClick={clearActionNotice}
            aria-label="Fechar aviso"
            className="shrink-0 rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
