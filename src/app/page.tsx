import type { Metadata } from 'next';
import { ArrowRight, ShieldCheck, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { BrandMark } from '@/components/BrandMark';
import { BentoFeaturesSection } from '@/components/marketing/BentoFeaturesSection';
import { HeroShowcase } from '@/components/marketing/HeroShowcase';
import { HorizontalFlowSection } from '@/components/marketing/HorizontalFlowSection';
import {
  LandingMotionProvider,
  Reveal,
} from '@/components/marketing/MotionPrimitives';
import { PresentationFaq, type FaqItem } from '@/components/marketing/PresentationFaq';
import { PresentationHeader } from '@/components/marketing/PresentationHeader';
import { PricingSection } from '@/components/marketing/PricingSection';

export const metadata: Metadata = {
  title: {
    absolute: 'LiFin OS — Finanças, metas e rotina em sincronia',
  },
  description:
    'Seu dinheiro, suas metas e sua rotina operando em sincronia com assistente IA multimodal na nuvem.',
};

const FAQ_ITEMS: FaqItem[] = [
  {
    question: 'Como funcionam os 14 dias grátis?',
    answer:
      'Você testa todos os recursos do plano escolhido por 14 dias sem nenhum custo. A cobrança só acontece no 15º dia se você continuar usando — e cancelar antes do 15º dia não gera nenhuma cobrança.',
  },
  {
    question: 'Como funciona o login?',
    answer:
      'Você entra em um clique com sua conta Google ou Microsoft 365, sem precisar criar ou gerenciar senha própria. Solicitamos apenas nome e e-mail.',
  },
  {
    question: 'A IA consegue ler fotos de comprovantes e áudio?',
    answer:
      'Sim — envie fotos de compras, notas fiscais ou comprovantes Pix e use o microfone diretamente no Assistente IA e no Smart Quick Add. Toda alteração exibe prévia antes de salvar e conta com botão Desfazer.',
  },
  {
    question: 'Meus dados ficam salvos na nuvem?',
    answer:
      'Sim, todos os seus registros ficam sincronizados na sua conta em banco de dados na nuvem e protegidos por criptografia.',
  },
  {
    question: 'Funciona bem no celular?',
    answer:
      'Sim, a interface foi desenhada com foco mobile, com barra inferior dedicada e acesso central direto ao Assistente IA.',
  },
  {
    question: 'Posso cancelar ou trocar de plano quando quiser?',
    answer:
      'Sim, sem fidelidade. Você pode alterar os módulos ou cancelar quando quiser nas configurações da sua conta — inclusive antes do 15º dia de teste, sem custo.',
  },
];

export default function ApresentacaoPage() {
  return (
    <LandingMotionProvider>
      <div className="min-h-screen overflow-x-hidden bg-[var(--bg-app)] font-sans text-[var(--text-primary)]">
        <PresentationHeader />

        <main>
          {/* Hero centralizado + Showcase panorâmico interativo */}
          <HeroShowcase />

          {/* Bento Grid assimétrico com mini-UIs vivas */}
          <BentoFeaturesSection />

          {/* Fluxo horizontal conectado (Como funciona) */}
          <HorizontalFlowSection />

          {/* Preços com seletor animado e hover sutil */}
          <PricingSection />

          {/* FAQ em Accordion suave */}
          <section
            id="faq"
            aria-labelledby="faq-heading"
            className="scroll-mt-24 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/45 py-20 sm:py-28"
          >
            <div className="mx-auto max-w-3xl space-y-10 px-4 sm:px-6 lg:px-8">
              <Reveal className="space-y-3 text-center">
                <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-cyan-600 dark:text-cyan-400">
                  FAQ
                </p>
                <h2
                  id="faq-heading"
                  className="text-3xl font-bold tracking-[-0.03em] text-[var(--text-primary)] sm:text-4xl"
                >
                  Perguntas frequentes
                </h2>
              </Reveal>

              <Reveal delay={0.08}>
                <PresentationFaq items={FAQ_ITEMS} />
              </Reveal>
            </div>
          </section>

          {/* CTA Final de alto contraste */}
          <section className="py-16 sm:py-24">
            <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
              <Reveal>
                <div className="relative overflow-hidden rounded-[2rem] border border-slate-800/80 bg-[#0f131b] px-5 py-10 text-center text-white shadow-[0_24px_70px_-24px_rgba(15,23,42,0.45)] dark:border-white/15 dark:bg-[#141923] sm:px-10 sm:py-14">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-24 left-1/2 h-64 w-[520px] -translate-x-1/2 rounded-full bg-gradient-to-b from-cyan-500/25 via-emerald-500/15 to-transparent blur-3xl"
                  />

                  <div className="relative mx-auto max-w-2xl space-y-5 sm:space-y-6">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/8 px-3 py-1 text-xs font-medium text-cyan-300">
                      <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      14 dias grátis · sem fidelidade
                    </span>

                    <h2 className="text-2xl leading-tight font-bold tracking-[-0.03em] text-white sm:text-4xl">
                      Coloque caixa, metas e rotina no mesmo ritmo hoje.
                    </h2>

                    <p className="mx-auto max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
                      Use o LiFin OS por 14 dias sem custo com sua conta Google ou Microsoft 365.
                      A cobrança só acontece no 15º dia se você não cancelar antes.
                    </p>

                    <div className="flex flex-col items-stretch justify-center gap-3 pt-1 sm:flex-row sm:items-center sm:pt-2">
                      <Link
                        href="/login"
                        className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-center text-sm font-semibold text-slate-950 shadow-sm transition-colors hover:bg-slate-100 sm:w-auto sm:px-6"
                      >
                        <span>Começar com Google ou Microsoft 365</span>
                        <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                      </Link>
                    </div>

                    <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-xs text-slate-400">
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                      <span>Cancele antes do 15º dia sem cobrança</span>
                      <span aria-hidden="true">·</span>
                      <span>Sem senha própria</span>
                    </p>
                  </div>
                </div>
              </Reveal>
            </div>
          </section>
        </main>

        {/* Rodapé minimalista */}
        <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/70">
          <div className="mx-auto max-w-6xl px-4 pt-12 pb-10 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
              <div className="space-y-3">
                <BrandMark size="sm" showWordmark />
                <p className="max-w-xs text-xs leading-relaxed text-[var(--text-muted)]">
                  Sistema pessoal de finanças, metas e rotina com assistente IA multimodal na nuvem.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-4 sm:gap-6 md:col-span-3">
                <div className="min-w-0 space-y-3">
                  <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                    Produto
                  </h3>
                  <ul className="space-y-2 text-xs text-[var(--text-secondary)] sm:text-sm">
                    <li>
                      <a href="#produto" className="transition-colors hover:text-[var(--text-primary)]">
                        Produto
                      </a>
                    </li>
                    <li>
                      <a href="#recursos" className="transition-colors hover:text-[var(--text-primary)]">
                        Recursos
                      </a>
                    </li>
                    <li>
                      <a href="#precos" className="transition-colors hover:text-[var(--text-primary)]">
                        Preços
                      </a>
                    </li>
                  </ul>
                </div>

                <div className="min-w-0 space-y-3">
                  <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                    Conta
                  </h3>
                  <ul className="space-y-2 text-xs text-[var(--text-secondary)] sm:text-sm">
                    <li>
                      <Link href="/login" className="transition-colors hover:text-[var(--text-primary)]">
                        Entrar
                      </Link>
                    </li>
                    <li>
                      <Link href="/login" className="transition-colors hover:text-[var(--text-primary)]">
                        Criar conta
                      </Link>
                    </li>
                  </ul>
                </div>

                <div className="min-w-0 space-y-3">
                  <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                    Legal
                  </h3>
                  <ul className="space-y-2 text-xs text-[var(--text-secondary)] sm:text-sm">
                    <li>
                      <a href="#faq" className="transition-colors hover:text-[var(--text-primary)]">
                        Termos de uso
                      </a>
                    </li>
                    <li>
                      <a href="#faq" className="transition-colors hover:text-[var(--text-primary)]">
                        Privacidade
                      </a>
                    </li>
                    <li>
                      <a
                        href="mailto:contato@lifinos.app"
                        className="transition-colors hover:text-[var(--text-primary)]"
                      >
                        Contato
                      </a>
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="mt-10 flex flex-col items-start justify-between gap-2 border-t border-[var(--border-subtle)] pt-6 text-xs text-[var(--text-muted)] sm:flex-row sm:items-center">
              <span>© 2026 LiFin OS. Todos os direitos reservados.</span>
              <span className="font-mono text-[11px]">Finanças · Metas · Rotina · IA</span>
            </div>
          </div>
        </footer>
      </div>
    </LandingMotionProvider>
  );
}
