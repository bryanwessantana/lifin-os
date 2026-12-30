'use client';

import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Building2,
  Camera,
  CheckCircle2,
  FolderKanban,
  Landmark,
  Layers,
  ShieldCheck,
  UserRound,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import {
  EASE_EXPO,
  Reveal,
  SpotlightCard,
} from '@/components/marketing/MotionPrimitives';
import { cn } from '@/lib/cn';

type WorkspaceDemoMode = 'personal' | 'business';

const BUSINESS_HIGHLIGHTS = [
  {
    icon: Layers,
    title: 'Workspaces separados',
    description:
      'Alterne entre Pessoal (CPF) e Empresa (CNPJ) em 1 clique — caixa, metas e relatórios totalmente isolados.',
  },
  {
    icon: Users,
    title: 'Múltiplos assentos com permissões',
    description:
      'Convide sócios, financeiro e colaboradores com papéis Owner, Admin e Member no mesmo ambiente.',
  },
  {
    icon: Camera,
    title: 'IA para reembolsos e prestação de contas',
    description:
      'Foto de recibo ou áudio vira lançamento estruturado por projeto ou centro de custo pronto para aprovação.',
  },
];

const PERSONAL_ROWS = [
  {
    title: 'Almoço · VR',
    meta: 'Alimentação · Hoje',
    amount: '-R$ 35,00',
    tag: 'Pago',
    positive: false,
  },
  {
    title: 'Reserva de Segurança',
    meta: 'Meta pessoal · Aporte',
    amount: '+R$ 500,00',
    tag: 'Meta',
    positive: true,
  },
  {
    title: 'Internet Fibra',
    meta: 'Serviços · Recorrente',
    amount: '-R$ 149,90',
    tag: 'Pago',
    positive: false,
  },
];

const BUSINESS_ROWS = [
  {
    title: 'Projeto Atlas · Software',
    meta: 'Centro de custo · Eng. Produto',
    amount: '-R$ 1.840,00',
    tag: 'Aprovado',
    positive: false,
  },
  {
    title: 'Receita Recorrente B2B',
    meta: 'Faturamento mensal · CNPJ',
    amount: '+R$ 18.500,00',
    tag: 'Recebido',
    positive: true,
  },
  {
    title: 'Viagem Cliente · Recibo IA',
    meta: 'Reembolso · Foto anexada',
    amount: '-R$ 420,00',
    tag: 'Via IA',
    positive: false,
  },
];

