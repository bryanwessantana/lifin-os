'use client';

import { ChevronDown, Lightbulb } from 'lucide-react';
import { useState } from 'react';
import { useLifeOs } from '@/context/LifeOsContext';
import type { CoachInsight, CoachInsightSeverity } from '@/lib/coachInsights';
import { t, type I18nKey } from '@/lib/i18n';
import { useClientValue } from '@/lib/useClientValue';

const COACH_OPEN_STORAGE_KEY = 'lifin-os:ui:coach-open:v1';

const MODULE_I18N_KEYS: Record<CoachInsight['module'], I18nKey> = {
  FINANCE: 'coach.module.FINANCE',
  ROUTINE: 'coach.module.ROUTINE',
  GOALS: 'coach.module.GOALS',
};

const SEVERITY_STYLES: Record<CoachInsightSeverity, string> = {
  success:
    'bg-emerald-500/8 text-emerald-900 dark:text-emerald-200',
  warning:
    'bg-amber-500/8 text-amber-900 dark:text-amber-200',
  critical:
    'bg-rose-500/8 text-rose-900 dark:text-rose-200',
  info: 'bg-cyan-500/8 text-cyan-900 dark:text-cyan-200',
};

const SEVERITY_BADGE: Record<CoachInsightSeverity, string> = {
  success: 'text-emerald-700 dark:text-emerald-400',
  warning: 'text-amber-700 dark:text-amber-400',
  critical: 'text-rose-700 dark:text-rose-400',
  info: 'text-cyan-700 dark:text-cyan-400',
};

export function CoachInsightsCard({ insights }: { insights: CoachInsight[] }) {
  const { accountProfile } = useLifeOs();
  const lang = accountProfile.language;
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
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] sm:p-6">
      <button
        type="button"
        onClick={toggleOpen}
        aria-expanded={isOpen}
        className="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
      >
        <h2 className="flex items-center gap-2 text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
          <Lightbulb className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          {lang === 'en' ? 'Local Rules Coach' : 'Coach de Regras Locais'}
        </h2>
        <span className="flex items-center gap-2">
          <span className="rounded-full bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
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
        <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {insights.map((ins) => (
            <div
              key={ins.id}
              className={`rounded-xl p-4 ${SEVERITY_STYLES[ins.severity]}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">{ins.title}</span>
                <span
                  className={`text-[10px] font-semibold uppercase tracking-wider ${SEVERITY_BADGE[ins.severity]}`}
                >
                  {t(lang, MODULE_I18N_KEYS[ins.module])}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed opacity-90">
                {ins.message}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
