import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-3 px-6 py-10 text-center', className)}>
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--bg-elevated)] text-[var(--text-muted)] ring-1 ring-[var(--border-subtle)] [&_svg]:h-5 [&_svg]:w-5">
        {icon}
      </span>
      <div className="space-y-1">
        <p className="text-sm font-semibold text-[var(--text-primary)]">{title}</p>
        {description && <p className="mx-auto max-w-sm text-xs leading-relaxed text-[var(--text-secondary)]">{description}</p>}
      </div>
      {action}
    </div>
  );
}
