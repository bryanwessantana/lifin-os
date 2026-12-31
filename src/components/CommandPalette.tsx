'use client';

import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  CalendarPlus,
  CornerDownLeft,
  FileText,
  Flag,
  Gem,
  ListChecks,
  Lock,
  type LucideIcon,
  Moon,
  PiggyBank,
  Plus,
  Repeat,
  Rows3,
  Search,
  Sparkles,
  Sun,
  Undo2,
  X,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Kbd } from '@/components/ui/Kbd';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import { isLocalDemoAllowed } from '@/lib/demoMode';
import { getCurrentMonthKey, getMonthLabel, shiftMonthKey } from '@/lib/months';
import type { FeatureId } from '@/lib/plans';
import {
  applySearchEntitlements,
  buildSearchIndex,
  filterSearchEntries,
  SEARCH_GROUP_LABELS,
  type SearchEntry,
  type SearchEntryKind,
} from '@/lib/search';
import { useAnimatedPresence } from '@/lib/useAnimatedPresence';
import type { MonthKey } from '@/types/finance';
import { MAIN_NAV, SETTINGS_NAV } from './navigation';

const SEARCH_GROUP_LABELS_EN: Record<SearchEntryKind, string> = {
  action: 'Quick Actions',
  route: 'Pages',
  month: 'Months',
  income: 'Income',
  expense: 'Expenses',
  goal: 'Financial Goals',
  'performance-goal': 'Performance Goals',
  task: 'Weekly Tasks',
  habit: 'Daily Habits',
};

const KIND_ICONS: Record<SearchEntryKind, LucideIcon> = {
  action: Plus,
  route: FileText,
  month: CalendarDays,
  income: ArrowDownLeft,
  expense: ArrowUpRight,
  goal: PiggyBank,
  'performance-goal': Flag,
  task: ListChecks,
  habit: Repeat,
};

/** Ações da paleta que dependem de uma feature do plano. */
const ACTION_FEATURES: Record<string, FeatureId> = {
  'plan-next': 'monthPlanning',
  today: 'finance',
  assistant: 'aiAssistant',
};

const ROUTE_ICONS = new Map<string, LucideIcon>(
  [...MAIN_NAV, ...SETTINGS_NAV].map((n) => [n.href, n.icon]),
);

export function CommandPalette() {
  const { isCommandPaletteOpen } = useLifeOs();
  const { shouldRender, isVisible } = useAnimatedPresence(isCommandPaletteOpen, 190);
  if (!shouldRender || typeof document === 'undefined') return null;
  return createPortal(<CommandPaletteDialog isVisible={isVisible} />, document.body);
}

