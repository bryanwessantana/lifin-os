export default function LoginLoading() {
  return (
    <div className="w-full max-w-md animate-pulse space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8">
      <div className="mx-auto h-12 w-12 rounded-2xl bg-[var(--bg-subtle)]" />
      <div className="mx-auto h-5 w-2/3 rounded bg-[var(--bg-subtle)]" />
      {[1, 2, 3].map((i) => (
        <div key={i} className="h-12 rounded-xl bg-[var(--bg-elevated)]" />
      ))}
    </div>
  );
}
