import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export type BadgeTone = 'neutral' | 'cyan' | 'emerald' | 'amber' | 'rose' | 'violet';

const TONES: Record<BadgeTone, string> = {
  neutral: 'bg-[var(--bg-subtle)]/70 text-[var(--text-secondary)] ring-[var(--border-subtle)]',
  cyan: 'bg-cyan-500/10 text-cyan-700 ring-cyan-500/25 dark:text-cyan-300',
  emerald: 'bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 dark:text-emerald-300',
  amber: 'bg-amber-500/10 text-amber-700 ring-amber-500/25 dark:text-amber-300',
  rose: 'bg-rose-500/10 text-rose-700 ring-rose-500/25 dark:text-rose-300',
  violet: 'bg-violet-500/10 text-violet-700 ring-violet-500/25 dark:text-violet-300',
};

export function Badge({
  tone = 'neutral',
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ring-inset [&_svg]:h-3 [&_svg]:w-3',
        TONES[tone],
        className,
      )}
      {...props}
    />
  );
}
