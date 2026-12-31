'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Building2,
  Check,
  SlidersHorizontal,
  Sparkles,
  UserRound,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { BusinessPlanShowcase } from '@/components/marketing/BusinessPlanShowcase';
import {
  EASE_EXPO,
  Reveal,
  SpotlightCard,
} from '@/components/marketing/MotionPrimitives';
import {
  PERSONAL_PLAN_HIGHLIGHTS,
  PlanComparisonTable,
} from '@/components/plans/PlanComparisonTable';
import { cn } from '@/lib/cn';
import { formatBRL } from '@/lib/format';
import { buildLoginUrlWithPlanIntent } from '@/lib/planCheckoutIntent';
import {
  calculateBillingPrice,
  PLAN_ORDER,
  PLANS,
  type BillingCycle,
} from '@/lib/plans';

export function PricingSection() {
  const prefersReduced = useReducedMotion();
  const [audience, setAudience] = useState<'personal' | 'business'>('personal');
  const [cycle, setCycle] = useState<BillingCycle>('monthly');

  return (
    <section
      id="precos"
      aria-labelledby="precos-heading"
      className="scroll-mt-20 pt-12 pb-20 sm:pt-16 sm:pb-24 md:scroll-mt-24"
    >
      <div className="mx-auto max-w-6xl space-y-10 px-4 sm:px-6 lg:px-8">
        <Reveal className="flex flex-col items-center justify-between gap-6 text-center md:flex-row md:items-end md:text-left">
          <div className="max-w-xl space-y-3">
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-cyan-600 dark:text-cyan-400">
              Preços
            </p>
            <h2
              id="precos-heading"
              className="text-3xl font-bold tracking-[-0.03em] text-[var(--text-primary)] sm:text-4xl"
            >
              Planos transparentes, no seu ritmo.
            </h2>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
              Todos os planos pessoais incluem{' '}
              <strong className="font-semibold text-[var(--text-primary)]">14 dias grátis</strong>.
              A cobrança só ocorre no 15º dia — cancele antes sem pagar nada.
            </p>
          </div>

          <div className="flex flex-col items-center gap-2.5 sm:flex-row md:items-end">
            {/* Alternador Pessoal (CPF) | Business (CNPJ) */}
            <div
              role="group"
              aria-label="Tipo de conta"
              className="inline-flex max-w-full shrink-0 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 shadow-2xs"
            >
              {(
                [
                  { id: 'personal', label: 'Pessoal (CPF)', icon: UserRound },
                  { id: 'business', label: 'Business (CNPJ)', icon: Building2 },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = audience === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setAudience(opt.id)}
                    className={cn(
                      'relative flex min-h-[36px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                      active
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]',
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="pricing-audience-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute inset-0 rounded-lg bg-[var(--bg-subtle)]"
                      />
                    )}
                    <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Seletor Mensal / Anual com layoutId (funciona em Pessoal e Business) */}
            <div
              role="group"
              aria-label="Ciclo de cobrança"
              className="mx-auto inline-flex max-w-full shrink-0 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 shadow-2xs md:mx-0"
            >
              {(
                [
                  { id: 'monthly', label: 'Mensal', badge: null },
                  { id: 'annual', label: 'Anual', badge: '-20%' },
                ] as const
              ).map((opt) => {
                const active = cycle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCycle(opt.id)}
                    className={cn(
                      'relative flex min-h-[36px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors',
                      active
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]',
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="pricing-cycle-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute inset-0 rounded-lg bg-[var(--bg-subtle)]"
                      />
                    )}
                    <span className="relative z-10">{opt.label}</span>
                    {opt.badge && (
                      <span className="relative z-10 rounded-full bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        {opt.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </Reveal>

        {audience === 'business' ? (
          <Reveal>
            <BusinessPlanShowcase cycle={cycle} />
          </Reveal>
        ) : (
          <>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {PLAN_ORDER.map((id, idx) => {
            const plan = PLANS[id];
            const isPopular = id === 'full';
            const pricing = calculateBillingPrice(plan.priceMonthlyBrl, cycle);
            const annualSavingsBrl =
              Math.round((plan.priceMonthlyBrl * 12 - pricing.annualTotalBrl) * 100) / 100;

            return (
              <Reveal key={id} delay={idx * 0.08} className="h-full">
                <motion.div
                  whileHover={prefersReduced ? undefined : { y: -4 }}
                  transition={{ duration: 0.2 }}
                  className="h-full"
                >
                  <SpotlightCard
                    accent={isPopular ? 'cyan' : 'neutral'}
                    className={cn(
                      'h-full min-w-0 p-5 sm:p-7',
                      isPopular &&
                        'border-cyan-500/60 ring-1 ring-cyan-500/25 shadow-[var(--shadow-elevated)]',
                    )}
                  >
                    <div className="flex h-full flex-col">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-bold tracking-tight text-[var(--text-primary)]">
                          {plan.name}
                        </h3>
                        {isPopular && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300">
                            <Sparkles className="h-3 w-3" aria-hidden="true" />
                            Mais popular
                          </span>
                        )}
                      </div>

                      {/* Transição animada de preço Mensal <-> Anual */}
                      <div className="mt-4 min-h-[70px]">
                        <AnimatePresence mode="wait" initial={false}>
                          <motion.div
                            key={`${id}-${cycle}`}
                            initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={prefersReduced ? undefined : { opacity: 0, y: -10 }}
                            transition={{ duration: 0.2, ease: EASE_EXPO }}
                          >
                            <div className="flex flex-wrap items-baseline gap-2">
                              {cycle === 'annual' && (
                                <span className="font-mono text-sm font-medium text-[var(--text-muted)] line-through">
                                  {formatBRL(plan.priceMonthlyBrl)}
                                </span>
                              )}
                              <div className="flex items-baseline gap-1">
                                <span className="font-mono text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                                  {formatBRL(pricing.monthlyEquivalentBrl)}
                                </span>
                                <span className="text-xs font-medium text-[var(--text-muted)]">
                                  /mês
                                </span>
                              </div>
                            </div>

                            {cycle === 'annual' ? (
                              <p className="mt-1.5 font-mono text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                                {formatBRL(pricing.annualTotalBrl)}/ano · economize{' '}
                                {formatBRL(annualSavingsBrl)}
                              </p>
                            ) : (
                              <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                                14 dias grátis · cobrança apenas no 15º dia
                              </p>
                            )}
                          </motion.div>
                        </AnimatePresence>
                      </div>

                      <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                        {plan.description}
                      </p>

                      <ul className="mt-6 flex-1 space-y-2.5 border-t border-[var(--border-subtle)] pt-5 text-sm">
                        {PERSONAL_PLAN_HIGHLIGHTS[id].map((item) => (
                          <li
                            key={item}
                            className="flex items-start gap-2.5 text-[var(--text-primary)]"
                          >
                            <Check
                              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500"
                              aria-hidden="true"
                            />
                            <span className="leading-snug">{item}</span>
                          </li>
                        ))}
                      </ul>

                      <Link
                        href={buildLoginUrlWithPlanIntent({
                          planTier: id,
                          billingCycle: cycle,
                        })}
                        className={cn(
                          'mt-7 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors',
                          isPopular
                            ? 'bg-[#111827] text-white shadow-xs hover:bg-[#1f2937] dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100'
                            : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]',
                        )}
                      >
                        <span>Testar 14 dias grátis</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </div>
                  </SpotlightCard>
                </motion.div>
              </Reveal>
            );
          })}
        </div>

        {/* Tabela Comparação entre planos */}
        <Reveal delay={0.1}>
          <PlanComparisonTable />
        </Reveal>

        {/* Banner compacto para Plano Personalizado */}
        <Reveal delay={0.12}>
          <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-5 shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:px-7">
            <div className="flex items-start gap-3.5 sm:items-center">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/12 text-cyan-600 dark:text-cyan-400">
                <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-sm font-bold tracking-tight text-[var(--text-primary)] sm:text-base">
                  Prefere escolher só os módulos que usa?
                </h3>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)] sm:text-sm">
                  Monte um plano modular sob medida com cálculo em tempo real e 14 dias grátis.
                </p>
              </div>
            </div>

            <Link
              href="/planos"
              className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-cyan-500/50 hover:bg-cyan-500/8 sm:h-10 sm:min-h-0 sm:w-auto sm:text-sm"
            >
              <span>Personalizar meu plano</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </Reveal>

        <Reveal className="text-center text-xs text-[var(--text-muted)] sm:text-sm">
          Tem um código de convite Beta?{' '}
          <Link
            href="/settings/plan"
            className="font-semibold text-cyan-600 underline-offset-4 hover:underline dark:text-cyan-400"
          >
            Ative em Planos após entrar.
          </Link>
        </Reveal>
          </>
        )}
      </div>
    </section>
  );
}
