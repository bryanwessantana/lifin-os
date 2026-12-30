import { ArrowLeft, Calendar, FileText, Mail, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { LegalTocNav, type LegalTocItem } from '@/components/marketing/LegalTocNav';
import { PublicFooter } from '@/components/marketing/PublicFooter';
import { PublicNavbar } from '@/components/marketing/PublicNavbar';

export type { LegalTocItem };

interface LegalPageShellProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  updatedAt: string;
  icon: 'terms' | 'privacy';
  toc: LegalTocItem[];
  siblingHref: string;
  siblingLabel: string;
  children: ReactNode;
}

export function LegalPageShell({
  eyebrow,
  title,
  subtitle,
  updatedAt,
  icon,
  toc,
  siblingHref,
  siblingLabel,
  children,
}: LegalPageShellProps) {
  const Icon = icon === 'privacy' ? ShieldCheck : FileText;

  return (
    <div className="min-h-screen overflow-x-clip bg-[var(--bg-app)] font-sans text-[var(--text-primary)]">
      <PublicNavbar />

      {/* Cabeçalho editorial com sutil grid/glow alinhado à landing page */}
      <section className="relative border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/55">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-[radial-gradient(ellipse_at_top,rgba(6,182,212,0.10),transparent_68%)] dark:bg-[radial-gradient(ellipse_at_top,rgba(6,182,212,0.14),transparent_68%)]"
        />
        <div className="relative mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <Link
            href="/"
            className="mb-6 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Voltar para a página inicial
          </Link>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/25 bg-cyan-500/10 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {eyebrow}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 font-mono text-[11px] text-[var(--text-muted)]">
              <Calendar className="h-3 w-3" aria-hidden="true" />
              Atualizado em {updatedAt}
            </span>
          </div>

          <h1 className="mt-4 text-3xl font-bold tracking-[-0.03em] text-[var(--text-primary)] sm:text-4xl lg:text-5xl">
            {title}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
            {subtitle}
          </p>
        </div>
      </section>

      {/* Conteúdo principal + Índice lateral fixo com Scroll-Spy no desktop */}
      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start lg:gap-12">
          <aside className="self-start lg:sticky lg:top-24">
            <LegalTocNav
              toc={toc}
              siblingHref={siblingHref}
              siblingLabel={siblingLabel}
            />
          </aside>

          <article className="min-w-0 space-y-8">
            {children}

            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-card)]">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-[var(--text-primary)]">
                    Dúvidas sobre este documento?
                  </h2>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
                    Fale diretamente com nossa equipe sobre privacidade, faturamento ou suporte.
                  </p>
                </div>
                <a
                  href="mailto:contato@lifinos.app"
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]"
                >
                  <Mail className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                  contato@lifinos.app
                </a>
              </div>
            </section>
          </article>
        </div>
      </main>

      {/* Rodapé unificado com a landing page */}
      <PublicFooter />
    </div>
  );
}

export function LegalSection({
  id,
  number,
  title,
  children,
}: {
  id: string;
  number: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className="scroll-mt-24 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-card)] sm:p-7"
    >
      <div className="mb-3 flex items-baseline gap-2.5">
        <span className="font-mono text-xs font-semibold text-cyan-600 dark:text-cyan-400">
          {number}
        </span>
        <h2 className="text-lg font-semibold tracking-tight text-[var(--text-primary)] sm:text-xl">
          {title}
        </h2>
      </div>
      <div className="space-y-3 text-sm leading-relaxed text-[var(--text-secondary)]">
        {children}
      </div>
    </section>
  );
}
