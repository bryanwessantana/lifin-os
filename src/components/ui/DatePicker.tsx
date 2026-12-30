'use client';

import { format, isValid, parseISO } from 'date-fns';
import { enUS, ptBR } from 'date-fns/locale';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DayPicker } from 'react-day-picker';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';

const MONTH_OPTIONS_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

const MONTH_OPTIONS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export interface DatePickerProps {
  /** Valor em formato ISO `YYYY-MM-DD` (ou string vazia). */
  value: string;
  onChange: (isoDate: string) => void;
  /** Rótulo customizado exibido no botão disparador no lugar de dd/MM/yyyy (ex.: "Seg 28 até Dom 3"). */
  displayValue?: string;
  id?: string;
  placeholder?: string;
  ariaLabel?: string;
  size?: 'sm' | 'md';
  align?: 'left' | 'right';
  className?: string;
  disabled?: boolean;
  /** Permite limpar a data selecionada. */
  clearable?: boolean;
}

function parseIsoSafe(raw: string): Date | undefined {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return undefined;
  const parsed = parseISO(raw);
  return isValid(parsed) ? parsed : undefined;
}

function toIsoDate(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export function DatePicker({
  value,
  onChange,
  displayValue,
  id,
  placeholder = 'Selecionar data',
  ariaLabel = 'Selecionar data',
  size = 'sm',
  align = 'left',
  className,
  disabled = false,
  clearable = false,
}: DatePickerProps) {
  const { accountProfile } = useLifeOs();
  const lang = accountProfile.language;
  const isEn = lang === 'en';
  const dateLocale = isEn ? enUS : ptBR;
  const monthOptions = isEn ? MONTH_OPTIONS_EN : MONTH_OPTIONS_PT;

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const selectedDate = parseIsoSafe(value);
  const [open, setOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState<Date>(() => selectedDate ?? new Date());
  const [coords, setCoords] = useState<{ top: number; left: number; placement: 'bottom' | 'top' }>({
    top: 0,
    left: 0,
    placement: 'bottom',
  });

  const handleToggle = () => {
    if (disabled) return;
    if (!open) {
      setViewMonth(selectedDate ?? new Date());
    }
    setOpen((prev) => !prev);
  };

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;

    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const popoverWidth = 296;
      const popoverHeight = 360;
      const margin = 8;

      const spaceBelow = window.innerHeight - rect.bottom;
      const placement: 'bottom' | 'top' =
        spaceBelow < popoverHeight && rect.top > popoverHeight ? 'top' : 'bottom';

      const top =
        placement === 'bottom'
          ? rect.bottom + margin
          : Math.max(margin, rect.top - popoverHeight - margin);

      let left = align === 'right' ? rect.right - popoverWidth : rect.left;
      left = Math.max(margin, Math.min(left, window.innerWidth - popoverWidth - margin));

      setCoords({ top, left, placement });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, align]);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const currentYear = viewMonth.getFullYear();
  const baseYear = new Date().getFullYear();
  const minYear = Math.min(baseYear - 10, currentYear - 2);
  const maxYear = Math.max(baseYear + 15, currentYear + 5);
  const yearOptions: number[] = [];
  for (let y = minYear; y <= maxYear; y += 1) {
    yearOptions.push(y);
  }

  const handleSelectDate = (date: Date | undefined) => {
    if (!date) return;
    onChange(toIsoDate(date));
    setOpen(false);
  };

  const handleSelectToday = () => {
    const today = new Date();
    setViewMonth(today);
    onChange(toIsoDate(today));
    setOpen(false);
  };

  const shiftMonth = (delta: number) => {
    setViewMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  };

  const formattedDisplay =
    displayValue ??
    (selectedDate
      ? format(selectedDate, isEn ? 'MM/dd/yyyy' : 'dd/MM/yyyy', { locale: dateLocale })
      : '');

  const popoverNode =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Calendário"
            style={{ top: coords.top, left: coords.left }}
            className={cn(
              'fixed z-[70] w-[296px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 shadow-[var(--shadow-popover)] animate-fade-in',
              coords.placement === 'top' ? 'origin-bottom' : 'origin-top',
            )}
          >
            {/* Header rápido: navegação + mês + ano */}
            <div className="mb-3 flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label={t(lang, 'picker.prevMonth')}
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>

              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <select
                  aria-label={isEn ? 'Month' : 'Mês'}
                  value={viewMonth.getMonth()}
                  onChange={(e) =>
                    setViewMonth(new Date(viewMonth.getFullYear(), Number(e.target.value), 1))
                  }
                  className="h-8 min-w-0 flex-1 cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--brand-primary)] focus:outline-none"
                >
                  {monthOptions.map((label, idx) => (
                    <option key={label} value={idx}>
                      {label}
                    </option>
                  ))}
                </select>

                <select
                  aria-label={isEn ? 'Year' : 'Ano'}
                  value={viewMonth.getFullYear()}
                  onChange={(e) =>
                    setViewMonth(new Date(Number(e.target.value), viewMonth.getMonth(), 1))
                  }
                  className="h-8 w-[74px] shrink-0 cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 font-mono text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--brand-primary)] focus:outline-none"
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label={t(lang, 'picker.nextMonth')}
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Grade do DayPicker */}
            <DayPicker
              mode="single"
              locale={dateLocale}
              month={viewMonth}
              onMonthChange={setViewMonth}
              selected={selectedDate}
              onSelect={handleSelectDate}
              hideNavigation
              showOutsideDays
              weekStartsOn={1}
              classNames={{
                root: 'w-full select-none',
                months: 'w-full',
                month: 'w-full',
                month_caption: 'hidden',
                month_grid: 'w-full border-collapse',
                weekdays: 'grid grid-cols-7 mb-1',
                weekday:
                  'text-center text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] py-1',
                weeks: 'flex flex-col gap-0.5',
                week: 'grid grid-cols-7',
                day: 'flex items-center justify-center p-0.5',
                day_button:
                  'inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]',
                selected:
                  '[&>button]:bg-[#111827] [&>button]:text-white [&>button]:font-semibold [&>button]:hover:bg-[#1f2937] dark:[&>button]:bg-cyan-500 dark:[&>button]:text-slate-950 dark:[&>button]:hover:bg-cyan-400',
                today:
                  '[&>button]:ring-1 [&>button]:ring-[var(--brand-primary)] [&>button]:font-semibold',
                outside: '[&>button]:text-[var(--text-muted)]/45',
                disabled: '[&>button]:opacity-35 [&>button]:pointer-events-none',
              }}
            />

            {/* Rodapé com atalho Hoje */}
            <div className="mt-3 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5">
              <button
                type="button"
                onClick={handleSelectToday}
                className="cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold text-cyan-600 transition-colors hover:bg-cyan-500/10 dark:text-cyan-400"
              >
                {t(lang, 'picker.today')}
              </button>
              <div className="flex items-center gap-1.5">
                {clearable && value && (
                  <button
                    type="button"
                    onClick={() => {
                      onChange('');
                      setOpen(false);
                    }}
                    className="cursor-pointer rounded-lg px-2 py-1 text-xs font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                  >
                    {t(lang, 'picker.clear')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="cursor-pointer rounded-lg px-2 py-1 text-xs font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                >
                  {t(lang, 'common.close')}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        onClick={handleToggle}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={cn(
          'inline-flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-left text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] focus-visible:border-[var(--brand-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]/20 disabled:cursor-not-allowed disabled:opacity-50',
          displayValue ? 'font-sans font-semibold' : 'font-mono',
          size === 'sm' ? 'h-9 text-xs' : 'h-10 text-sm',
          className,
        )}
      >
        <span className="inline-flex min-w-0 items-center gap-2 truncate">
          <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          <span className={cn('truncate', !formattedDisplay && 'font-sans text-[var(--text-muted)]')}>
            {formattedDisplay || placeholder}
          </span>
        </span>
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform duration-150',
            open && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>
      {popoverNode}
    </>
  );
}
