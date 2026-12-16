import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Container padrão das rotas: margens progressivas e largura máxima
 * que cresce em monitores grandes sem esticar demais o conteúdo.
 */
export function PageContainer({
  className,
  size = 'wide',
  ...props
}: HTMLAttributes<HTMLElement> & { size?: 'wide' | 'narrow' }) {
  return (
    <main
      className={cn(
        'mx-auto w-full space-y-5 px-4 py-5 sm:space-y-6 sm:px-6 sm:py-6 lg:px-8 2xl:px-10 animate-fade-in',
        size === 'wide'
          ? 'max-w-7xl 2xl:max-w-[1440px] min-[1800px]:max-w-[1680px]'
          : 'max-w-5xl 2xl:max-w-6xl',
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
      <div className="flex min-w-0 items-center gap-3">
        {icon && (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-600 ring-1 ring-cyan-500/20 dark:text-cyan-300 [&_svg]:h-5 [&_svg]:w-5">
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold tracking-tight text-[var(--text-primary)] sm:text-xl">{title}</h1>
          {description && <p className="text-xs text-[var(--text-secondary)] sm:text-sm">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
