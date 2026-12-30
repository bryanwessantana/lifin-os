'use client';

import { Check, ChevronDown, Clock } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { TIME_SLOTS_30MIN, type TimeSlot } from '@/types/routine';

export interface TimePickerProps {
  value: TimeSlot;
  onChange: (slot: TimeSlot) => void;
  id?: string;
  ariaLabel?: string;
  size?: 'sm' | 'md';
  align?: 'left' | 'right';
  className?: string;
  slots?: readonly TimeSlot[];
}

export function TimePicker({
  value,
  onChange,
  id,
  ariaLabel = 'Selecionar horário',
  size = 'sm',
  align = 'left',
  className,
  slots = TIME_SLOTS_30MIN,
}: TimePickerProps) {
  const { accountProfile } = useLifeOs();
  const lang = accountProfile.language;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const activeBtnRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; placement: 'bottom' | 'top' }>({
    top: 0,
    left: 0,
    placement: 'bottom',
  });

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;

    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const popoverWidth = 228;
      const popoverHeight = 280;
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
    activeBtnRef.current?.scrollIntoView({ block: 'nearest' });

    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const popoverNode =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={popoverRef}
            role="listbox"
            aria-label={ariaLabel}
            style={{ top: coords.top, left: coords.left }}
            className={cn(
              'fixed z-[70] w-[228px] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 shadow-[var(--shadow-popover)] animate-fade-in',
              coords.placement === 'top' ? 'origin-bottom' : 'origin-top',
            )}
          >
            <div className="mb-1.5 flex items-center justify-between px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <span>{t(lang, 'picker.timeTitle')}</span>
              <span className="font-mono text-[var(--text-primary)]">{value}</span>
            </div>

            <div className="grid max-h-[224px] grid-cols-2 gap-1 overflow-y-auto pr-0.5">
              {slots.map((slot) => {
                const selected = slot === value;
                return (
                  <button
                    key={slot}
                    ref={selected ? activeBtnRef : undefined}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      onChange(slot);
                      setOpen(false);
                    }}
                    className={cn(
                      'flex cursor-pointer items-center justify-between rounded-xl px-2.5 py-1.5 font-mono text-xs transition-colors',
                      selected
                        ? 'bg-[#111827] font-semibold text-white dark:bg-cyan-500 dark:text-slate-950'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <span>{slot}</span>
                    {selected && <Check className="h-3 w-3 shrink-0" aria-hidden="true" />}
                  </button>
                );
              })}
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
        onClick={() => setOpen((prev) => !prev)}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cn(
          'inline-flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 font-mono text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] focus-visible:border-[var(--brand-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]/20',
          size === 'sm' ? 'h-9 text-xs' : 'h-10 text-sm',
          className,
        )}
      >
        <span className="inline-flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          <span>{value}</span>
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
