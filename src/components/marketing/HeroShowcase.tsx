'use client';

import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'framer-motion';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarCheck,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Command,
  LayoutDashboard,
  Mic,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import {
  AnimatedCounter,
  EASE_EXPO,
} from '@/components/marketing/MotionPrimitives';
import { cn } from '@/lib/cn';

type ShowcaseTabId = 'overview' | 'assistant' | 'routine';

const SHOWCASE_TABS: Array<{
  id: ShowcaseTabId;
  label: string;
  mobileLabel: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Visão Geral', mobileLabel: 'Geral', icon: LayoutDashboard },
  { id: 'assistant', label: 'Assistente IA', mobileLabel: 'Assistente IA', icon: Sparkles },
  { id: 'routine', label: 'Rotina Semanal', mobileLabel: 'Rotina', icon: CalendarCheck },
];

const MONTHLY_SERIES = [
  { month: 'Jul', pct: 58, value: 'R$ 1.720' },
  { month: 'Ago', pct: 66, value: 'R$ 1.980' },
  { month: 'Set', pct: 61, value: 'R$ 1.840' },
  { month: 'Out', pct: 74, value: 'R$ 2.310' },
  { month: 'Nov', pct: 81, value: 'R$ 2.490' },
  { month: 'Dez', pct: 94, value: 'R$ 2.840' },
];

const RECENT_TX = [
  {
    title: 'Almoço · VR',
    category: 'Alimentação',
    amount: '-R$ 35,00',
    status: 'Pago',
    positive: false,
  },
  {
    title: 'Reserva de Segurança',
    category: 'Metas · Aporte',
    amount: '+R$ 500,00',
    status: 'Confirmado',
    positive: true,
  },
  {
    title: 'Internet Fibra',
    category: 'Serviços · Fixo',
    amount: '-R$ 149,90',
    status: 'Pago',
    positive: false,
  },
  {
    title: 'Projeto Consultoria',
    category: 'Entrada · Pix',
    amount: '+R$ 1.200,00',
    status: 'Recebido',
    positive: true,
  },
];

const DAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'] as const;

const INITIAL_HABITS: Array<{
  id: string;
  label: string;
  days: boolean[];
}> = [
  { id: 'treino', label: 'Treino 45 min', days: [true, true, false, true, true, true, false] },
  { id: 'leitura', label: 'Ler 20 min', days: [true, true, true, true, false, true, true] },
  { id: 'financas', label: 'Revisar gastos', days: [true, false, true, true, true, false, true] },
  { id: 'estudo', label: 'Estudo focado', days: [true, true, true, false, true, true, false] },
];

