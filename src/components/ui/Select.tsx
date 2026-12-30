import { ChevronDown } from 'lucide-react';
import type { SelectHTMLAttributes } from 'react';
import { forwardRef } from 'react';
import { cn } from '@/lib/cn';

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  selectSize?: 'sm' | 'md';
  hasError?: boolean;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { selectSize = 'md', hasError = false, className, children, ...props },
  ref,
) {
  return (
    <div className="relative w-full">
      <select
        ref={ref}
        aria-invalid={hasError || undefined}
        className={cn(
          'w-full appearance-none rounded-xl border bg-[var(--bg-surface)] pr-9 text-[var(--text-primary)] transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg-app)]',
          'disabled:cursor-not-allowed disabled:opacity-50',
          hasError
            ? 'border-rose-500/60 focus-visible:ring-rose-500/50'
            : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)] focus:border-[var(--brand-primary)]',
          selectSize === 'sm' ? 'h-9 pl-3 text-base md:text-xs' : 'h-10 pl-3.5 text-base md:text-sm',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
        aria-hidden="true"
      />
    </div>
  );
});
