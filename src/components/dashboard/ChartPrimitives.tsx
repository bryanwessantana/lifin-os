'use client';

import { BarChart3 } from 'lucide-react';
import type { AnnualMonthPoint } from '@/lib/calculations';
import { cn } from '@/lib/cn';
import { formatBRL, formatPercent } from '@/lib/format';
import { DEFAULT_SERIES_COLORS, type DashboardSeriesColors } from '@/types/dashboard';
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

export function DonutChart({ items, centerLabel, centerValue }: DonutChartProps) {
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
        <div className="absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
          <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
            {centerLabel}
          </span>
          <span className="mt-0.5 font-mono text-xs font-bold text-[var(--text-primary)]">
            {centerValue}
          </span>
        </div>
      </div>

      <ChartLegendList items={items} />
    </div>
  );
}

export function PieChart({ items }: { items: ChartDatum[] }) {
  const total = items.reduce((sum, item) => sum + Math.max(0, item.value), 0);
  const radius = 34;
  const strokeWidth = 68;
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
      </div>

      <ChartLegendList items={items} />
    </div>
  );
}

export function RadialChart({ items }: { items: ChartDatum[] }) {
  const top = items.slice(0, 5);
  const maxRadius = 66;
  const step = top.length > 1 ? Math.min(13, Math.floor(46 / top.length)) : 14;
  const strokeWidth = Math.max(6, step - 4);

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
      <div className="relative h-40 w-40 shrink-0">
        <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90">
          {top.map((item, idx) => {
            const r = Math.max(16, maxRadius - idx * step);
            const c = 2 * Math.PI * r;
            const pct = Math.min(100, Math.max(0, item.percent));
            const dash = (pct / 100) * c;
            return (
              <g key={item.label}>
                <circle
                  cx="80"
                  cy="80"
                  r={r}
                  fill="none"
                  stroke="var(--bg-subtle)"
                  strokeWidth={strokeWidth}
                />
                {dash > 0 && (
                  <circle
                    cx="80"
                    cy="80"
                    r={r}
                    fill="none"
                    stroke={item.color}
                    strokeWidth={strokeWidth}
                    strokeDasharray={`${dash} ${c - dash}`}
                    strokeLinecap="round"
                  />
                )}
              </g>
            );
          })}
        </svg>
      </div>

      <ChartLegendList items={items} />
    </div>
  );
}

