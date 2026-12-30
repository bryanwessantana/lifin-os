'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Building2,
  Check,
  Headphones,
  Sparkles,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { EnterpriseContactModal } from '@/components/marketing/EnterpriseContactModal';
import {
  EASE_EXPO,
  SpotlightCard,
} from '@/components/marketing/MotionPrimitives';
import { cn } from '@/lib/cn';
import { formatBRL } from '@/lib/format';
import { calculateBillingPrice, type BillingCycle } from '@/lib/plans';

export interface BusinessPlanTier {
  id: 'starter' | 'team' | 'scale';
  name: string;
  tagline: string;
  seatsLabel: string;
  priceMonthlyBrl: number;
  popular?: boolean;
  features: string[];
}

export const BUSINESS_PLANS: BusinessPlanTier[] = [
  {
    id: 'starter',
    name: 'Starter',
    tagline: 'MEI e pequenas empresas',
    seatsLabel: 'Até 3 assentos',
    priceMonthlyBrl: 79.9,
    features: [
      'Até 3 assentos incluídos',
      'Workspace separado Pessoal (CPF) vs. Empresa (CNPJ)',
      'Fluxo de caixa empresarial completo',
      'Metas financeiras empresariais',
      'Exportação de relatórios',
    ],
  },
  {
    id: 'team',
    name: 'Team',
    tagline: 'Operação colaborativa com IA',
    seatsLabel: 'Até 10 assentos',
    priceMonthlyBrl: 149.9,
    popular: true,
    features: [
      'Até 10 assentos incluídos',
      'Tudo do plano Starter',
      'Gastos por projeto e centro de custo',
      'Assistente IA para prestação de contas (foto e áudio)',
      'Papéis e permissões (Owner, Admin e Member)',
    ],
  },
  {
    id: 'scale',
    name: 'Scale',
    tagline: 'Financeiro em escala e conciliação',
    seatsLabel: 'Até 25 assentos',
    priceMonthlyBrl: 279.9,
    features: [
      'Até 25 assentos incluídos',
      'Tudo do plano Team',
      'Conciliação bancária prioritária (OFX e futuro Open Finance: Nubank, Sicoob e outros)',
      'Relatórios consolidados multi-equipe',
      'Suporte prioritário',
    ],
  },
];

interface BusinessPlanShowcaseProps {
  cycle: BillingCycle;
}

export function BusinessPlanShowcase({ cycle }: BusinessPlanShowcaseProps) {
  const prefersReduced = useReducedMotion();
  const [contactPlan, setContactPlan] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      {/* Grade de 3 tiers Business */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {BUSINESS_PLANS.map((plan) => {
          const isPopular = Boolean(plan.popular);
          const pricing = calculateBillingPrice(plan.priceMonthlyBrl, cycle);
          const annualSavingsBrl =
            Math.round((plan.priceMonthlyBrl * 12 - pricing.annualTotalBrl) * 100) / 100;

          return (
            <motion.div
              key={plan.id}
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
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold tracking-tight text-[var(--text-primary)]">
                        {plan.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">{plan.tagline}</p>
                    </div>
                    {isPopular ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-cyan-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300">
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                        Mais popular
                      </span>
                    ) : (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-secondary)]">
                        <Users className="h-3 w-3" aria-hidden="true" />
                        {plan.seatsLabel}
                      </span>
                    )}
                  </div>

                  {/* Preço animado Mensal <-> Anual (-20%) */}
                  <div className="mt-4 min-h-[70px]">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={`${plan.id}-${cycle}`}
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
                            {plan.seatsLabel} · acesso antecipado CNPJ
                          </p>
                        )}
                      </motion.div>
                    </AnimatePresence>
                  </div>

                  <ul className="mt-5 flex-1 space-y-2.5 border-t border-[var(--border-subtle)] pt-5 text-sm">
                    {plan.features.map((feature) => (
                      <li
                        key={feature}
                        className="flex items-start gap-2.5 text-[var(--text-primary)]"
                      >
                        <Check
                          className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500"
                          aria-hidden="true"
                        />
                        <span className="leading-snug">{feature}</span>
                      </li>
                    ))}
                  </ul>

                  <button
                    type="button"
                    onClick={() => setContactPlan(plan.name)}
                    className={cn(
                      'mt-7 inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors',
                      isPopular
                        ? 'bg-[#111827] text-white shadow-xs hover:bg-[#1f2937] dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100'
                        : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]',
                    )}
                  >
                    <span>Solicitar plano {plan.name}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </SpotlightCard>
            </motion.div>
          );
        })}
      </div>

      {/* Faixa Enterprise / Sob medida */}
      <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-5 shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:px-7">
        <div className="flex items-start gap-3.5 sm:items-center">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-cyan-500/12 text-cyan-600 dark:text-cyan-400">
            <Building2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold tracking-tight text-[var(--text-primary)] sm:text-base">
                Enterprise / Sob medida
              </h3>
              <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-secondary)]">
                Sob consulta
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)] sm:text-sm">
              Precisa de mais de 25 assentos ou requisitos personalizados? Montamos uma proposta sob
              medida com SLA dedicado e onboarding assistido.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setContactPlan('Enterprise')}
          className="inline-flex min-h-[44px] w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-cyan-500/50 hover:bg-cyan-500/8 sm:h-10 sm:min-h-0 sm:w-auto sm:text-sm"
        >
          <Headphones className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
          <span>Falar com o suporte</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </button>
      </div>

      <EnterpriseContactModal
        isOpen={contactPlan !== null}
        defaultPlan={contactPlan ?? 'Enterprise'}
        onClose={() => setContactPlan(null)}
      />
    </div>
  );
}
