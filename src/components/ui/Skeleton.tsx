import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export interface SkeletonProps extends HTMLAttributes<HTMLDivElement> {
  rounded?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full';
}

const ROUNDED_MAP: Record<NonNullable<SkeletonProps['rounded']>, string> = {
  sm: 'rounded-sm',
  md: 'rounded-md',
  lg: 'rounded-lg',
  xl: 'rounded-xl',
  '2xl': 'rounded-2xl',
  full: 'rounded-full',
};

/** Bloco skeleton com shimmer suave e suporte automático a Light/Dark e reduced-motion. */
export function Skeleton({
  className,
  rounded = 'lg',
  ...props
}: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn('lifin-skeleton', ROUNDED_MAP[rounded], className)}
      {...props}
    />
  );
}

export function SkeletonKpiCard({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] space-y-3',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <Skeleton className="h-3.5 w-24" rounded="md" />
        <Skeleton className="h-6 w-6" rounded="lg" />
      </div>
      <Skeleton className="h-7 w-32" rounded="lg" />
      <Skeleton className="h-3 w-40 max-w-full" rounded="md" />
    </div>
  );
}

export function SkeletonChartCard({
  heightClass = 'h-56',
  className,
}: {
  heightClass?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] space-y-4',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-4 w-40" rounded="md" />
          <Skeleton className="h-3 w-56 max-w-full" rounded="md" />
        </div>
        <Skeleton className="h-7 w-20" rounded="lg" />
      </div>
      <Skeleton className={cn('w-full', heightClass)} rounded="xl" />
    </div>
  );
}

export function SkeletonTableCard({ rows = 5 }: { rows?: number }) {
  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
        <div className="space-y-2">
          <Skeleton className="h-4 w-44" rounded="md" />
          <Skeleton className="h-3 w-64 max-w-full" rounded="md" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-28" rounded="xl" />
          <Skeleton className="h-9 w-28" rounded="xl" />
        </div>
      </div>
      <div className="divide-y divide-[var(--border-subtle)] px-5 py-2">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center justify-between gap-4 py-3.5">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <Skeleton className="h-8 w-8 shrink-0" rounded="xl" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-40 max-w-[70%]" rounded="md" />
                <Skeleton className="h-3 w-24" rounded="md" />
              </div>
            </div>
            <Skeleton className="hidden h-5 w-16 sm:block" rounded="full" />
            <Skeleton className="h-4 w-20 shrink-0" rounded="md" />
          </div>
        ))}
      </div>
    </div>
  );
}