export function BusinessLandingSection() {
  const [workspace, setWorkspace] = useState<WorkspaceDemoMode>('business');

  return (
    <section
      id="business"
      aria-labelledby="business-heading"
      className="scroll-mt-24 py-20 sm:py-28"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Esquerda: Copy + 3 destaques objetivos */}
          <Reveal className="min-w-0 space-y-6 lg:col-span-5">
            <div className="space-y-3">
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-cyan-600 dark:text-cyan-400">
                LiFin OS Business
              </p>
              <h2
                id="business-heading"
                className="text-3xl font-bold tracking-[-0.03em] text-[var(--text-primary)] sm:text-4xl"
              >
                CPF e CNPJ em um só lugar — sem misturar o seu caixa.
              </h2>
              <p className="text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
                Gerencie sua vida financeira pessoal e a operação da sua empresa na mesma conta,
                com workspaces independentes, centros de custo e equipe convidada.
              </p>
            </div>

            <ul className="space-y-4">
              {BUSINESS_HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.title} className="flex items-start gap-3.5">
                    <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-500/12 text-cyan-600 dark:text-cyan-400">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-[var(--text-primary)]">
                        {item.title}
                      </h3>
                      <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
                        {item.description}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="pt-1">
              <a
                href="#precos"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-cyan-600 transition-colors hover:text-cyan-500 dark:text-cyan-400 dark:hover:text-cyan-300"
              >
                <span>Ver planos Business (Starter, Team e Scale)</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </Reveal>

          {/* Direita: Mockup interativo alternando Pessoal (CPF) vs. Empresa (CNPJ) */}
          <Reveal delay={0.1} className="min-w-0 lg:col-span-7">
            <SpotlightCard accent="cyan" className="min-w-0 p-5 sm:p-6">
              {/* Barra superior com seletor interativo de Workspace */}
              <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div
                  role="tablist"
                  aria-label="Alternar workspace de demonstração"
                  className="inline-flex w-full items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1 sm:w-auto"
                >
                  {(
                    [
                      { id: 'personal', label: 'Pessoal (CPF)', icon: UserRound },
                      { id: 'business', label: 'Empresa (CNPJ)', icon: Building2 },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    const active = workspace === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setWorkspace(tab.id)}
                        className={cn(
                          'relative flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors sm:flex-initial',
                          active
                            ? 'text-[var(--text-primary)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]',
                        )}
                      >
                        {active && (
                          <motion.span
                            layoutId="business-ws-switcher-pill"
                            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                            className="absolute inset-0 rounded-lg bg-[var(--bg-surface)] shadow-2xs"
                          />
                        )}
                        <Icon
                          className={cn(
                            'relative z-10 h-3.5 w-3.5 shrink-0',
                            active ? 'text-cyan-600 dark:text-cyan-400' : 'text-[var(--text-muted)]',
                          )}
                          aria-hidden="true"
                        />
                        <span className="relative z-10">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                <span className="inline-flex items-center gap-1.5 self-start font-mono text-[11px] text-[var(--text-muted)] sm:self-auto">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                  {workspace === 'business' ? 'CNPJ 48.219.001/0001-90' : 'Workspace Pessoal'}
                </span>
              </div>

              {/* Conteúdo animado do Workspace selecionado */}
              <div className="mt-5 min-h-[310px]">
                <AnimatePresence mode="wait" initial={false}>
                  {workspace === 'business' ? (
                    <motion.div
                      key="ws-business"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.22, ease: EASE_EXPO }}
                      className="space-y-4"
                    >
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3.5">
                          <p className="text-[11px] font-medium text-[var(--text-muted)]">
                            Caixa operacional
                          </p>
                          <p className="mt-1 font-mono text-lg font-bold text-emerald-600 dark:text-emerald-400">
                            R$ 42.650
                          </p>
                          <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                            Margem líquida 34%
                          </p>
                        </div>
                        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3.5">
                          <p className="text-[11px] font-medium text-[var(--text-muted)]">
                            Centros de custo
                          </p>
                          <p className="mt-1 font-mono text-lg font-bold text-[var(--text-primary)]">
                            4 projetos
                          </p>
                          <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                            Dentro do orçamento
                          </p>
                        </div>
                        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3.5">
                          <p className="text-[11px] font-medium text-[var(--text-muted)]">
                            Equipe ativa
                          </p>
                          <p className="mt-1 font-mono text-lg font-bold text-cyan-600 dark:text-cyan-400">
                            6 / 10
                          </p>
                          <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                            Owner · Admin · Member
                          </p>
                        </div>
                      </div>

                      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/55 p-3.5 sm:p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 text-[11px] text-[var(--text-muted)]">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                            <FolderKanban className="h-3.5 w-3.5 text-cyan-500" aria-hidden="true" />
                            Movimentações da empresa
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-[10px]">
                            <Landmark className="h-3 w-3 text-emerald-500" aria-hidden="true" />
                            Open Finance em breve
                          </span>
                        </div>
                        <ul className="divide-y divide-[var(--border-subtle)]">
                          {BUSINESS_ROWS.map((row) => (
                            <li
                              key={row.title}
                              className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-0"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-[var(--text-primary)] sm:text-sm">
                                  {row.title}
                                </p>
                                <p className="truncate text-[11px] text-[var(--text-muted)]">
                                  {row.meta}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-2.5">
                                <span className="hidden rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] sm:inline-flex">
                                  {row.tag}
                                </span>
                                <span
                                  className={cn(
                                    'font-mono text-xs font-bold tabular-nums sm:text-sm',
                                    row.positive
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-[var(--text-primary)]',
                                  )}
                                >
                                  {row.amount}
                                </span>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="ws-personal"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.22, ease: EASE_EXPO }}
                      className="space-y-4"
                    >
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3.5">
                          <p className="text-[11px] font-medium text-[var(--text-muted)]">
                            Sobra pessoal
                          </p>
                          <p className="mt-1 font-mono text-lg font-bold text-emerald-600 dark:text-emerald-400">
                            R$ 2.840
                          </p>
                          <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                            Poupança de 32,8%
                          </p>
                        </div>
                        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3.5">
                          <p className="text-[11px] font-medium text-[var(--text-muted)]">
                            Reserva pessoal
                          </p>
                          <p className="mt-1 font-mono text-lg font-bold text-[var(--text-primary)]">
                            78%
                          </p>
                          <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                            R$ 15.600 de R$ 20.000
                          </p>
                        </div>
                        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3.5">
                          <p className="text-[11px] font-medium text-[var(--text-muted)]">
                            Rotina semanal
                          </p>
                          <p className="mt-1 font-mono text-lg font-bold text-cyan-600 dark:text-cyan-400">
                            86%
                          </p>
                          <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                            Hábitos & tarefas
                          </p>
                        </div>
                      </div>

                      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/55 p-3.5 sm:p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 text-[11px] text-[var(--text-muted)]">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                            Lançamentos pessoais (isolados do CNPJ)
                          </span>
                          <span className="font-mono text-[10px]">Privado</span>
                        </div>
                        <ul className="divide-y divide-[var(--border-subtle)]">
                          {PERSONAL_ROWS.map((row) => (
                            <li
                              key={row.title}
                              className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-0"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-[var(--text-primary)] sm:text-sm">
                                  {row.title}
                                </p>
                                <p className="truncate text-[11px] text-[var(--text-muted)]">
                                  {row.meta}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-2.5">
                                <span className="hidden rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] sm:inline-flex">
                                  {row.tag}
                                </span>
                                <span
                                  className={cn(
                                    'font-mono text-xs font-bold tabular-nums sm:text-sm',
                                    row.positive
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-[var(--text-primary)]',
                                  )}
                                >
                                  {row.amount}
                                </span>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </SpotlightCard>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
