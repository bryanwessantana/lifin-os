'use client';

import type { ReactNode } from 'react';
import { useLifeOs } from '@/context/LifeOsContext';
import { getAvailableYears } from '@/lib/dateUtils';
import type { MonthKey, MonthString } from '@/types/finance';

const MONTHS: { code: MonthString; name: string }[] = [
  { code: '01', name: 'Janeiro' },
  { code: '02', name: 'Fevereiro' },
  { code: '03', name: 'Março' },
  { code: '04', name: 'Abril' },
  { code: '05', name: 'Maio' },
  { code: '06', name: 'Junho' },
  { code: '07', name: 'Julho' },
  { code: '08', name: 'Agosto' },
  { code: '09', name: 'Setembro' },
  { code: '10', name: 'Outubro' },
  { code: '11', name: 'Novembro' },
  { code: '12', name: 'Dezembro' },
];

export interface MonthSelectorProps {
  year?: number;
  selectedMonthKey?: MonthKey;
  availableYears?: number[];
  onSelectYear?: (year: number) => void;
  onSelectMonth?: (monthKey: MonthKey) => void;
  onResetData?: () => void;
  title?: string;
  actions?: ReactNode;
  showEmptyHint?: boolean;
}

export function MonthSelector({
  year,
  selectedMonthKey: propMonthKey,
  availableYears,
  onSelectYear,
  onSelectMonth: propOnSelectMonth,
  onResetData,
  title,
  actions,
  showEmptyHint = true,
}: MonthSelectorProps) {
  const {
    financeData,
    accountProfile,
    selectedMonthKey: ctxMonthKey,
    setSelectedMonthKey: ctxSetMonthKey,
  } = useLifeOs();

  const selectedMonthKey = propMonthKey ?? ctxMonthKey;
  const onSelectMonth = propOnSelectMonth ?? ctxSetMonthKey;

  const [selectedYearStr, currentMonthCode] = selectedMonthKey.split('-') as [
    string,
    MonthString,
  ];
  const displayYear = Number(selectedYearStr) || year || financeData.year;
  const yearsList =
    availableYears ?? getAvailableYears(financeData, accountProfile.timezone);

  const currentIndex = MONTHS.findIndex((m) => m.code === currentMonthCode);
  const currentMonthObj = MONTHS[currentIndex] ?? MONTHS[0];

  const handleYearChange = (nextYear: number) => {
    if (onSelectYear) {
      onSelectYear(nextYear);
    } else {
      onSelectMonth(`${nextYear}-${currentMonthCode}`);
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      onSelectMonth(`${displayYear}-${MONTHS[currentIndex - 1].code}`);
    } else {
      onSelectMonth(`${displayYear - 1}-12`);
    }
  };

  const handleNext = () => {
    if (currentIndex < MONTHS.length - 1) {
      onSelectMonth(`${displayYear}-${MONTHS[currentIndex + 1].code}`);
    } else {
      onSelectMonth(`${displayYear + 1}-01`);
    }
  };

  const monthRec = financeData.months[selectedMonthKey];
  const isMonthEmpty =
    showEmptyHint &&
    (!monthRec ||
      (monthRec.incomes.length === 0 && monthRec.expenses.length === 0));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 shadow-xs">
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)] sm:text-xl">
            {title ?? `${currentMonthObj.name} ${displayYear}`}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Selecionar ano"
            value={displayYear}
            onChange={(e) => handleYearChange(Number(e.target.value))}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
          >
            {yearsList.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <div className="flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Mês anterior"
              className="rounded-md px-2 py-1 text-xs text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              ←
            </button>

            <select
              aria-label="Selecionar mês"
              value={currentMonthCode}
              onChange={(e) =>
                onSelectMonth(`${displayYear}-${e.target.value as MonthString}`)
              }
              className="bg-transparent px-2 py-1 text-xs font-semibold text-[var(--text-primary)] focus:outline-none"
            >
              {MONTHS.map((m) => (
                <option
                  key={m.code}
                  value={m.code}
                  className="bg-[var(--bg-surface)] text-[var(--text-primary)]"
                >
                  {m.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleNext}
              aria-label="Próximo mês"
              className="rounded-md px-2 py-1 text-xs text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              →
            </button>
          </div>

          {actions}

          {onResetData && (
            <button
              type="button"
              onClick={onResetData}
              title="Restaurar dados iniciais"
              className="rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-amber-600 dark:hover:text-amber-300"
            >
              Restaurar
            </button>
          )}
        </div>
      </div>

      {isMonthEmpty && (
        <p className="px-1 text-xs text-[var(--text-muted)]">
          Nenhum lançamento registrado em {currentMonthObj.name} {displayYear} ainda.
        </p>
      )}
    </div>
  );
}
