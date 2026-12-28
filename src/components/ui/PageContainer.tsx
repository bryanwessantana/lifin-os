import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Container full-width do workspace: ocupa 100% da área útil entre a sidebar
 * e a borda direita com padding lateral consistente e espaçamento adaptável à densidade.
 */
export function PageContainer({
  className,
  size: _size = 'wide',
  ...props
}: HTMLAttributes<HTMLElement> & { size?: 'wide' | 'narrow' }) {
  void _size;
  return (
    <main
      className={cn(
        'min-w-0 w-full space-y-[var(--space-stack)] px-4 py-[var(--space-page-y)] sm:px-6 lg:px-8 animate-fade-in',
        className,
      )}
      {...props}
    />
  );
}

interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
}

export function PageHeader({ title, description, icon, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-3.5">
        {icon && (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] shadow-[var(--shadow-card)] [&_svg]:h-5 [&_svg]:w-5">
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-2xl">
            {title}
          </h1>
          {description && (
            <p className="mt-0.5 text-xs text-[var(--text-muted)] sm:text-sm">{description}</p>
          )}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
