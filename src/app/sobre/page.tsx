import type { Metadata } from 'next';
import {
  ArrowRight,
  Building2,
  Compass,
  Database,
  Eye,
  Lock,
  ShieldCheck,
  Sparkles,
  UserRound,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import {
  LandingMotionProvider,
  Reveal,
  SpotlightCard,
} from '@/components/marketing/MotionPrimitives';
import { PublicFooter } from '@/components/marketing/PublicFooter';
import { PublicNavbar } from '@/components/marketing/PublicNavbar';

export const metadata: Metadata = {
  title: 'Sobre o LiFin OS',
  description:
    'Conheça a história, a visão e os pilares por trás do LiFin OS — finanças, metas e rotina em sincronia para CPF e CNPJ.',
};

const PILLARS = [
  {
    title: 'Clareza sem ruído',
    description:
      'Sem planilhas quebradas nem dashboards cheios de números que não levam a decisão nenhuma. Cada indicador mostra o que importa agora: caixa real, sobra, progresso das metas e consistência semanal.',
    icon: Eye,
    accent: 'cyan' as const,
  },
  {
    title: 'Velocidade no dia a dia',
    description:
      'Registrar um gasto ou concluir um hábito precisa levar segundos. Foto de comprovante, fala no microfone, atalho ⌘K e captura inteligente garantem que o sistema trabalhe no seu ritmo.',
    icon: Zap,
    accent: 'emerald' as const,
  },
  {
    title: 'Controle total dos dados',
    description:
      'Toda ação da IA exibe prévia explícita e botão Desfazer antes de salvar. Seus dados ficam isolados, tokens OAuth são cifrados com AES-256-GCM e você pode exportar ou excluir sua conta quando quiser.',
    icon: Lock,
    accent: 'neutral' as const,
  },
];

export default function SobrePage() {
  return (
    <LandingMotionProvider>
      <div className="min-h-screen overflow-x-clip bg-[var(--bg-app)] font-sans text-[var(--text-primary)]">
        <PublicNavbar />

        <main>
          {/* Hero editorial */}
          <section className="relative overflow-hidden border-b border-[var(--border-subtle)] pt-12 pb-16 sm:pt-16 sm:pb-20">
            <div
              aria-hidden="true"
              className="lifin-hero-grid pointer-events-none absolute inset-x-0 top-0 h-[440px]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-[-120px] left-1/2 h-[360px] w-[680px] -translate-x-1/2 rounded-full bg-gradient-to-b from-cyan-500/14 via-emerald-500/8 to-transparent blur-3xl dark:from-cyan-500/18 dark:via-emerald-500/10"
            />

            <div className="relative mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
              <Reveal>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/25 bg-cyan-500/10 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
                  <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                  Sobre o LiFin OS
                </span>
              </Reveal>

              <Reveal delay={0.05}>
                <h1 className="mt-5 text-3xl leading-[1.12] font-bold tracking-[-0.035em] text-[var(--text-primary)] sm:text-5xl">
                  Nascido para tirar finanças, metas e rotina de{' '}
                  <span className="bg-gradient-to-r from-cyan-600 to-emerald-600 bg-clip-text text-transparent dark:from-cyan-400 dark:to-emerald-400">
                    planilhas espalhadas.
                  </span>
                </h1>
              </Reveal>

              <Reveal delay={0.1}>
                <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-lg">
                  O LiFin OS existe para que o seu dinheiro, os seus objetivos e a sua disciplina
                  semanal operem no mesmo lugar — com a leveza de um app moderno e o rigor de um
                  sistema financeiro real.
                </p>
              </Reveal>
            </div>
          </section>

          {/* História + Visão CPF/CNPJ */}
          <section className="py-16 sm:py-24">
            <div className="mx-auto max-w-5xl space-y-12 px-4 sm:px-6 lg:px-8">
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <Reveal className="h-full">
                  <div className="flex h-full flex-col justify-between gap-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-card)] sm:p-8">
                    <div className="space-y-3">
                      <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-cyan-600 dark:text-cyan-400">
                        De onde surgiu
                      </p>
                      <h2 className="text-2xl font-bold tracking-[-0.03em] text-[var(--text-primary)]">
                        Um único sistema para o que antes vivia dividido em cinco.
                      </h2>
                      <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                        O LiFin OS nasceu de uma necessidade prática real: acompanhar entradas,
                        contas fixas e cartão em uma planilha; controlar reservas e metas
                        patrimoniais em outra; anotar tarefas semanais e hábitos em aplicativos
                        separados; e tentar cruzar tudo isso no fim do mês na mão.
                      </p>
                      <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                        Quando esses mundos ficam isolados, é fácil perder o ritmo ou descobrir um
                        desvio tarde demais. Ao unir fluxo financeiro, metas com projeção real e
                        rotina semanal em um único workspace sincronizado na nuvem, cada decisão do
                        dia a dia conversa com o plano de longo prazo.
                      </p>
                    </div>
                  </div>
                </Reveal>

                <Reveal delay={0.08} className="h-full">
                  <div className="flex h-full flex-col justify-between gap-5 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-card)] sm:p-8">
                    <div className="space-y-3">
                      <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-emerald-600 dark:text-emerald-400">
                        Nossa visão
                      </p>
                      <h2 className="text-2xl font-bold tracking-[-0.03em] text-[var(--text-primary)]">
                        Feito para pessoas físicas (CPF) e pequenas empresas (CNPJ).
                      </h2>
                      <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                        Acreditamos que quem empreende ou lidera projetos não precisa misturar o
                        caixa pessoal com o da empresa — nem pagar por ERPs lentos e complexos.
                        Com workspaces isolados CPF ⇄ CNPJ, o mesmo login permite alternar entre sua
                        vida pessoal e sua operação empresarial em segundos.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-3 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-2">
                      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3.5">
                        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                          <UserRound className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                          Pessoal (CPF)
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                          Caixa mensal, reservas com CDB, hábitos, grade horária e evolução pessoal.
                        </p>
                      </div>
                      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3.5">
                        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                          <Building2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                          Business (CNPJ)
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                          Assentos para equipe, centros de custo, importação bancária e IA para
                          prestação de contas.
                        </p>
                      </div>
                    </div>
                  </div>
                </Reveal>
              </div>

              {/* Pilares do produto */}
              <div className="space-y-6">
                <Reveal className="max-w-2xl space-y-2">
                  <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-cyan-600 dark:text-cyan-400">
                    Pilares do produto
                  </p>
                  <h2 className="text-2xl font-bold tracking-[-0.03em] text-[var(--text-primary)] sm:text-3xl">
                    Princípios que guiam cada tela e linha de código.
                  </h2>
                </Reveal>

                <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                  {PILLARS.map((pillar, idx) => {
                    const Icon = pillar.icon;
                    return (
                      <Reveal key={pillar.title} delay={idx * 0.06} className="h-full">
                        <SpotlightCard accent={pillar.accent} className="h-full p-6">
                          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/12 text-cyan-600 dark:text-cyan-400">
                            <Icon className="h-5 w-5" aria-hidden="true" />
                          </span>
                          <h3 className="mt-4 text-base font-bold tracking-tight text-[var(--text-primary)]">
                            {pillar.title}
                          </h3>
                          <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                            {pillar.description}
                          </p>
                        </SpotlightCard>
                      </Reveal>
                    );
                  })}
                </div>
              </div>

              {/* Compromisso com IA responsável e LGPD */}
              <Reveal>
                <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-card)] sm:p-8">
                  <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
                    <div className="max-w-2xl space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          Privacidade &amp; LGPD
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-cyan-500/12 px-2.5 py-0.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300">
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                          IA com confirmação explícita
                        </span>
                      </div>
                      <h2 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
                        Seus dados financeiros pertencem exclusivamente a você.
                      </h2>
                      <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                        No LiFin OS, o assistente multimodal nunca grava nada no seu banco sem
                        mostrar uma prévia editável antes. Texto e voz (Whisper) funcionam com Groq
                        (padrão gratuito), Google Gemini, Anthropic Claude e OpenRouter, enquanto a
                        leitura de imagens de comprovantes e notas fiscais utiliza um provedor/API
                        key com suporte a visão (Gemini, Claude ou OpenRouter). Não vendemos dados,
                        não pedimos senhas bancárias e oferecemos exportação completa e exclusão
                        definitiva da conta direto nas configurações.
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-col gap-2 sm:flex-row md:flex-col">
                      <Link
                        href="/privacidade"
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
                      >
                        <Database className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                        Política de privacidade
                      </Link>
                      <Link
                        href="/termos"
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
                      >
                        Termos de uso
                      </Link>
                    </div>
                  </div>
                </div>
              </Reveal>

              {/* CTA Final */}
              <Reveal>
                <div className="relative overflow-hidden rounded-[2rem] border border-slate-800/80 bg-[#0f131b] px-6 py-10 text-center text-white shadow-[0_24px_70px_-24px_rgba(15,23,42,0.45)] dark:border-white/15 dark:bg-[#141923] sm:px-10 sm:py-12">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-24 left-1/2 h-56 w-[460px] -translate-x-1/2 rounded-full bg-gradient-to-b from-cyan-500/25 via-emerald-500/15 to-transparent blur-3xl"
                  />
                  <div className="relative mx-auto max-w-xl space-y-4">
                    <h2 className="text-2xl font-bold tracking-[-0.03em] text-white sm:text-3xl">
                      Experimente o LiFin OS por 14 dias grátis.
                    </h2>
                    <p className="text-sm leading-relaxed text-slate-300">
                      Entre em um clique com Google ou Microsoft 365 e veja como finanças, metas e
                      rotina funcionam melhor juntas.
                    </p>
                    <div className="flex flex-col items-center justify-center gap-3 pt-2 sm:flex-row">
                      <Link
                        href="/login"
                        className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-white px-6 text-sm font-semibold text-slate-950 transition-colors hover:bg-slate-100 sm:w-auto"
                      >
                        <span>Começar grátis</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                      <Link
                        href="/planos"
                        className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/8 px-6 text-sm font-semibold text-white transition-colors hover:bg-white/14 sm:w-auto"
                      >
                        Ver planos e módulos
                      </Link>
                    </div>
                  </div>
                </div>
              </Reveal>
            </div>
          </section>
        </main>

        <PublicFooter />
      </div>
    </LandingMotionProvider>
  );
}
