'use client';

import { ChevronDown, Lightbulb } from 'lucide-react';
import { useState } from 'react';
import type { CoachInsight, CoachInsightSeverity } from '@/lib/coachInsights';
import { useClientValue } from '@/lib/useClientValue';

const COACH_OPEN_STORAGE_KEY = 'lifin-os:ui:coach-open:v1';

const SEVERITY_STYLES: Record<CoachInsightSeverity, string> = {
  success:
    'border-emerald-500/30 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200',
  warning:
    'border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200',
  critical:
    'border-rose-500/30 bg-rose-500/10 text-rose-900 dark:text-rose-200',
  info: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-900 dark:text-cyan-200',
};

const SEVERITY_BADGE: Record<CoachInsightSeverity, string> = {
  success: 'text-emerald-700 dark:text-emerald-400',
  warning: 'text-amber-700 dark:text-amber-400',
  critical: 'text-rose-700 dark:text-rose-400',
  info: 'text-cyan-700 dark:text-cyan-400',
};

export function CoachInsightsCard({ insights }: { insights: CoachInsight[] }) {
  const storedOpen = useClientValue(
    () => window.localStorage.getItem(COACH_OPEN_STORAGE_KEY) !== 'false',
    true,
  );
  const [overrideOpen, setOverrideOpen] = useState<boolean | null>(null);
  const isOpen = overrideOpen ?? storedOpen;

  if (insights.length === 0) return null;

  const toggleOpen = () => {
    const next = !isOpen;
    setOverrideOpen(next);
    try {
      window.localStorage.setItem(COACH_OPEN_STORAGE_KEY, String(next));
    } catch {
      // ignore
    }
  };

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-xs">
      <button
        type="button"
        onClick={toggleOpen}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <Lightbulb className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
          Coach de Regras Locais
        </h2>
        <span className="flex items-center gap-2">
          <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[11px] tabular-nums text-[var(--text-muted)]">
            {insights.length} {insights.length === 1 ? 'insight' : 'insights'}
          </span>
          <ChevronDown
            className={`h-4 w-4 text-[var(--text-muted)] transition-transform duration-200 ${
              isOpen ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </span>
      </button>

      {isOpen && (
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          {insights.map((ins) => (
            <div
              key={ins.id}
              className={`rounded-xl border p-3.5 ${SEVERITY_STYLES[ins.severity]}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">{ins.title}</span>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider ${SEVERITY_BADGE[ins.severity]}`}
                >
                  {ins.module}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed opacity-90">
                {ins.message}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