export function HeroShowcase() {
  const prefersReduced = useReducedMotion();
  const showcaseRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: showcaseRef,
    offset: ['start end', 'end start'],
  });
  const showcaseY = useTransform(scrollYProgress, [0, 0.5, 1], [18, 0, -14]);
  const showcaseScale = useTransform(scrollYProgress, [0, 0.35], [0.975, 1]);

  const [activeTab, setActiveTab] = useState<ShowcaseTabId>('overview');
  const [aiMode, setAiMode] = useState<'receipt' | 'voice'>('receipt');
  const [aiConfirmed, setAiConfirmed] = useState(false);
  const [habits, setHabits] = useState(INITIAL_HABITS);

  const toggleHabitDay = (habitId: string, dayIdx: number) => {
    setHabits((prev) =>
      prev.map((h) =>
        h.id === habitId
          ? { ...h, days: h.days.map((done, idx) => (idx === dayIdx ? !done : done)) }
          : h,
      ),
    );
  };

  const totalChecks = habits.reduce((acc, h) => acc + h.days.filter(Boolean).length, 0);
  const totalSlots = habits.length * DAYS.length;
  const adherencePercent = Math.round((totalChecks / totalSlots) * 100);

  return (
    <section
      id="produto"
      className="relative scroll-mt-20 overflow-hidden pt-10 pb-20 sm:pt-14 sm:pb-24 md:scroll-mt-24 lg:pt-16"
    >
      {/* Fundo arquitetônico: grid sutil + glow radial */}
      <div
        aria-hidden="true"
        className="lifin-hero-grid pointer-events-none absolute inset-x-0 top-0 h-[560px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-[-120px] left-1/2 h-[420px] w-[760px] -translate-x-1/2 rounded-full bg-gradient-to-b from-cyan-500/14 via-emerald-500/8 to-transparent blur-3xl dark:from-cyan-500/18 dark:via-emerald-500/10"
      />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Hero Centralizado */}
        <div className="mx-auto max-w-3xl text-center">
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: EASE_EXPO }}
            className="inline-flex max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-3 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] shadow-xs backdrop-blur sm:px-3.5 sm:text-xs"
          >
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
            <span>Sincronizado na nuvem</span>
            <span className="text-[var(--border-strong)]" aria-hidden="true">
              ·
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-cyan-600 dark:text-cyan-400">
              <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
              IA Multimodal
            </span>
          </motion.div>

          <motion.h1
            initial={prefersReduced ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.06, ease: EASE_EXPO }}
            className="mt-5 text-[2rem] leading-[1.1] font-bold tracking-[-0.035em] text-[var(--text-primary)] sm:mt-6 sm:text-5xl lg:text-6xl"
          >
            Seu dinheiro, suas metas e sua rotina operando{' '}
            <span className="bg-gradient-to-r from-cyan-600 to-emerald-600 bg-clip-text text-transparent dark:from-cyan-400 dark:to-emerald-400">
              em sincronia.
            </span>
          </motion.h1>

          <motion.p
            initial={prefersReduced ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.12, ease: EASE_EXPO }}
            className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)] sm:mt-5 sm:text-lg"
          >
            Envie a foto de um comprovante, fale no microfone ou lance em um comando. O LiFin OS
            unifica caixa mensal, objetivos financeiros e consistência semanal em um só workspace.
          </motion.p>

          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.18, ease: EASE_EXPO }}
            className="mt-7 flex flex-col items-stretch justify-center gap-3 sm:mt-8 sm:flex-row sm:items-center"
          >
            <Link
              href="/login"
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#111827] px-6 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#1f2937] dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100 sm:w-auto"
            >
              <span>Testar 14 dias grátis</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>

            <a
              href="#produto-showcase"
              onClick={(e) => {
                e.preventDefault();
                const target = document.getElementById('produto-showcase');
                if (target) {
                  target.scrollIntoView({
                    behavior: prefersReduced ? 'auto' : 'smooth',
                    block: 'start',
                  });
                }
              }}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] sm:w-auto"
            >
              <span>Explorar o app</span>
              <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            </a>
          </motion.div>

          <motion.div
            initial={prefersReduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.25 }}
            className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-center text-xs text-[var(--text-muted)]"
          >
            <span className="inline-flex items-center justify-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
              <span>14 dias grátis · cobrança só no 15º dia se não cancelar antes</span>
            </span>
            <span className="hidden items-center gap-1.5 sm:inline-flex">
              <Command className="h-3.5 w-3.5 text-cyan-500" aria-hidden="true" />
              Google ou Microsoft 365 ·{' '}
              <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-primary)]">
                ⌘K
              </kbd>
            </span>
          </motion.div>
        </div>

        {/* Showcase Interativo Panorâmico */}
        <motion.div
          id="produto-showcase"
          ref={showcaseRef}
          style={prefersReduced ? undefined : { y: showcaseY, scale: showcaseScale }}
          className="mt-14 scroll-mt-20 sm:mt-20 md:scroll-mt-24"
        >
          <div className="overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[0_24px_70px_-24px_rgba(15,23,42,0.22)] dark:shadow-[0_28px_80px_-24px_rgba(0,0,0,0.75)]">
            {/* Barra superior estilo Linear / Raycast */}
            <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="flex min-w-0 items-center justify-between gap-3 sm:justify-start">
                <div className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--border-strong)]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--border-strong)]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--border-strong)]" />
                </div>
                <span className="truncate rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-muted)]">
                  lifin-os.app · Dezembro 2026
                </span>
              </div>

              {/* Abas clicáveis com indicador deslizante layoutId */}
              <div
                role="tablist"
                aria-label="Visualizações interativas do LiFin OS"
                className="scrollbar-none flex w-full items-center gap-1 overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 sm:w-auto"
              >
                {SHOWCASE_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(tab.id)}
                      className={cn(
                        'relative flex min-h-[36px] shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                        active
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]',
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="hero-showcase-tab"
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                          className="absolute inset-0 rounded-lg bg-[var(--bg-subtle)] shadow-2xs"
                        />
                      )}
                      <Icon
                        className={cn(
                          'relative z-10 h-3.5 w-3.5 shrink-0',
                          active ? 'text-cyan-600 dark:text-cyan-400' : 'text-[var(--text-muted)]',
                        )}
                        aria-hidden="true"
                      />
                      <span className="relative z-10 sm:hidden">{tab.mobileLabel}</span>
                      <span className="relative z-10 hidden sm:inline">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Corpo do Showcase com AnimatePresence */}
            <div className="min-h-[390px] p-4 sm:min-h-[420px] sm:p-6 lg:p-7">
              <AnimatePresence mode="wait">
                {activeTab === 'overview' && (
                  <motion.div
                    key="tab-overview"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.24, ease: EASE_EXPO }}
                    className="space-y-5"
                  >
                    {/* 3 KPIs Animados */}
                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                      <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-4">
                        <div className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)]">
                          <span>Sobra do mês</span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                            <TrendingUp className="h-3 w-3" aria-hidden="true" />
                            +14,2%
                          </span>
                        </div>
                        <p className="mt-2 text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400 sm:text-3xl">
                          <AnimatedCounter value={2840} prefix="R$ " />
                        </p>
                        <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                          Taxa de poupança de <span className="font-mono font-semibold text-[var(--text-secondary)]">32,8%</span>
                        </p>
                      </div>

                      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/75 p-4">
                        <div className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)]">
                          <span>Entradas</span>
                          <ArrowUpRight className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                        </div>
                        <p className="mt-2 text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                          <AnimatedCounter value={8650} prefix="R$ " />
                        </p>
                        <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                          Salário + projetos recebidos
                        </p>
                      </div>

                      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/75 p-4">
                        <div className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)]">
                          <span>Saídas</span>
                          <ArrowDownRight className="h-4 w-4 text-rose-500" aria-hidden="true" />
                        </div>
                        <p className="mt-2 text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                          <AnimatedCounter value={5810} prefix="R$ " />
                        </p>
                        <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                          Fixos, variáveis e aportes
                        </p>
                      </div>
                    </div>

                    {/* Mini-gráfico anual + Lançamentos recentes */}
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                      {/* Evolução anual */}
                      <div className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/55 p-4 lg:col-span-5">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-semibold text-[var(--text-primary)]">
                              Evolução da sobra (6 meses)
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              Crescimento consistente mês a mês
                            </p>
                          </div>
                          <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] font-semibold text-cyan-600 dark:text-cyan-400">
                            2026
                          </span>
                        </div>

                        <div className="mt-6 grid h-36 grid-cols-6 items-end gap-2.5 pt-2">
                          {MONTHLY_SERIES.map((item, idx) => {
                            const isCurrent = idx === MONTHLY_SERIES.length - 1;
                            return (
                              <div
                                key={item.month}
                                className="group flex h-full flex-col items-center justify-end gap-1.5"
                              >
                                <span className="font-mono text-[10px] font-medium text-[var(--text-muted)] opacity-0 transition-opacity group-hover:opacity-100">
                                  {item.value.replace('R$ ', '')}
                                </span>
                                <motion.div
                                  initial={prefersReduced ? false : { scaleY: 0 }}
                                  animate={{ scaleY: 1 }}
                                  transition={{
                                    duration: 0.55,
                                    delay: idx * 0.06,
                                    ease: EASE_EXPO,
                                  }}
                                  style={{ height: `${item.pct}%`, transformOrigin: 'bottom' }}
                                  className={cn(
                                    'w-full rounded-t-lg transition-colors',
                                    isCurrent
                                      ? 'bg-gradient-to-t from-cyan-600 to-emerald-400 dark:from-cyan-500 dark:to-emerald-400'
                                      : 'bg-[var(--border-strong)]/60 group-hover:bg-cyan-500/60',
                                  )}
                                />
                                <span
                                  className={cn(
                                    'font-mono text-[11px]',
                                    isCurrent
                                      ? 'font-semibold text-[var(--text-primary)]'
                                      : 'text-[var(--text-muted)]',
                                  )}
                                >
                                  {item.month}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Lançamentos recentes */}
                      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/55 p-4 lg:col-span-7">
                        <div className="flex items-center justify-between gap-2 pb-3">
                          <p className="text-xs font-semibold text-[var(--text-primary)]">
                            Lançamentos recentes
                          </p>
                          <span className="font-mono text-[11px] text-[var(--text-muted)]">
                            Sincronizado agora
                          </span>
                        </div>

                        <ul className="divide-y divide-[var(--border-subtle)]">
                          {RECENT_TX.map((tx) => (
                            <li
                              key={tx.title}
                              className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-0"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                                  {tx.title}
                                </p>
                                <p className="truncate text-xs text-[var(--text-muted)]">
                                  {tx.category}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-3">
                                <span className="hidden rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] sm:inline-flex">
                                  {tx.status}
                                </span>
                                <span
                                  className={cn(
                                    'font-mono text-sm font-semibold tabular-nums',
                                    tx.positive
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-[var(--text-primary)]',
                                  )}
                                >
                                  {tx.amount}
                                </span>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </motion.div>
                )}

                {activeTab === 'assistant' && (
                  <motion.div
                    key="tab-assistant"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.24, ease: EASE_EXPO }}
                    className="mx-auto max-w-3xl space-y-5"
                  >
                    {/* Seletor de entrada multimodal */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="scrollbar-none inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1">
                        {(
                          [
                            { id: 'receipt', label: 'Foto de comprovante', icon: Camera },
                            { id: 'voice', label: 'Áudio no microfone', icon: Mic },
                          ] as const
                        ).map((opt) => {
                          const Icon = opt.icon;
                          const selected = aiMode === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                setAiMode(opt.id);
                                setAiConfirmed(false);
                              }}
                              className={cn(
                                'relative flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors sm:px-3 sm:text-xs',
                                selected
                                  ? 'text-[var(--text-primary)]'
                                  : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]',
                              )}
                            >
                              {selected && (
                                <motion.span
                                  layoutId="ai-demo-mode"
                                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                                  className="absolute inset-0 rounded-lg bg-[var(--bg-surface)] shadow-2xs"
                                />
                              )}
                              <Icon className="relative z-10 h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                              <span className="relative z-10">{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      <span className="font-mono text-[11px] text-[var(--text-muted)]">
                        Prévia obrigatória · Clique para testar
                      </span>
                    </div>

                    {/* Mensagem do usuário */}
                    <div className="flex justify-end">
                      <div className="max-w-md rounded-2xl rounded-tr-sm border border-cyan-500/25 bg-cyan-500/10 px-4 py-3 text-sm text-[var(--text-primary)]">
                        {aiMode === 'receipt' ? (
                          <div className="space-y-2">
                            <div className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/25 bg-[var(--bg-surface)]/80 px-2.5 py-1.5 text-xs font-medium">
                              <Camera className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                              <span className="font-mono">nota-almoco.jpg</span>
                              <span className="text-[var(--text-muted)]">420 KB</span>
                            </div>
                            <p className="text-xs text-[var(--text-secondary)]">
                              Registra esse almoço no meu VR de hoje.
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-cyan-600 text-white dark:bg-cyan-500 dark:text-slate-950">
                                <Mic className="h-3 w-3" aria-hidden="true" />
                              </span>
                              <div className="flex items-center gap-1" aria-hidden="true">
                                {[10, 18, 12, 22, 14, 19, 9, 15].map((h, i) => (
                                  <span
                                    key={i}
                                    style={{ height: `${h}px` }}
                                    className="w-1 rounded-full bg-cyan-600/70 dark:bg-cyan-400/70"
                                  />
                                ))}
                              </div>
                              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                                0:04
                              </span>
                            </div>
                            <p className="text-xs text-[var(--text-secondary)]">
                              “Lança 35 reais de almoço no VR, já pago hoje.”
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Resposta da IA com card de Prévia / Confirmação */}
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-4 sm:p-5">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-600 dark:text-cyan-400">
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                        <span>Assistente LiFin OS</span>
                        <span className="font-mono text-[11px] font-normal text-[var(--text-muted)]">
                          · Extração automática
                        </span>
                      </div>

                      <p className="mt-2.5 text-sm text-[var(--text-secondary)]">
                        Identifiquei o lançamento abaixo. Revise os campos antes de salvar na sua
                        conta:
                      </p>

                      {/* Card estruturado de prévia */}
                      <div className="mt-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                        <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                          <div>
                            <p className="text-[var(--text-muted)]">Descrição</p>
                            <p className="mt-0.5 font-semibold text-[var(--text-primary)]">Almoço</p>
                          </div>
                          <div>
                            <p className="text-[var(--text-muted)]">Categoria</p>
                            <p className="mt-0.5 font-semibold text-[var(--text-primary)]">
                              Alimentação
                            </p>
                          </div>
                          <div>
                            <p className="text-[var(--text-muted)]">Meio · Status</p>
                            <p className="mt-0.5 font-semibold text-[var(--text-primary)]">
                              VR · Pago
                            </p>
                          </div>
                          <div>
                            <p className="text-[var(--text-muted)]">Valor</p>
                            <p className="mt-0.5 font-mono font-bold text-[var(--text-primary)]">
                              -R$ 35,00
                            </p>
                          </div>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3.5">
                          <AnimatePresence mode="wait">
                            {aiConfirmed ? (
                              <motion.div
                                key="confirmed"
                                initial={{ opacity: 0, y: 4 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -4 }}
                                className="flex w-full flex-wrap items-center justify-between gap-3"
                              >
                                <span className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                                  Salvo na nuvem · Nova sobra:{' '}
                                  <span className="font-mono">R$ 2.805,00</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setAiConfirmed(false)}
                                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                  Desfazer
                                </button>
                              </motion.div>
                            ) : (
                              <motion.div
                                key="pending"
                                initial={{ opacity: 0, y: 4 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -4 }}
                                className="flex w-full flex-wrap items-center justify-between gap-3"
                              >
                                <span className="text-xs text-[var(--text-muted)]">
                                  Impacto previsto na sobra:{' '}
                                  <span className="font-mono font-semibold text-[var(--text-primary)]">
                                    R$ 2.840 → R$ 2.805
                                  </span>
                                </span>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setAiConfirmed(true)}
                                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-cyan-500 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
                                  >
                                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                    Confirmar e salvar
                                  </button>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {activeTab === 'routine' && (
                  <motion.div
                    key="tab-routine"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.24, ease: EASE_EXPO }}
                    className="space-y-5"
                  >
                    {/* Cabeçalho interativo de aderência */}
                    <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-4 sm:flex-row sm:items-center">
                      <div>
                        <p className="text-sm font-semibold text-[var(--text-primary)]">
                          Clique nos dias abaixo para testar ao vivo
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          Cada hábito concluído recalcula sua aderência semanal instantaneamente.
                        </p>
                      </div>

                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <p className="text-[11px] font-medium text-[var(--text-muted)]">
                            Aderência da semana
                          </p>
                          <p className="text-2xl font-bold text-cyan-600 dark:text-cyan-400">
                            <AnimatedCounter value={adherencePercent} suffix="%" />
                          </p>
                        </div>
                        <div className="w-28 sm:w-36">
                          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                            <motion.div
                              animate={{ width: `${adherencePercent}%` }}
                              transition={{ type: 'spring', stiffness: 280, damping: 28 }}
                              className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-500"
                            />
                          </div>
                          <p className="mt-1 text-right font-mono text-[11px] text-[var(--text-muted)]">
                            {totalChecks}/{totalSlots} concluídos
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Grade interativa Seg–Dom */}
                    <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
                      <div className="min-w-[460px] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40">
                        <table className="w-full border-collapse text-left">
                          <thead>
                            <tr className="border-b border-[var(--border-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                              <th className="px-3.5 py-3 sm:px-4">Hábito diário</th>
                              {DAYS.map((day) => (
                                <th key={day} className="px-1.5 py-3 text-center font-mono sm:px-2">
                                  {day}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--border-subtle)]">
                            {habits.map((habit) => (
                              <tr key={habit.id} className="hover:bg-[var(--bg-surface)]/50">
                                <td className="whitespace-nowrap px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)] sm:px-4 sm:py-3 sm:text-sm">
                                  {habit.label}
                                </td>
                                {habit.days.map((done, dayIdx) => (
                                  <td key={DAYS[dayIdx]} className="px-1.5 py-2 text-center sm:px-2 sm:py-2.5">
                                    <motion.button
                                      type="button"
                                      whileTap={prefersReduced ? undefined : { scale: 0.88 }}
                                      onClick={() => toggleHabitDay(habit.id, dayIdx)}
                                      aria-label={`${habit.label} — ${DAYS[dayIdx]}: ${done ? 'concluído' : 'pendente'}`}
                                      aria-pressed={done}
                                      className={cn(
                                        'inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border transition-colors',
                                        done
                                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-transparent hover:border-[var(--border-strong)]',
                                      )}
                                    >
                                      <Check className="h-4 w-4" aria-hidden="true" />
                                    </motion.button>
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
