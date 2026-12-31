import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type StatTone = 'neutral' | 'cyan' | 'emerald' | 'amber' | 'rose' | 'violet';

const ICON_TONES: Record<StatTone, string> = {
  neutral: 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
  cyan: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
  emerald: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  amber: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  rose: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
  violet: 'bg-violet-500/10 text-violet-700 dark:text-violet-300',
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
  /** Destaque principal de bento grid (alto contraste editorial, sem excesso de neon). */
  featured?: boolean;
  /** Caixinha menor, para indicadores de apoio. */
  compact?: boolean;
  /** 0–100: exibe barra de progresso. */
  progress?: number;
  /** Segmentos empilhados (ex.: fixos/variáveis/metas). */
  segments?: Array<{ label: string; percent: number; tone: StatTone }>;
  className?: string;
}

export function StatTile({
  label,
  value,
  icon,
  hint,
  tone = 'neutral',
  featured = false,
  compact = false,
  progress,
  segments,
  className,
}: StatTileProps) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col justify-between border transition-colors',
        compact ? 'gap-1.5 rounded-xl p-3' : 'gap-2.5 rounded-2xl p-[var(--space-card)]',
        featured
          ? 'border-[#111827] bg-[#111827] text-white shadow-[var(--shadow-elevated)] dark:border-[var(--border-strong)] dark:bg-[#1c212c]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={cn(
            'truncate text-xs font-medium tracking-tight',
            featured ? 'text-slate-300' : 'text-[var(--text-muted)]',
          )}
        >
          {label}
        </span>
        {icon && (
          <span
            className={cn(
              'flex shrink-0 items-center justify-center',
              compact
                ? 'h-6 w-6 rounded-lg [&_svg]:h-3.5 [&_svg]:w-3.5'
                : 'h-8 w-8 rounded-xl [&_svg]:h-4 [&_svg]:w-4',
              featured ? 'bg-white/10 text-white' : ICON_TONES[tone],
            )}
          >
            {icon}
          </span>
        )}
      </div>

      <div
        className={cn(
          'truncate font-semibold tracking-tight tabular-nums',
          featured ? 'text-white' : 'text-[var(--text-primary)]',
          compact ? 'text-base sm:text-lg' : featured ? 'text-3xl sm:text-[32px]' : 'text-2xl',
        )}
      >
        {value}
      </div>

      {typeof progress === 'number' && (
        <div
          className={cn(
            'h-1.5 w-full overflow-hidden rounded-full',
            featured ? 'bg-white/15' : 'bg-[var(--bg-subtle)]',
          )}
          role="progressbar"
          aria-valuenow={Math.round(progress)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={label}
        >
          <div
            className={cn(
              'h-full rounded-full transition-all',
              featured ? 'bg-emerald-400' : BAR_TONES[tone],
            )}
            style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
          />
        </div>
      )}

      {segments && (
        <div
          className="flex h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]"
          aria-hidden="true"
        >
          {segments.map((seg) => (
            <div
              key={seg.label}
              className={BAR_TONES[seg.tone]}
              style={{ width: `${Math.max(0, seg.percent)}%` }}
              title={`${seg.label}: ${seg.percent}%`}
            />
          ))}
        </div>
      )}

      {hint && (
        <p
          className={cn(
            'leading-snug tabular-nums',
            compact ? 'text-[11px]' : 'text-xs',
            featured ? 'text-slate-300' : 'text-[var(--text-muted)]',
          )}
        >
          {hint}
        </p>
      )}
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
export function MetricsPanel({
  title,
  description,
  icon,
  actions,
  children,
  columns = 3,
  className,
}: MetricsPanelProps) {
  return (
    <section aria-label={title} className={cn('space-y-3.5', className)}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="flex items-center gap-2">
          {icon && (
            <span className="text-[var(--text-muted)] [&_svg]:h-4 [&_svg]:w-4">{icon}</span>
          )}
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {title}
          </h2>
          {description && (
            <span className="hidden text-xs text-[var(--text-muted)] sm:inline">
              · {description}
            </span>
          )}
        </div>
        {actions}
      </div>
      <div
        className={cn(
          'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:gap-5',
          columns === 3 && 'lg:grid-cols-3',
        )}
      >
        {children}
      </div>
    </section>
  );
}
