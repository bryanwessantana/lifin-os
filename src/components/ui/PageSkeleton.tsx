export function PageSkeleton() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 2xl:max-w-[1440px] 2xl:px-10 min-[1800px]:max-w-[1680px] animate-pulse">
      <div className="h-14 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-28 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]" />
        ))}
      </div>
      <div className="h-64 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]" />
    </div>
  );
}
