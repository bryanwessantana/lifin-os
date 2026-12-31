'use client';

import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import { getAvailableYears, getCurrentMonthKey } from '@/lib/dateUtils';
import {
  buildMonthKey,
  getMonthDataStatus,
  getMonthLabel,
  getMonthRecord,
  getMonthShortName,
  MONTH_CODES,
  parseMonthKey,
  shiftMonthKey,
} from '@/lib/months';
import { useAnimatedPresence } from '@/lib/useAnimatedPresence';
import type { MonthKey } from '@/types/finance';

export interface MonthSelectorProps {
  onResetData?: () => void;
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  showEmptyHint?: boolean;
}

export function MonthSelector({
  onResetData,
  title,
  subtitle,
  actions,
  showEmptyHint = true,
}: MonthSelectorProps) {
  const {
    financeData,
    selectedMonthKey,
    setSelectedMonthKey,
    accountProfile,
    isHydrated,
  } = useLifeOs();

  const lang = accountProfile.language;
  const isEn = lang === 'en';
  const [confirmReset, setConfirmReset] = useState(false);
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  const { year: selectedYear, month: selectedMonth } = parseMonthKey(selectedMonthKey);
  const [pickerYear, setPickerYear] = useState(selectedYear);

  const pickerRef = useRef<HTMLDivElement>(null);
  const popoverPresence = useAnimatedPresence(isPickerOpen, 170);

  const currentRecord = getMonthRecord(financeData, selectedMonthKey);
  const localizedMonthLabel = getMonthLabel(selectedMonthKey, lang);
  const currentStatus = getMonthDataStatus(financeData, selectedMonthKey);
  const isEmpty = currentStatus === 'empty';
  const currentRealMonthKey = isHydrated
    ? getCurrentMonthKey(accountProfile.timezone)
    : selectedMonthKey;

  const availableYears = isHydrated
    ? getAvailableYears(financeData, accountProfile.timezone)
    : [selectedYear - 1, selectedYear, selectedYear + 1];
  const minYear = Math.min(2020, ...availableYears);
  const maxYear = Math.max(selectedYear + 3, ...availableYears);

  useEffect(() => {
    if (!isPickerOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setIsPickerOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsPickerOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isPickerOpen]);

  const togglePicker = () => {
    if (!isPickerOpen) {
      setPickerYear(selectedYear);
    }
    setIsPickerOpen((prev) => !prev);
  };

  const handleSelectMonth = (mk: MonthKey) => {
    setSelectedMonthKey(mk);
    setIsPickerOpen(false);
  };

  const handleReset = () => {
    if (!onResetData) return;
    if (!confirmReset) {
      setConfirmReset(true);
      setTimeout(() => setConfirmReset(false), 3500);
      return;
    }
    onResetData();
    setConfirmReset(false);
  };

  return (
    <section className="space-y-2.5">
      <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5 shadow-[var(--shadow-card)] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5">
        {/* Esquerda: seletor clicável único de Mês/Ano com setas discretas */}
        <div ref={pickerRef} className="relative flex min-w-0 flex-col gap-0.5">
          <div className="flex items-center justify-between gap-1.5 sm:justify-start">
            <button
              type="button"
              onClick={() => setSelectedMonthKey(shiftMonthKey(selectedMonthKey, -1))}
              aria-label={isEn ? 'Previous month' : 'Mês anterior'}
              title={isEn ? 'Previous month' : 'Mês anterior'}
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={togglePicker}
              aria-expanded={isPickerOpen}
              aria-haspopup="dialog"
              aria-label={
                isEn
                  ? `Select month and year (${title ?? localizedMonthLabel})`
                  : `Selecionar mês e ano (${title ?? localizedMonthLabel})`
              }
              className="group inline-flex min-h-[38px] min-w-0 cursor-pointer items-center justify-center gap-2 rounded-xl px-2.5 py-1 text-left transition-colors hover:bg-[var(--bg-elevated)]"
            >
              <CalendarDays
                className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400"
                aria-hidden="true"
              />
              <h1 className="truncate text-lg font-semibold tracking-tight text-[var(--text-primary)] sm:text-xl">
                {title ?? localizedMonthLabel}
              </h1>
              <ChevronDown
                className={cn(
                  'h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-200 group-hover:text-[var(--text-primary)]',
                  isPickerOpen && 'rotate-180 text-[var(--text-primary)]',
                )}
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={() => setSelectedMonthKey(shiftMonthKey(selectedMonthKey, 1))}
              aria-label={isEn ? 'Next month' : 'Próximo mês'}
              title={isEn ? 'Next month' : 'Próximo mês'}
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {subtitle && (
            <p className="pl-11 text-xs text-[var(--text-muted)]">{subtitle}</p>
          )}

          {/* Popover de escolha rápida de Ano e Mês */}
          {popoverPresence.shouldRender && (
            <div
              role="dialog"
              aria-label="Escolher mês e ano"
              className={cn(
                'absolute left-0 top-[calc(100%+0.5rem)] z-40 w-[290px] max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 shadow-[var(--shadow-elevated)]',
                'origin-top-left transition-[opacity,transform] duration-[170ms] ease-[cubic-bezier(0.16,1,0.3,1)]',
                popoverPresence.isVisible
                  ? 'translate-y-0 scale-100 opacity-100'
                  : 'pointer-events-none -translate-y-1.5 scale-[0.98] opacity-0',
              )}
            >
              {/* Seletor de Ano */}
              <div className="mb-3 flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                <button
                  type="button"
                  disabled={pickerYear <= minYear}
                  onClick={() => setPickerYear((y) => Math.max(minYear, y - 1))}
                  aria-label="Ano anterior"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <span className="font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                  {pickerYear}
                </span>
                <button
                  type="button"
                  disabled={pickerYear >= maxYear}
                  onClick={() => setPickerYear((y) => Math.min(maxYear, y + 1))}
                  aria-label="Próximo ano"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:opacity-35"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Grade 3x4 de Meses */}
              <div className="grid grid-cols-3 gap-1.5">
                {MONTH_CODES.map((code, idx) => {
                  const monthNum = idx + 1;
                  const shortName = getMonthShortName(code, lang);
                  const mk = buildMonthKey(pickerYear, monthNum);
                  const isSelected = pickerYear === selectedYear && monthNum === selectedMonth;
                  const isTodayMonth = mk === currentRealMonthKey;
                  const status = getMonthDataStatus(financeData, mk);

                  return (
                    <button
                      key={mk}
                      type="button"
                      onClick={() => handleSelectMonth(mk)}
                      className={cn(
                        'relative flex h-10 cursor-pointer flex-col items-center justify-center rounded-xl text-xs font-medium transition-colors',
                        isSelected
                          ? 'bg-[#111827] font-semibold text-white dark:bg-cyan-500 dark:text-slate-950'
                          : isTodayMonth
                            ? 'border border-cyan-500/40 bg-cyan-500/8 text-[var(--text-primary)] hover:bg-cyan-500/15'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      <span>{shortName}</span>
                      {status !== 'empty' && (
                        <span
                          className={cn(
                            'mt-0.5 h-1 w-1 rounded-full',
                            isSelected
                              ? 'bg-white/80 dark:bg-slate-950/75'
                              : status === 'filled'
                                ? 'bg-emerald-500'
                                : 'bg-cyan-500',
                          )}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {selectedMonthKey !== currentRealMonthKey && (
                <div className="mt-3 border-t border-[var(--border-subtle)] pt-2.5">
                  <button
                    type="button"
                    onClick={() => handleSelectMonth(currentRealMonthKey)}
                    className="flex h-8 w-full cursor-pointer items-center justify-center rounded-lg text-xs font-medium text-cyan-700 transition-colors hover:bg-cyan-500/10 dark:text-cyan-400"
                  >
                    {isEn ? 'Go to current month' : 'Ir para o mês atual'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Direita: botões de ação (Personalizar, Ver Metas, Restaurar) */}
        {(actions || onResetData) && (
          <div className="flex w-full flex-wrap items-center justify-center gap-2 sm:w-auto sm:justify-end">
            {actions}

            {onResetData && (
              <Button
                variant={confirmReset ? 'danger' : 'ghost'}
                size="sm"
                onClick={handleReset}
                className="h-9"
                icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                {confirmReset
                  ? isEn
                    ? 'Confirm reset'
                    : 'Confirmar reset'
                  : isEn
                    ? 'Restore'
                    : 'Restaurar'}
              </Button>
            )}
          </div>
        )}
      </div>

      {showEmptyHint && isEmpty && (
        <p className="px-1 text-xs text-[var(--text-muted)]">
          {isEn
            ? `No transactions recorded in ${localizedMonthLabel} yet.`
            : `Nenhum lançamento registrado em ${currentRecord.label} ainda.`}
        </p>
      )}
    </section>
  );
}
