import type { Metadata } from 'next';
import {
  ArrowRight,
  CalendarCheck,
  Check,
  ShieldCheck,
  Sparkles,
  Target,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { PublicNavbar } from '@/components/marketing/PublicNavbar';
import { Badge } from '@/components/ui/Badge';
import { formatBRL } from '@/lib/format';
import { FEATURE_LABELS, PLAN_ORDER, PLANS } from '@/lib/plans';

export const metadata: Metadata = {
  title: 'Apresentação',
  description:
    'Conheça o LiFin OS: finanças pessoais, metas, rotina semanal e performance em um único painel local-first.',
};

const MODULES = [
  {
    icon: Wallet,
    title: 'Finanças & Metas',
    description:
      'Entradas, saídas, contas fixas, alertas de vencimento, metas acumulativas e planejamento de meses futuros com importação de planilhas .xlsx.',
    tone: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10',
  },
  {
    icon: CalendarCheck,
    title: 'Rotina & Performance',
    description:
      'Grade horária configurável, tarefas semanais com rollover, hábitos diários (Seg–Dom), histórico real de semanas e metas de performance.',
    tone: 'text-cyan-600 dark:text-cyan-400 bg-cyan-500/10',
  },
  {
    icon: Sparkles,
    title: 'Copiloto IA & Automações',
    description:
      'Sugestões locais determinísticas, captura rápida (⌘J) e assistente com prévia antes/depois, confirmação explícita e desfazer (Ctrl/Cmd+Z).',
    tone: 'text-violet-600 dark:text-violet-400 bg-violet-500/10',
  },
];

export default function ApresentacaoPage() {
  return (
    <div className="min-h-screen bg-[var(--bg-app)]">
      <PublicNavbar />

      <main className="mx-auto max-w-6xl space-y-16 px-4 py-10 sm:px-6 sm:py-16 lg:px-8">
        {/* Hero */}
        <section className="mx-auto max-w-3xl space-y-6 text-center">
          <Badge tone="cyan">Local-first · Privacidade no seu navegador</Badge>
          <h1 className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-5xl">
            Finanças, rotina e metas em um único{' '}
            <span className="text-cyan-600 dark:text-cyan-400">sistema operacional pessoal</span>
          </h1>
          <p className="mx-auto max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
            O LiFin OS une controle financeiro mensal, planejamento de metas, grade semanal de horários e indicadores consolidados de performance — tudo salvo localmente com backup JSON e importação .xlsx.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href="/planos"
              className="inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-cyan-500 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
            >
              Ver planos e montar o meu
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-cyan-500/40 hover:bg-[var(--bg-elevated)]"
            >
              Testar em Modo Local / Demo
            </Link>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-5 pt-2 text-xs text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-500" aria-hidden="true" />
              Sem senha própria
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Target className="h-4 w-4 text-cyan-500" aria-hidden="true" />
              Desfazer com Ctrl/Cmd+Z
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-violet-500" aria-hidden="true" />
              Tema Claro, Escuro e Sistema
            </span>
          </div>
        </section>

        {/* Módulos */}
        <section aria-labelledby="modules-heading" className="space-y-6">
          <div className="text-center">
            <h2 id="modules-heading" className="text-2xl font-bold text-[var(--text-primary)]">
              Três pilares integrados
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Ative apenas os módulos que fazem sentido para o seu momento.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <div
                  key={mod.title}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-3 shadow-xs"
                >
                  <span className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${mod.tone}`}>
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="text-base font-semibold text-[var(--text-primary)]">
                    {mod.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    {mod.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Prévia dos Planos */}
        <section aria-labelledby="pricing-preview" className="space-y-6">
          <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            <div>
              <h2 id="pricing-preview" className="text-2xl font-bold text-[var(--text-primary)]">
                Planos transparentes e modulares
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Comece com planos prontos ou personalize os módulos na página de planos.
              </p>
            </div>
            <Link
              href="/planos"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-cyan-600 hover:underline dark:text-cyan-400"
            >
              Comparar e personalizar <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {PLAN_ORDER.map((id) => {
              const plan = PLANS[id];
              return (
                <div
                  key={id}
                  className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold text-[var(--text-primary)]">
                      {plan.name}
                    </h3>
                    {id === 'full' && <Badge tone="emerald">Recomendado</Badge>}
                  </div>
                  <p className="font-mono text-2xl font-bold text-[var(--text-primary)]">
                    {formatBRL(plan.priceMonthlyBrl)}
                    <span className="text-xs font-normal text-[var(--text-muted)]">/mês</span>
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">{plan.description}</p>
                  <ul className="mt-auto space-y-1.5 border-t border-[var(--border-subtle)] pt-3 text-xs">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-center gap-2 text-[var(--text-primary)]">
                        <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                        {FEATURE_LABELS[f]}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
