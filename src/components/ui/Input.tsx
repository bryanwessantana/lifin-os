import type { InputHTMLAttributes } from 'react';
import { forwardRef } from 'react';
import { cn } from '@/lib/cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  inputSize?: 'sm' | 'md';
  hasError?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { inputSize = 'md', hasError = false, className, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      aria-invalid={hasError || undefined}
      className={cn(
        'w-full rounded-xl border bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg-app)]',
        'disabled:cursor-not-allowed disabled:opacity-50 read-only:bg-[var(--bg-elevated)] read-only:text-[var(--text-muted)]',
        hasError
          ? 'border-rose-500/60 focus-visible:ring-rose-500/50'
          : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)] focus:border-[var(--brand-primary)]',
        inputSize === 'sm' ? 'h-9 px-3 text-base md:text-xs' : 'h-10 px-3.5 text-base md:text-sm',
        className,
      )}
      {...props}
    />
  );
});
