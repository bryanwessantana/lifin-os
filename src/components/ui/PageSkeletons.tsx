import { PageContainer } from '@/components/ui/PageContainer';
import {
  Skeleton,
  SkeletonChartCard,
  SkeletonKpiCard,
  SkeletonTableCard,
} from '@/components/ui/Skeleton';

function ToolbarSkeleton() {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3.5 shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:justify-between">
      <Skeleton className="h-6 w-44" rounded="lg" />
      <div className="flex flex-wrap items-center gap-2">
        <Skeleton className="h-9 w-24" rounded="xl" />
        <Skeleton className="h-9 w-36" rounded="xl" />
        <Skeleton className="h-9 w-24" rounded="xl" />
      </div>
    </div>
  );
}

/** Skeleton espelhando o Bento Grid da Visão Geral (`/`). */
export function OverviewPageSkeleton() {
  return (
    <PageContainer role="status" aria-label="Carregando Visão Geral">
      <ToolbarSkeleton />
      <div className="grid grid-cols-1 gap-[var(--space-grid-gap)] sm:grid-cols-2 xl:grid-cols-4">
        <SkeletonKpiCard className="sm:col-span-2 xl:col-span-1" />
        <SkeletonKpiCard />
        <SkeletonKpiCard />
        <SkeletonKpiCard />
      </div>
      <div className="grid grid-cols-1 gap-[var(--space-grid-gap)] xl:grid-cols-2">
        <SkeletonChartCard />
        <SkeletonChartCard />
      </div>
      <SkeletonTableCard rows={5} />
    </PageContainer>
  );
}

/** Skeleton espelhando a tela de Financeiro (`/finances`). */
export function FinancePageSkeleton() {
  return (
    <PageContainer role="status" aria-label="Carregando Financeiro">
      <ToolbarSkeleton />
      <div className="grid grid-cols-1 gap-[var(--space-grid-gap)] sm:grid-cols-2 xl:grid-cols-4">
        <SkeletonKpiCard />
        <SkeletonKpiCard />
        <SkeletonKpiCard />
        <SkeletonKpiCard />
      </div>
      <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-3 w-20" rounded="md" />
            <Skeleton className="h-5 w-24" rounded="md" />
          </div>
        ))}
      </div>
      <SkeletonTableCard rows={6} />
    </PageContainer>
  );
}

/** Skeleton espelhando a tela de Rotina (`/routine`). */
export function RoutinePageSkeleton() {
  return (
    <PageContainer role="status" aria-label="Carregando Rotina">
      <ToolbarSkeleton />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <SkeletonKpiCard />
        <SkeletonKpiCard />
        <SkeletonKpiCard />
      </div>
      <div className="grid grid-cols-1 gap-[var(--space-grid-gap)] xl:grid-cols-2">
        <SkeletonTableCard rows={4} />
        <SkeletonTableCard rows={4} />
      </div>
      <SkeletonChartCard heightClass="h-72" />
    </PageContainer>
  );
}

/** Skeleton espelhando a tela de Performance (`/performance`). */
export function PerformancePageSkeleton() {
  return (
    <PageContainer role="status" aria-label="Carregando Performance">
      <ToolbarSkeleton />
      <div className="grid grid-cols-1 gap-[var(--space-grid-gap)] sm:grid-cols-2 xl:grid-cols-4">
        <SkeletonKpiCard />
        <SkeletonKpiCard />
        <SkeletonKpiCard />
        <SkeletonKpiCard />
      </div>
      <SkeletonChartCard heightClass="h-44" />
      <SkeletonTableCard rows={5} />
    </PageContainer>
  );
}

/** Skeleton espelhando o chat em tela cheia minimalista (`/assistant`). */
export function AssistantPageSkeleton() {
  return (
    <div
      role="status"
      aria-label="Carregando Assistente IA"
      className="flex h-[calc(100dvh-4rem-4.25rem-env(safe-area-inset-bottom))] w-full overflow-hidden md:h-[calc(100dvh-4rem)]"
    >
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 lg:flex xl:w-72 space-y-4">
        <Skeleton className="h-4 w-24" rounded="md" />
        <Skeleton className="h-10 w-full" rounded="xl" />
        <div className="space-y-2 pt-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full" rounded="xl" />
          ))}
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col bg-[var(--bg-app)]">
        <div className="flex h-12 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 sm:px-6 lg:px-8">
          <Skeleton className="h-6 w-36" rounded="full" />
          <Skeleton className="h-8 w-8" rounded="xl" />
        </div>
        <div className="flex flex-1 items-center justify-center px-4 py-8">
          <div className="w-full max-w-md space-y-4 text-center">
            <Skeleton className="mx-auto h-12 w-12" rounded="2xl" />
            <Skeleton className="mx-auto h-6 w-48" rounded="lg" />
            <div className="grid grid-cols-2 gap-2.5 pt-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-11 w-full" rounded="2xl" />
              ))}
            </div>
          </div>
        </div>
        <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-3 sm:px-6 lg:px-8">
          <Skeleton className="mx-auto h-13 max-w-3xl" rounded="2xl" />
        </div>
      </div>
    </div>
  );
}

/** Skeleton espelhando a área de conteúdo de `/settings/*`. */
export function SettingsSectionSkeleton() {
  return (
    <div role="status" aria-label="Carregando Configurações" className="space-y-[var(--space-stack)]">
      {Array.from({ length: 2 }).map((_, cardIdx) => (
        <div
          key={cardIdx}
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] overflow-hidden"
        >
          <div className="border-b border-[var(--border-subtle)] px-5 py-4 space-y-2">
            <Skeleton className="h-4 w-44" rounded="md" />
            <Skeleton className="h-3 w-72 max-w-full" rounded="md" />
          </div>
          <div className="divide-y divide-[var(--border-subtle)] px-5">
            {Array.from({ length: 3 }).map((_, rowIdx) => (
              <div
                key={rowIdx}
                className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1.5">
                  <Skeleton className="h-3.5 w-32" rounded="md" />
                  <Skeleton className="h-3 w-52 max-w-full" rounded="md" />
                </div>
                <Skeleton className="h-10 w-full sm:w-64" rounded="xl" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
