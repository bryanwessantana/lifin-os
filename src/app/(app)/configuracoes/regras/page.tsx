'use client';

import { useLifeOs } from '@/context/LifeOsContext';

const WEIGHT_PRESETS = [
  { label: '50% / 50%', weekly: 50, daily: 50 },
  { label: '60% / 40%', weekly: 60, daily: 40 },
  { label: '70% / 30%', weekly: 70, daily: 30 },
  { label: '40% / 60%', weekly: 40, daily: 60 },
];

export default function ConfiguracoesRegrasPage() {
  const { performancePrefs, updatePerformancePrefs, resetPerformance } =
    useLifeOs();

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs space-y-5 animate-fade-in">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-base font-semibold text-[var(--text-primary)]">
            Regras de Rotina &amp; Finanças
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Parâmetros usados nos cálculos de aderência, Coach local e metas mensais.
          </p>
        </div>

        <button
          type="button"
          onClick={resetPerformance}
          className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          Restaurar padrão
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <label className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 space-y-1.5">
          <span className="block text-xs font-medium text-[var(--text-primary)]">
            Meta de Constância Semanal (%)
          </span>
          <input
            type="number"
            min="10"
            max="100"
            value={performancePrefs.consistencyTargetPercent}
            onChange={(e) =>
              updatePerformancePrefs({
                consistencyTargetPercent: Math.min(
                  100,
                  Math.max(10, Number(e.target.value) || 85),
                ),
              })
            }
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
          />
        </label>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 space-y-1.5">
          <span className="block text-xs font-medium text-[var(--text-primary)]">
            Pesos Padrão (Weekly / Daily)
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {WEIGHT_PRESETS.map((preset) => {
              const active =
                performancePrefs.weeklyWeight === preset.weekly &&
                performancePrefs.dailyWeight === preset.daily;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    updatePerformancePrefs({
                      weeklyWeight: preset.weekly,
                      dailyWeight: preset.daily,
                    })
                  }
                  className={`rounded-md px-2 py-1.5 text-[11px] font-medium ${
                    active
                      ? 'bg-cyan-600 dark:bg-cyan-500 text-white dark:text-slate-950'
                      : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <label className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 space-y-1.5">
          <span className="block text-xs font-medium text-[var(--text-primary)]">
            Meta de Sobra Mensal (R$)
          </span>
          <input
            type="number"
            min="0"
            step="50"
            value={performancePrefs.monthlySavingsTarget}
            onChange={(e) =>
              updatePerformancePrefs({
                monthlySavingsTarget: Math.max(0, Number(e.target.value) || 0),
              })
            }
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
          />
        </label>
      </div>
    </section>
  );
}
