'use client';

import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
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
    isHydrated,
  } = useLifeOs();

  const selectedMonthKey = propMonthKey ?? ctxMonthKey;
  const onSelectMonth = propOnSelectMonth ?? ctxSetMonthKey;

  const [selectedYearStr, currentMonthCode] = selectedMonthKey.split('-') as [
    string,
    MonthString,
  ];
  const displayYear = Number(selectedYearStr) || year || financeData.year;

  // Evita `new Date()` durante SSR para manter hidratação 100% determinística
  const deterministicYears = Array.from(
    new Set([
      financeData.year,
      displayYear,
      displayYear + 1,
      ...Object.keys(financeData.months)
        .map((k) => Number(k.split('-')[0]))
        .filter((y) => Number.isFinite(y) && y > 1990),
    ]),
  ).sort((a, b) => a - b);

  const yearsList =
    availableYears ??
    (isHydrated
      ? getAvailableYears(financeData, accountProfile.timezone)
      : deterministicYears);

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
      <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5 shadow-[var(--shadow-card)] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <h1 className="truncate text-lg font-semibold tracking-tight text-[var(--text-primary)] sm:text-xl">
            {title ?? `${currentMonthObj.name} ${displayYear}`}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-[5.5rem] shrink-0 sm:w-24">
            <Select
              aria-label="Selecionar ano"
              selectSize="sm"
              value={displayYear}
              onChange={(e) => handleYearChange(Number(e.target.value))}
              className="h-10 font-mono font-medium sm:h-9"
            >
              {yearsList.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex h-10 flex-1 items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5 sm:h-9 sm:flex-none">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Mês anterior"
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] sm:h-7 sm:w-7"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>

            <select
              aria-label="Selecionar mês"
              value={currentMonthCode}
              onChange={(e) =>
                onSelectMonth(`${displayYear}-${e.target.value as MonthString}`)
              }
              className="min-w-0 flex-1 cursor-pointer bg-transparent px-2 py-1 text-center text-xs font-medium text-[var(--text-primary)] focus:outline-none sm:flex-none sm:px-2.5 sm:text-left"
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
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] sm:h-7 sm:w-7"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {actions}

          {onResetData && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onResetData}
              title="Restaurar dados iniciais"
              className="h-10 sm:h-9"
              icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              <span className="hidden sm:inline">Restaurar</span>
            </Button>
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
