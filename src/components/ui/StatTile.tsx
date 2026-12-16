import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type StatTone = 'neutral' | 'cyan' | 'emerald' | 'amber' | 'rose' | 'violet';

const ICON_TONES: Record<StatTone, string> = {
  neutral: 'bg-[var(--bg-subtle)]/70 text-[var(--text-secondary)]',
  cyan: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-300',
  emerald: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300',
  amber: 'bg-amber-500/10 text-amber-600 dark:text-amber-300',
  rose: 'bg-rose-500/10 text-rose-600 dark:text-rose-300',
  violet: 'bg-violet-500/10 text-violet-600 dark:text-violet-300',
};

const BAR_TONES: Record<StatTone, string> = {
  neutral: 'bg-slate-400',
  cyan: 'bg-cyan-500',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  violet: 'bg-violet-500',
};

export interface StatTileProps {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  hint?: ReactNode;
  tone?: StatTone;
  /** 0–100: exibe barra de progresso. */
  progress?: number;
  /** Segmentos empilhados (ex.: fixos/variáveis/metas). */
  segments?: Array<{ label: string; percent: number; tone: StatTone }>;
  className?: string;
}

export function StatTile({ label, value, icon, hint, tone = 'neutral', progress, segments, className }: StatTileProps) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 sm:p-4',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">{label}</span>
        {icon && (
          <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-lg [&_svg]:h-3.5 [&_svg]:w-3.5', ICON_TONES[tone])}>
            {icon}
          </span>
        )}
      </div>
      <div className="truncate text-xl font-semibold tracking-tight text-[var(--text-primary)] tabular-nums sm:text-2xl">
        {value}
      </div>
      {typeof progress === 'number' && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
          <div className={cn('h-full rounded-full transition-all', BAR_TONES[tone])} style={{ width: `${Math.min(100, Math.max(0, progress))}%` }} />
        </div>
      )}
      {segments && (
        <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]" aria-hidden="true">
          {segments.map((seg) => (
            <div key={seg.label} className={BAR_TONES[seg.tone]} style={{ width: `${Math.max(0, seg.percent)}%` }} title={`${seg.label}: ${seg.percent}%`} />
          ))}
        </div>
      )}
      {hint && <p className="text-[11px] leading-snug text-[var(--text-secondary)] tabular-nums">{hint}</p>}
    </div>
  );
}

interface MetricsPanelProps {
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  columns?: 2 | 3;
  className?: string;
}

/** Faixa de métricas contextual de cada rota (grid responsivo até ultrawide). */
export function MetricsPanel({ title, description, icon, actions, children, columns = 3, className }: MetricsPanelProps) {
  return (
    <section aria-label={title} className={cn('space-y-3', className)}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="flex items-center gap-2">
          {icon && <span className="text-cyan-600 dark:text-cyan-400 [&_svg]:h-4 [&_svg]:w-4">{icon}</span>}
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">{title}</h2>
          {description && <span className="hidden text-xs text-[var(--text-muted)] sm:inline">· {description}</span>}
        </div>
        {actions}
      </div>
      <div
        className={cn(
          'grid grid-cols-1 gap-3 sm:grid-cols-2',
          columns === 3 && 'lg:grid-cols-3',
        )}
      >
        {children}
      </div>
    </section>
  );
}