function CommandPaletteDialog({ isVisible }: { isVisible: boolean }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [visualViewportHeight, setVisualViewportHeight] = useState<number | null>(null);

  const {
    accountProfile,
    setCommandPaletteOpen,
    setQuickAddOpen,
    setSelectedMonthKey,
    selectedMonthKey,
    financeData,
    routineData,
    density,
    setDensity,
    theme,
    setTheme,
    canUndo,
    lastUndoLabel,
    undo,
    openPlanMonth,
    entitlements,
  } = useLifeOs();

  const isCurrentlyDark =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof document !== 'undefined' &&
      document.documentElement.classList.contains('dark'));

  const isEn = accountProfile.language === 'en';

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => {
      window.clearTimeout(t);
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Acompanha a altura visível real no iOS/Android quando o teclado virtual abre
  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const syncHeight = () => {
      if (window.innerWidth < 640) {
        setVisualViewportHeight(Math.round(vv.height));
      } else {
        setVisualViewportHeight(null);
      }
    };
    syncHeight();
    vv.addEventListener('resize', syncHeight);
    vv.addEventListener('scroll', syncHeight);
    return () => {
      vv.removeEventListener('resize', syncHeight);
      vv.removeEventListener('scroll', syncHeight);
    };
  }, []);

  const nextMonth = shiftMonthKey(selectedMonthKey, 1);
  const todayMonth = getCurrentMonthKey();
  const allowDemoActions = isLocalDemoAllowed();

  const index = useMemo(() => {
    const lang = accountProfile.language;
    const actions: SearchEntry[] = [
      {
        id: 'act-assistant',
        kind: 'action',
        actionId: 'assistant',
        title: entitlements.can('aiAssistant')
          ? isEn
            ? 'Open AI Assistant'
            : 'Abrir Assistente IA'
          : isEn
            ? 'AI Assistant (activate add-on)'
            : 'Assistente IA (ativar add-on)',
        subtitle: isEn
          ? 'Ask about your data or propose changes with preview'
          : 'Pergunte sobre seus dados ou proponha ações com prévia',
        keywords: 'ia ai copiloto sugestões planejar automação assistant',
      },
      {
        id: 'act-quick-add',
        kind: 'action',
        actionId: 'quick-add',
        title: isEn ? 'Smart Quick Add' : 'Captura rápida (Smart Quick Add)',
        subtitle: isEn
          ? 'e.g., "Lunch 35 card" or "Deposit 500 emergency"'
          : 'Ex.: "almoço 35 vr" ou "aporte 500 reserva"',
        keywords: 'novo adicionar lançamento quick add new',
      },
      {
        id: 'act-today',
        kind: 'action',
        actionId: 'today',
        title: isEn
          ? `Go to current month (${getMonthLabel(todayMonth, lang)})`
          : `Ir para o mês atual (${getMonthLabel(todayMonth, lang)})`,
        keywords: 'hoje atual today current',
      },
      {
        id: 'act-plan-next',
        kind: 'action',
        actionId: 'plan-next',
        title: isEn
          ? `Plan ${getMonthLabel(nextMonth, lang)}`
          : `Planejar ${getMonthLabel(nextMonth, lang)}`,
        subtitle: isEn
          ? 'Create future month from recurrences or template'
          : 'Criar mês futuro por recorrências ou template',
        keywords: 'planejar criar mês futuro próximo orçamento plan month',
      },
      ...(canUndo
        ? [
            {
              id: 'act-undo',
              kind: 'action' as const,
              actionId: 'undo',
              title: isEn
                ? `Undo: ${lastUndoLabel ?? 'last action'}`
                : `Desfazer: ${lastUndoLabel ?? 'última ação'}`,
              keywords: 'voltar ctrl z undo',
            },
          ]
        : []),
      {
        id: 'act-theme',
        kind: 'action',
        actionId: 'theme',
        title: isCurrentlyDark
          ? isEn
            ? 'Switch to light theme'
            : 'Mudar para tema claro'
          : isEn
            ? 'Switch to dark theme'
            : 'Mudar para tema escuro',
        keywords: 'tema dark light aparência modo claro escuro theme',
      },
      {
        id: 'act-density',
        kind: 'action',
        actionId: 'density',
        title:
          density === 'comfortable'
            ? isEn
              ? 'Compact density'
              : 'Densidade compacta'
            : isEn
              ? 'Comfortable density'
              : 'Densidade confortável',
        keywords: 'aparência espaçamento density',
      },
      ...(allowDemoActions
        ? [
            {
              id: 'act-plan',
              kind: 'action' as const,
              actionId: 'plan',
              title: isEn ? 'Switch plan (dev mode)' : 'Trocar plano (modo dev)',
              subtitle: isEn
                ? 'Finance, Routine, Complete, and AI & Automations'
                : 'Finanças, Rotina, Completo e IA & Automações',
              keywords: 'plano upgrade assinatura recursos plan',
            },
          ]
        : []),
    ];
    const months: SearchEntry[] = [];
    for (let delta = -12; delta <= 13; delta += 1) {
      const key = shiftMonthKey(todayMonth, delta);
      const rec = financeData.months[key];
      const count = rec ? rec.incomes.length + rec.expenses.length : 0;
      months.push({
        id: `month-${key}`,
        kind: 'month',
        title: getMonthLabel(key, lang),
        subtitle:
          count > 0
            ? isEn
              ? `${count} transactions`
              : `${count} lançamentos`
            : rec?.planned
              ? isEn
                ? 'Planned, no transactions'
                : 'Planejado, sem lançamentos'
              : isEn
                ? 'No data'
                : 'Sem dados',
        monthKey: key,
        keywords: key,
      });
    }
    return applySearchEntitlements(
      [...buildSearchIndex(financeData, routineData, actions), ...months],
      entitlements.can,
      ACTION_FEATURES,
    );
  }, [
    accountProfile.language,
    isEn,
    financeData,
    routineData,
    canUndo,
    lastUndoLabel,
    isCurrentlyDark,
    density,
    nextMonth,
    todayMonth,
    entitlements,
    allowDemoActions,
  ]);

  const results = useMemo(() => filterSearchEntries(index, query, 60), [index, query]);

  // Agrupa preservando a ordem de relevância
  const grouped = useMemo(() => {
    const groups: Array<{
      kind: SearchEntryKind;
      items: Array<{ entry: SearchEntry; flatIndex: number }>;
    }> = [];
    results.forEach((entry, flatIndex) => {
      let group = groups.find((g) => g.kind === entry.kind);
      if (!group) {
        group = { kind: entry.kind, items: [] };
        groups.push(group);
      }
      group.items.push({ entry, flatIndex });
    });
    return groups;
  }, [results]);

  // Ordem visual = ordem dos grupos
  const visualOrder = useMemo(
    () => grouped.flatMap((g) => g.items.map((i) => i.flatIndex)),
    [grouped],
  );

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>('[data-active="true"]');
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const close = () => setCommandPaletteOpen(false);

  const run = (entry: SearchEntry) => {
    close();
    // Item fora do plano: leva à tela de planos em vez de abrir algo bloqueado
    if (entry.lockedFeature && entry.actionId !== 'assistant') {
      router.push('/settings/plan');
      return;
    }
    switch (entry.actionId) {
      case 'assistant':
        router.push('/assistant');
        return;
      case 'plan':
        router.push('/settings/plan');
        return;
      case 'quick-add':
        setQuickAddOpen(true);
        return;
      case 'undo':
        undo();
        return;
      case 'theme':
        setTheme(isCurrentlyDark ? 'light' : 'dark');
        return;
      case 'density':
        setDensity(density === 'comfortable' ? 'compact' : 'comfortable');
        return;
      case 'plan-next':
        openPlanMonth(nextMonth);
        return;
      case 'today':
        setSelectedMonthKey(todayMonth);
        return;
    }
    if (entry.monthKey) setSelectedMonthKey(entry.monthKey as MonthKey);
    if (entry.href) router.push(entry.href);
    else if (entry.kind === 'month') router.push('/finances');
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (visualOrder.length === 0) return;
    const pos = Math.max(0, visualOrder.indexOf(activeIndex));
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex(visualOrder[(pos + 1) % visualOrder.length]);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex(visualOrder[(pos - 1 + visualOrder.length) % visualOrder.length]);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const entry = results[activeIndex];
      if (entry) run(entry);
    }
  };

  const iconFor = (entry: SearchEntry): LucideIcon => {
    if (entry.kind === 'route' && entry.href) return ROUTE_ICONS.get(entry.href) ?? FileText;
    if (entry.actionId === 'theme') return isCurrentlyDark ? Sun : Moon;
    if (entry.actionId === 'undo') return Undo2;
    if (entry.actionId === 'density') return Rows3;
    if (entry.actionId === 'plan-next') return CalendarPlus;
    if (entry.actionId === 'today') return CalendarDays;
    if (entry.actionId === 'assistant') return Sparkles;
    if (entry.actionId === 'plan' || entry.lockedFeature) return entry.lockedFeature ? Lock : Gem;
    return KIND_ICONS[entry.kind];
  };

  return (
    <div
      className={cn(
        'fixed inset-0 z-[70] flex h-dvh max-h-dvh items-start justify-center overflow-hidden pt-[env(safe-area-inset-top)] sm:px-4 sm:pt-[14vh]',
        !isVisible && 'pointer-events-none',
      )}
      style={
        visualViewportHeight !== null
          ? { height: `${visualViewportHeight}px`, maxHeight: `${visualViewportHeight}px` }
          : undefined
      }
      onKeyDown={onKeyDown}
    >
      {/* Backdrop com blur suave */}
      <div
        className={cn(
          'fixed inset-0 bg-slate-950/50 backdrop-blur-sm transition-opacity duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]',
          isVisible ? 'opacity-100' : 'opacity-0',
        )}
        onClick={close}
        aria-hidden="true"
      />

      {/* Full-height no mobile (< sm) com busca fixa no topo acima do teclado / modal centralizado no desktop */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEn ? 'Global search and commands' : 'Busca global e comandos'}
        className={cn(
          'relative z-10 flex h-full max-h-full w-full flex-col overflow-hidden rounded-none border-0 bg-[var(--bg-surface)] pb-[env(safe-area-inset-bottom)] shadow-2xl sm:h-auto sm:max-h-[72dvh] sm:max-w-xl sm:rounded-2xl sm:border sm:border-[var(--border-subtle)] sm:pb-0',
          'transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]',
          isVisible
            ? 'translate-y-0 scale-100 opacity-100'
            : 'translate-y-2 scale-[0.98] opacity-0',
        )}
      >
        {/* Barra de busca fixa no topo (nunca desce para trás do teclado) */}
        <div className="flex shrink-0 items-center gap-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 transition-colors focus-within:border-[var(--border-strong)]">
          <Search
            className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="command-results"
            aria-activedescendant={
              results[activeIndex] ? `cmd-${results[activeIndex].id}` : undefined
            }
            data-no-focus-ring="true"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder={
              isEn ? 'Search or run a command…' : 'Buscar ou executar uma ação…'
            }
            className="h-13 w-full border-0 bg-transparent text-base text-[var(--text-primary)] outline-none ring-0 placeholder:text-[var(--text-muted)] focus:border-0 focus:outline-none focus:ring-0 focus-visible:outline-none sm:h-12 md:text-sm"
          />

          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setActiveIndex(0);
                inputRef.current?.focus();
              }}
              aria-label={isEn ? 'Clear search' : 'Limpar busca'}
              className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          {/* Mobile: botão Cancelar limpo */}
          <button
            type="button"
            onClick={close}
            className="shrink-0 cursor-pointer rounded-lg px-2 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] sm:hidden"
          >
            {isEn ? 'Cancel' : 'Cancelar'}
          </button>

          {/* Desktop: tecla Esc */}
          <button
            type="button"
            onClick={close}
            className="hidden shrink-0 cursor-pointer sm:inline-flex"
            aria-label="Fechar busca"
          >
            <Kbd>Esc</Kbd>
          </button>
        </div>

        {/* Lista de resultados com scroll fluido e scrollbar fina */}
        <div
          ref={listRef}
          id="command-results"
          role="listbox"
          className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain touch-pan-y px-2.5 pb-4 pt-3 sm:px-3"
        >
          {results.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                <Search className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {isEn ? `No results for “${query}”` : `Nenhum resultado para “${query}”`}
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                {isEn
                  ? 'Try searching for a page, month, transaction, or action.'
                  : 'Tente buscar por uma página, mês, lançamento ou ação.'}
              </p>
            </div>
          ) : (
            grouped.map((group) => (
              <div key={group.kind} className="space-y-0.5">
                <p className="px-3 pb-1.5 pt-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {isEn ? SEARCH_GROUP_LABELS_EN[group.kind] : SEARCH_GROUP_LABELS[group.kind]}
                </p>
                {group.items.map(({ entry, flatIndex }) => {
                  const Icon = iconFor(entry);
                  const active = flatIndex === activeIndex;
                  return (
                    <button
                      key={entry.id}
                      id={`cmd-${entry.id}`}
                      type="button"
                      role="option"
                      aria-selected={active}
                      data-active={active}
                      onMouseMove={() => setActiveIndex(flatIndex)}
                      onClick={() => run(entry)}
                      className={cn(
                        'flex min-h-[46px] w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors sm:min-h-[42px]',
                        active
                          ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border',
                          entry.kind === 'income'
                            ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                            : entry.kind === 'expense'
                              ? 'border-rose-500/20 bg-rose-500/10 text-rose-600 dark:text-rose-300'
                              : entry.actionId === 'assistant'
                                ? 'border-violet-500/20 bg-violet-500/10 text-violet-600 dark:text-violet-300'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]',
                        )}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-[var(--text-primary)]">
                          {entry.title}
                        </span>
                        {entry.subtitle && (
                          <span className="block truncate text-xs text-[var(--text-muted)] tabular-nums">
                            {entry.subtitle}
                          </span>
                        )}
                      </span>
                      {active && (
                        <CornerDownLeft
                          className="hidden h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] sm:block"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Rodapé de atalhos apenas no desktop */}
        <div className="hidden items-center gap-4 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-4 py-2 text-[11px] text-[var(--text-muted)] sm:flex">
          <span className="flex items-center gap-1">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> {isEn ? 'navigate' : 'navegar'}
          </span>
          <span className="flex items-center gap-1">
            <Kbd>↵</Kbd> {isEn ? 'open' : 'abrir'}
          </span>
          <span className="flex items-center gap-1">
            <Kbd>⌘J</Kbd> {isEn ? 'quick add' : 'captura rápida'}
          </span>
          <span className="ml-auto tabular-nums">
            {results.length} {isEn ? 'results' : 'resultados'}
          </span>
        </div>
      </div>
    </div>
  );
}
