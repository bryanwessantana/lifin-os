'use client';

import { formatBRL, formatPercent } from '@/lib/format';
import type { AnnualMonthPoint } from '@/lib/calculations';
import type { MonthKey } from '@/types/finance';

export interface ChartDatum {
  label: string;
  value: number;
  percent: number;
  color: string;
}

interface DonutChartProps {
  items: ChartDatum[];
  centerLabel: string;
  centerValue: string;
}

export function DonutChart({
  items,
  centerLabel,
  centerValue,
}: DonutChartProps) {
  const total = items.reduce((sum, item) => sum + Math.max(0, item.value), 0);
  const radius = 56;
  const strokeWidth = 18;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
      <div className="relative h-40 w-40 shrink-0">
        <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90">
          <circle
            cx="80"
            cy="80"
            r={radius}
            fill="none"
            stroke="var(--bg-subtle)"
            strokeWidth={strokeWidth}
          />
          {total > 0 &&
            items.map((item) => {
              const fraction = Math.max(0, item.value) / total;
              const dashLength = fraction * circumference;
              const offset = cumulativeOffset;
              cumulativeOffset += dashLength;

              if (dashLength <= 0) return null;

              return (
                <circle
                  key={item.label}
                  cx="80"
                  cy="80"
                  r={radius}
                  fill="none"
                  stroke={item.color}
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${dashLength} ${circumference - dashLength}`}
                  strokeDashoffset={-offset}
                  strokeLinecap="butt"
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
          <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
            {centerLabel}
          </span>
          <span className="mt-0.5 font-mono text-xs font-bold text-[var(--text-primary)]">
            {centerValue}
          </span>
        </div>
      </div>

      <div className="w-full flex-1 space-y-2">
        {items.map((item) => (
          <div
            key={item.label}
            className="flex items-center justify-between gap-2 text-xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-sm"
                style={{ backgroundColor: item.color }}
              />
              <span className="truncate text-[var(--text-secondary)]">{item.label}</span>
            </div>
            <div className="shrink-0 font-mono text-[var(--text-primary)]">
              {formatBRL(item.value)}{' '}
              <span className="text-[10px] text-[var(--text-muted)]">
                ({formatPercent(item.percent)})
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function HorizontalBarChart({ items }: { items: ChartDatum[] }) {
  const maxVal = Math.max(...items.map((i) => i.value), 1);

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const widthPct = Math.min(100, (Math.max(0, item.value) / maxVal) * 100);
        return (
          <div key={item.label} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate font-medium text-[var(--text-primary)]">
                {item.label}
              </span>
              <span className="shrink-0 font-mono text-[var(--text-secondary)]">
                {formatBRL(item.value)}{' '}
                <span className="text-[10px] text-[var(--text-muted)]">
                  ({formatPercent(item.percent)})
                </span>
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${widthPct}%`,
                  backgroundColor: item.color,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ColumnChart({ items }: { items: ChartDatum[] }) {
  const maxVal = Math.max(...items.map((i) => i.value), 1);

  return (
    <div className="flex h-48 items-end justify-between gap-2 pt-4">
      {items.map((item) => {
        const heightPct = Math.max(4, (Math.max(0, item.value) / maxVal) * 100);
        return (
          <div
            key={item.label}
            className="group flex flex-1 flex-col items-center gap-1.5 min-w-0"
          >
            <span className="font-mono text-[10px] text-[var(--text-muted)] group-hover:text-[var(--text-primary)]">
              {formatPercent(item.percent)}
            </span>
            <div className="flex h-32 w-full items-end justify-center rounded-t-md bg-[var(--bg-elevated)] px-1">
              <div
                className="w-full max-w-[36px] rounded-t-md transition-all duration-300 group-hover:brightness-110"
                style={{
                  height: `${heightPct}%`,
                  backgroundColor: item.color,
                }}
                title={`${item.label}: ${formatBRL(item.value)} (${formatPercent(item.percent)})`}
              />
            </div>
            <span className="w-full truncate text-center text-[11px] text-[var(--text-secondary)]">
              {item.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

interface AnnualMultiChartProps {
  points: AnnualMonthPoint[];
  chartType: 'line' | 'column';
  selectedMonthKey: MonthKey;
  onSelectMonth?: (monthKey: MonthKey) => void;
}

export function AnnualMultiChart({
  points,
  chartType,
  selectedMonthKey,
  onSelectMonth,
}: AnnualMultiChartProps) {
  const allValues = points.flatMap((p) => [p.incomes, p.expenses, p.surplus, 0]);
  const maxVal = Math.max(...allValues, 1000);
  const minVal = Math.min(...allValues, 0);
  const range = maxVal - minVal || 1;

  if (chartType === 'column') {
    const positiveMax = Math.max(
      ...points.flatMap((p) => [p.incomes, p.expenses, Math.abs(p.surplus)]),
      1000,
    );

    return (
      <div className="space-y-3">
        <div className="overflow-x-auto px-1 pb-2 pt-1">
          <div className="flex h-56 min-w-[640px] items-end justify-between gap-2 px-1 pt-4">
            {points.map((pt) => {
              const isSelected = pt.monthKey === selectedMonthKey;
              const incH = Math.max(3, (pt.incomes / positiveMax) * 100);
              const expH = Math.max(3, (pt.expenses / positiveMax) * 100);
              const surH = Math.max(3, (Math.abs(pt.surplus) / positiveMax) * 100);

              return (
                <button
                  key={pt.monthKey}
                  type="button"
                  onClick={() => onSelectMonth?.(pt.monthKey)}
                  className={`group flex flex-1 flex-col items-center gap-1.5 rounded-lg p-1.5 transition-colors ${
                    isSelected
                      ? 'bg-cyan-500/10 ring-1 ring-cyan-500/40'
                      : 'hover:bg-slate-800/40'
                  }`}
                  title={`${pt.shortLabel}: Entradas ${formatBRL(pt.incomes)} | Saídas ${formatBRL(pt.expenses)} | Sobra ${formatBRL(pt.surplus)}`}
                >
                  <div className="flex h-40 w-full items-end justify-center gap-1">
                    <div
                      className="w-2.5 rounded-t bg-emerald-400/90 transition-all"
                      style={{ height: `${incH}%` }}
                    />
                    <div
                      className="w-2.5 rounded-t bg-rose-400/90 transition-all"
                      style={{ height: `${expH}%` }}
                    />
                    <div
                      className={`w-2.5 rounded-t transition-all ${
                        pt.surplus >= 0 ? 'bg-cyan-400' : 'bg-amber-400'
                      }`}
                      style={{ height: `${surH}%` }}
                    />
                  </div>
                  <span
                    className={`text-[11px] font-medium ${
                      isSelected ? 'text-cyan-700 dark:text-cyan-300' : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {pt.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <AnnualLegend />
      </div>
    );
  }

  // Line chart (SVG)
  const width = 760;
  const height = 220;
  const padX = 28;
  const padY = 20;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const getX = (index: number) =>
    padX + (index / Math.max(1, points.length - 1)) * innerW;
  const getY = (val: number) =>
    padY + ((maxVal - val) / range) * innerH;

  const buildPolyline = (values: number[]) =>
    values.map((v, idx) => `${getX(idx)},${getY(v)}`).join(' ');

  const zeroY = getY(0);

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height + 24}`}
          className="h-60 w-full min-w-[600px]"
        >
          {/* Baseline 0 */}
          <line
            x1={padX}
            y1={zeroY}
            x2={width - padX}
            y2={zeroY}
            stroke="#334155"
            strokeDasharray="4 4"
            strokeWidth="1"
          />

          {/* Grid lines */}
          {[0.25, 0.5, 0.75].map((ratio) => {
            const y = padY + ratio * innerH;
            return (
              <line
                key={ratio}
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="#1e293b"
                strokeWidth="1"
              />
            );
          })}

          {/* Linhas: Entradas, Saídas, Sobra */}
          <polyline
            fill="none"
            stroke="#34d399"
            strokeWidth="2.5"
            strokeLinejoin="round"
            points={buildPolyline(points.map((p) => p.incomes))}
          />
          <polyline
            fill="none"
            stroke="#fb7185"
            strokeWidth="2.5"
            strokeLinejoin="round"
            points={buildPolyline(points.map((p) => p.expenses))}
          />
          <polyline
            fill="none"
            stroke="#22d3ee"
            strokeWidth="2.5"
            strokeLinejoin="round"
            points={buildPolyline(points.map((p) => p.surplus))}
          />

          {/* Pontos + Labels */}
          {points.map((pt, idx) => {
            const x = getX(idx);
            const isSelected = pt.monthKey === selectedMonthKey;

            return (
              <g
                key={pt.monthKey}
                className="cursor-pointer"
                onClick={() => onSelectMonth?.(pt.monthKey)}
              >
                {isSelected && (
                  <line
                    x1={x}
                    y1={padY}
                    x2={x}
                    y2={height - padY}
                    stroke="#22d3ee"
                    strokeOpacity="0.35"
                    strokeWidth="1.5"
                  />
                )}
                <circle
                  cx={x}
                  cy={getY(pt.incomes)}
                  r={isSelected ? 5 : 3.5}
                  fill="#34d399"
                />
                <circle
                  cx={x}
                  cy={getY(pt.expenses)}
                  r={isSelected ? 5 : 3.5}
                  fill="#fb7185"
                />
                <circle
                  cx={x}
                  cy={getY(pt.surplus)}
                  r={isSelected ? 5 : 3.5}
                  fill="#22d3ee"
                />
                <text
                  x={x}
                  y={height + 14}
                  textAnchor="middle"
                  className={`text-[11px] ${
                    isSelected ? 'fill-cyan-300 font-semibold' : 'fill-slate-400'
                  }`}
                >
                  {pt.shortLabel}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <AnnualLegend />
    </div>
  );
}

function AnnualLegend() {
  return (
    <div className="flex flex-wrap items-center justify-end gap-4 text-xs text-[var(--text-secondary)]">
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
        Entradas
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-sm bg-rose-400" />
        Saídas
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-sm bg-cyan-400" />
        Sobra
      </span>
    </div>
  );
}
