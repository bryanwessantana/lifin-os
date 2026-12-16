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
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Kbd } from '@/components/ui/Kbd';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import { getCurrentMonthKey, getMonthLabel, shiftMonthKey } from '@/lib/months';
import {
  applySearchEntitlements,
  buildSearchIndex,
  filterSearchEntries,
  SEARCH_GROUP_LABELS,
  type SearchEntry,
  type SearchEntryKind,
} from '@/lib/search';
import type { FeatureId } from '@/lib/plans';
import type { MonthKey } from '@/types/finance';
import { MAIN_NAV, SETTINGS_NAV } from './navigation';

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
  // Montado a cada abertura: busca e seleção começam zeradas
  return isCommandPaletteOpen ? <CommandPaletteDialog /> : null;
}

function CommandPaletteDialog() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const {
    setCommandPaletteOpen,
    setQuickAddOpen,
    setSelectedMonthKey,
    selectedMonthKey,
    financeData,
    routineData,
    density,
    setDensity,
    theme,
    toggleTheme,
    canUndo,
    lastUndoLabel,
    undo,
    openPlanMonth,
    entitlements,
    setAssistantOpen,
  } = useLifeOs();

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const nextMonth = shiftMonthKey(selectedMonthKey, 1);
  const todayMonth = getCurrentMonthKey();

  const index = useMemo(() => {
    const actions: SearchEntry[] = [
      { id: 'act-assistant', kind: 'action', actionId: 'assistant', title: entitlements.can('aiAssistant') ? 'Abrir Assistente / Planejador IA' : 'Assistente IA (ativar add-on)', subtitle: 'Sugestões com prévia, aplicar em 1 clique e desfazer', keywords: 'ia ai copiloto sugestões planejar automação' },
      { id: 'act-plan', kind: 'action', actionId: 'plan', title: 'Trocar plano de teste', subtitle: 'Finanças, Rotina, Completo e IA & Automações', keywords: 'plano upgrade assinatura recursos' },
      { id: 'act-quick-add', kind: 'action', actionId: 'quick-add', title: 'Captura rápida (Smart Quick Add)', subtitle: 'Ex.: "almoço 35 vr"', keywords: 'novo adicionar lançamento' },
      ...(canUndo
        ? [{ id: 'act-undo', kind: 'action' as const, actionId: 'undo', title: `Desfazer: ${lastUndoLabel ?? 'última ação'}`, keywords: 'voltar ctrl z' }]
        : []),
      { id: 'act-theme', kind: 'action', actionId: 'theme', title: `Mudar para tema ${theme === 'dark' ? 'claro' : 'escuro'}`, keywords: 'tema dark light aparência' },
      { id: 'act-density', kind: 'action', actionId: 'density', title: `Densidade ${density === 'comfortable' ? 'compacta' : 'confortável'}`, keywords: 'aparência espaçamento' },
      { id: 'act-plan-next', kind: 'action', actionId: 'plan-next', title: `Planejar ${getMonthLabel(nextMonth)}`, subtitle: 'Criar mês futuro do zero, por recorrências ou template', keywords: 'planejar criar mês futuro próximo orçamento' },
      { id: 'act-today', kind: 'action', actionId: 'today', title: `Ir para o mês atual (${getMonthLabel(todayMonth)})`, keywords: 'hoje atual' },
    ];
    const months: SearchEntry[] = [];
    for (let delta = -12; delta <= 13; delta += 1) {
      const key = shiftMonthKey(todayMonth, delta);
      const rec = financeData.months[key];
      const count = rec ? rec.incomes.length + rec.expenses.length : 0;
      months.push({
        id: `month-${key}`,
        kind: 'month',
        title: getMonthLabel(key),
        subtitle: count > 0 ? `${count} lançamentos` : rec?.planned ? 'Planejado, sem lançamentos' : 'Sem dados',
        monthKey: key,
        keywords: key,
      });
    }
    return applySearchEntitlements(
      [...buildSearchIndex(financeData, routineData, actions), ...months],
      entitlements.can,
      ACTION_FEATURES,
    );
  }, [financeData, routineData, canUndo, lastUndoLabel, theme, density, nextMonth, todayMonth, entitlements]);

  const results = useMemo(() => filterSearchEntries(index, query, 60), [index, query]);

  // Agrupa preservando a ordem de relevância
  const grouped = useMemo(() => {
    const groups: Array<{ kind: SearchEntryKind; items: Array<{ entry: SearchEntry; flatIndex: number }> }> = [];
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
  const visualOrder = useMemo(() => grouped.flatMap((g) => g.items.map((i) => i.flatIndex)), [grouped]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>('[data-active="true"]');
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const close = () => setCommandPaletteOpen(false);

  const run = (entry: SearchEntry) => {
    close();
    // Item fora do plano: leva à tela de planos em vez de abrir algo bloqueado
    if (entry.lockedFeature && entry.actionId !== 'assistant') {
      router.push('/configuracoes/plano');
      return;
    }
    switch (entry.actionId) {
      case 'assistant':
        setAssistantOpen(true);
        return;
      case 'plan':
        router.push('/configuracoes/plano');
        return;
      case 'quick-add':
        setQuickAddOpen(true);
        return;
      case 'undo':
        undo();
        return;
      case 'theme':
        toggleTheme();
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
    else if (entry.kind === 'month') router.push('/financeiro');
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
    if (entry.actionId === 'theme') return theme === 'dark' ? Sun : Moon;
    if (entry.actionId === 'undo') return Undo2;
    if (entry.actionId === 'density') return Rows3;
    if (entry.actionId === 'plan-next') return CalendarPlus;
    if (entry.actionId === 'today') return CalendarDays;
    if (entry.actionId === 'assistant') return Sparkles;
    if (entry.actionId === 'plan' || entry.lockedFeature) return entry.lockedFeature ? Lock : Gem;
    return KIND_ICONS[entry.kind];
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center px-3 pt-[10vh] sm:px-4 sm:pt-[14vh]" onKeyDown={onKeyDown}>
      <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px] animate-fade-in" onClick={close} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Busca global e comandos"
        className="relative z-10 flex max-h-[75vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl animate-fade-in"
      >
        <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-4">
          <Search className="h-4.5 w-4.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="command-results"
            aria-activedescendant={results[activeIndex] ? `cmd-${results[activeIndex].id}` : undefined}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Buscar páginas, lançamentos, metas, tarefas, hábitos ou ações…"
            className="h-12 w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button type="button" onClick={close} className="shrink-0" aria-label="Fechar busca">
            <Kbd>Esc</Kbd>
          </button>
        </div>

        <div ref={listRef} id="command-results" role="listbox" className="flex-1 overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12 text-center">
              <Search className="h-5 w-5 text-[var(--text-muted)]" aria-hidden="true" />
              <p className="text-sm text-[var(--text-secondary)]">Nada encontrado para “{query}”.</p>
            </div>
          ) : (
            grouped.map((group) => (
              <div key={group.kind} className="pb-1.5">
                <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {SEARCH_GROUP_LABELS[group.kind]}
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
                        'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors',
                        active ? 'bg-cyan-500/12' : 'hover:bg-[var(--bg-elevated)]',
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1',
                          entry.kind === 'income'
                            ? 'bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-300'
                            : entry.kind === 'expense'
                              ? 'bg-rose-500/10 text-rose-600 ring-rose-500/20 dark:text-rose-300'
                              : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] ring-[var(--border-subtle)]',
                        )}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-[var(--text-primary)]">{entry.title}</span>
                        {entry.subtitle && (
                          <span className="block truncate text-xs text-[var(--text-muted)] tabular-nums">{entry.subtitle}</span>
                        )}
                      </span>
                      {active && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="hidden items-center gap-4 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-4 py-2 text-[11px] text-[var(--text-muted)] sm:flex">
          <span className="flex items-center gap-1"><Kbd>↑</Kbd><Kbd>↓</Kbd> navegar</span>
          <span className="flex items-center gap-1"><Kbd>↵</Kbd> abrir</span>
          <span className="flex items-center gap-1"><Kbd>/</Kbd> buscar</span>
          <span className="flex items-center gap-1"><Kbd>⌘J</Kbd> captura rápida</span>
          <span className="ml-auto tabular-nums">{results.length} resultados</span>
        </div>
      </div>
    </div>
  );
}