function ChartLegendList({ items }: { items: ChartDatum[] }) {
  return (
    <div className="w-full flex-1 space-y-2">
      {items.map((item) => (
        <div key={item.label} className="flex items-center justify-between gap-2 text-xs">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-sm"
              style={{ backgroundColor: item.color }}
            />
            <span className="truncate text-[var(--text-secondary)]">{item.label}</span>
          </div>
          <div className="shrink-0 font-mono text-[var(--text-primary)] tabular-nums">
            {formatBRL(item.value)}{' '}
            <span className="text-[10px] text-[var(--text-muted)]">
              ({formatPercent(item.percent)})
            </span>
          </div>
        </div>
      ))}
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
              <span className="shrink-0 font-mono text-[var(--text-secondary)] tabular-nums">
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
            className="group flex min-w-0 flex-1 flex-col items-center gap-1.5"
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
  chartType: 'line' | 'column' | 'area';
  selectedMonthKey: MonthKey;
  seriesColors?: Partial<DashboardSeriesColors>;
  onSelectMonth?: (monthKey: MonthKey) => void;
  language?: 'pt-BR' | 'en';
}

export function AnnualMultiChart({
  points,
  chartType,
  selectedMonthKey,
  seriesColors,
  onSelectMonth,
  language = 'pt-BR',
}: AnnualMultiChartProps) {
  const isEn = language === 'en';
  const colors: DashboardSeriesColors = {
    incomes: seriesColors?.incomes || DEFAULT_SERIES_COLORS.incomes,
    expenses: seriesColors?.expenses || DEFAULT_SERIES_COLORS.expenses,
    surplus: seriesColors?.surplus || DEFAULT_SERIES_COLORS.surplus,
  };

  const hasAnyData = points.some(
    (p) => p.incomes !== 0 || p.expenses !== 0 || p.surplus !== 0,
  );

  if (!hasAnyData) {
    return (
      <div className="space-y-3">
        <div className="flex min-h-[192px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 px-4 py-8 text-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]">
            <BarChart3 className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="text-sm font-medium text-[var(--text-primary)]">
            {isEn ? 'No transactions recorded this year' : 'Nenhum lançamento registrado neste ano'}
          </p>
          <p className="max-w-xs text-xs leading-relaxed text-[var(--text-muted)]">
            {isEn
              ? 'Add income or expenses in any month to track your annual evolution.'
              : 'Adicione entradas ou saídas em qualquer mês para acompanhar a evolução anual.'}
          </p>
        </div>
        <AnnualLegend colors={colors} isEn={isEn} />
      </div>
    );
  }

  const describePoint = (pt: AnnualMonthPoint) =>
    isEn
      ? `${pt.shortLabel}: Income ${formatBRL(pt.incomes)} | Expenses ${formatBRL(pt.expenses)} | Surplus ${formatBRL(pt.surplus)}`
      : `${pt.shortLabel}: Entradas ${formatBRL(pt.incomes)} | Saídas ${formatBRL(pt.expenses)} | Sobra ${formatBRL(pt.surplus)}`;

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
        {/* Sem largura mínima: os 12 meses dividem o card e nada é cortado */}
        <div className="grid grid-cols-12 sm:gap-1">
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
                aria-pressed={isSelected}
                className={cn(
                  'flex min-w-0 cursor-pointer flex-col items-center gap-1.5 rounded-lg px-0.5 py-1.5 transition-colors',
                  isSelected
                    ? 'bg-[var(--bg-elevated)] ring-1 ring-inset ring-[var(--border-strong)]'
                    : 'hover:bg-[var(--bg-elevated)]/70',
                )}
                title={describePoint(pt)}
              >
                <div className="flex h-40 w-full items-end justify-center gap-px sm:gap-0.5">
                  <div
                    className="min-w-0 max-w-2.5 flex-1 rounded-t transition-all"
                    style={{ height: `${incH}%`, backgroundColor: colors.incomes }}
                  />
                  <div
                    className="min-w-0 max-w-2.5 flex-1 rounded-t transition-all"
                    style={{ height: `${expH}%`, backgroundColor: colors.expenses }}
                  />
                  <div
                    className="min-w-0 max-w-2.5 flex-1 rounded-t transition-all"
                    style={{
                      height: `${surH}%`,
                      backgroundColor: pt.surplus >= 0 ? colors.surplus : '#f59e0b',
                    }}
                  />
                </div>
                <MonthLabel label={pt.shortLabel} isSelected={isSelected} />
              </button>
            );
          })}
        </div>

        <AnnualLegend colors={colors} isEn={isEn} />
      </div>
    );
  }

  // Linhas e áreas: o SVG estica até a largura do card; pontos e rótulos ficam em HTML,
  // para não deformar nem encolher junto com ele.
  const padY = 5;
  const getX = (index: number) => ((index + 0.5) / points.length) * 100;
  const getY = (val: number) => padY + ((maxVal - val) / range) * (100 - padY * 2);
  const zeroY = getY(0);

  const buildPolyline = (values: number[]) =>
    values.map((v, idx) => `${getX(idx)},${getY(v)}`).join(' ');

  const buildAreaPath = (values: number[]) => {
    if (values.length === 0) return '';
    const lineCoords = values.map((v, idx) => `${getX(idx)},${getY(v)}`).join(' L ');
    const lastX = getX(values.length - 1);
    const firstX = getX(0);
    return `M ${firstX},${zeroY} L ${lineCoords} L ${lastX},${zeroY} Z`;
  };

  const incomesVals = points.map((p) => p.incomes);
  const expensesVals = points.map((p) => p.expenses);
  const surplusVals = points.map((p) => p.surplus);
  const isArea = chartType === 'area';

  const series = [
    { key: 'incomes', values: incomesVals, color: colors.incomes, fillOpacity: 0.14 },
    { key: 'expenses', values: expensesVals, color: colors.expenses, fillOpacity: 0.12 },
    { key: 'surplus', values: surplusVals, color: colors.surplus, fillOpacity: 0.16 },
  ] as const;

  return (
    <div className="space-y-3">
      <div className="relative">
        <div className="relative h-44">
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            {[0.25, 0.5, 0.75].map((ratio) => {
              const y = padY + ratio * (100 - padY * 2);
              return (
                <line
                  key={ratio}
                  x1={0}
                  y1={y}
                  x2={100}
                  y2={y}
                  stroke="var(--border-subtle)"
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
            <line
              x1={0}
              y1={zeroY}
              x2={100}
              y2={zeroY}
              stroke="var(--border-strong)"
              strokeDasharray="4 4"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
            {isArea &&
              series.map((s) => (
                <path
                  key={s.key}
                  d={buildAreaPath(s.values)}
                  fill={s.color}
                  fillOpacity={s.fillOpacity}
                />
              ))}
            {series.map((s) => (
              <polyline
                key={s.key}
                fill="none"
                stroke={s.color}
                strokeWidth="2.5"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                points={buildPolyline(s.values)}
              />
            ))}
          </svg>
          {series.map((s) =>
            s.values.map((value, idx) => (
              <span
                key={`${s.key}-${points[idx].monthKey}`}
                aria-hidden="true"
                className={cn(
                  'absolute -translate-x-1/2 -translate-y-1/2 rounded-full',
                  points[idx].monthKey === selectedMonthKey ? 'h-2.5 w-2.5' : 'h-1.5 w-1.5',
                )}
                style={{
                  left: `${getX(idx)}%`,
                  top: `${getY(value)}%`,
                  backgroundColor: s.color,
                }}
              />
            )),
          )}
        </div>
        <div className="h-7" aria-hidden="true" />

        {/* Coluna clicável de cada mês, sobre o gráfico */}
        <div className="absolute inset-0 grid grid-cols-12">
          {points.map((pt) => {
            const isSelected = pt.monthKey === selectedMonthKey;
            return (
              <button
                key={pt.monthKey}
                type="button"
                onClick={() => onSelectMonth?.(pt.monthKey)}
                aria-pressed={isSelected}
                title={describePoint(pt)}
                className={cn(
                  'flex min-w-0 cursor-pointer items-end justify-center rounded-lg pb-1.5 transition-colors',
                  isSelected
                    ? 'bg-[var(--text-primary)]/5 ring-1 ring-inset ring-[var(--border-strong)]'
                    : 'hover:bg-[var(--text-primary)]/5',
                )}
              >
                <MonthLabel label={pt.shortLabel} isSelected={isSelected} />
              </button>
            );
          })}
        </div>
      </div>

      <AnnualLegend colors={colors} isEn={isEn} />
    </div>
  );
}

function MonthLabel({ label, isSelected }: { label: string; isSelected: boolean }) {
  return (
    <span
      className={cn(
        'text-[10px] sm:text-[11px]',
        isSelected
          ? 'font-semibold text-[var(--text-primary)]'
          : 'font-medium text-[var(--text-muted)]',
      )}
    >
      {label}
    </span>
  );
}

function AnnualLegend({ colors, isEn = false }: { colors: DashboardSeriesColors; isEn?: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-4 text-xs text-[var(--text-secondary)]">
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: colors.incomes }} />
        {isEn ? 'Income' : 'Entradas'}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: colors.expenses }} />
        {isEn ? 'Expenses' : 'Saídas'}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: colors.surplus }} />
        {isEn ? 'Surplus' : 'Sobra'}
      </span>
    </div>
  );
}
