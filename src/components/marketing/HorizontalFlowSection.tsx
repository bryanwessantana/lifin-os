'use client';

import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import { Camera, LineChart, Sparkles } from 'lucide-react';
import { useRef } from 'react';
import { EASE_EXPO, Reveal } from '@/components/marketing/MotionPrimitives';

const FLOW_STEPS = [
  {
    code: '01',
    icon: Camera,
    title: 'Capture em 2s',
    description:
      'Envie a foto de uma nota fiscal ou Pix, fale no microfone ou use o Smart Quick Add direto pelo teclado.',
    chip: 'Foto · Voz · ⌘K',
    accent: 'group-hover:border-cyan-500/45 group-hover:shadow-[0_12px_36px_-18px_rgba(6,182,212,0.45)]',
    badgeTone: 'text-cyan-600 dark:text-cyan-400 border-cyan-500/30 bg-cyan-500/10',
  },
  {
    code: '02',
    icon: Sparkles,
    title: 'Confirme com a IA',
    description:
      'O assistente estrutura categoria, valor, data e impacto no saldo em uma prévia clara — sempre com Desfazer.',
    chip: 'Prévia + Desfazer',
    accent: 'group-hover:border-emerald-500/45 group-hover:shadow-[0_12px_36px_-18px_rgba(16,185,129,0.45)]',
    badgeTone: 'text-emerald-600 dark:text-emerald-400 border-emerald-500/30 bg-emerald-500/10',
  },
  {
    code: '03',
    icon: LineChart,
    title: 'Evolua todo mês',
    description:
      'Financeiro, Metas e Rotina Semanal se atualizam juntos na nuvem, mostrando sua evolução real mês após mês.',
    chip: 'Sync em tempo real',
    accent: 'group-hover:border-cyan-500/45 group-hover:shadow-[0_12px_36px_-18px_rgba(6,182,212,0.45)]',
    badgeTone: 'text-cyan-600 dark:text-cyan-400 border-cyan-500/30 bg-cyan-500/10',
  },
];

export function HorizontalFlowSection() {
  const prefersReduced = useReducedMotion();
  const flowRef = useRef<HTMLDivElement | null>(null);

  const { scrollYProgress } = useScroll({
    target: flowRef,
    offset: ['start 82%', 'end 55%'],
  });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    restDelta: 0.001,
  });
  const lineScale = useTransform(smoothProgress, [0, 1], [0, 1]);

  return (
    <section
      id="como-funciona"
      aria-labelledby="flow-heading"
      className="scroll-mt-24 border-y border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 py-20 sm:py-28"
    >
      <div className="mx-auto max-w-6xl space-y-14 px-4 sm:px-6 lg:px-8">
        <Reveal className="mx-auto max-w-2xl space-y-3 text-center">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-cyan-600 dark:text-cyan-400">
            Como funciona
          </p>
          <h2
            id="flow-heading"
            className="text-3xl font-bold tracking-[-0.03em] text-[var(--text-primary)] sm:text-4xl"
          >
            Do registro instantâneo ao controle mensal.
          </h2>
        </Reveal>

        {/* Fluxo conectado dinamicamente ao scroll */}
        <div ref={flowRef} className="relative">
          {/* Linha horizontal conectora no desktop */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-9 right-[16%] left-[16%] hidden h-[2px] overflow-hidden rounded-full bg-[var(--border-subtle)] md:block"
          >
            <motion.div
              style={{
                scaleX: prefersReduced ? 1 : lineScale,
                transformOrigin: 'left',
              }}
              className="h-full w-full bg-gradient-to-r from-cyan-500 via-emerald-500 to-cyan-500"
            />
          </div>

          {/* Linha vertical conectora no mobile */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-7 bottom-7 left-[27px] w-[2px] overflow-hidden rounded-full bg-[var(--border-subtle)] md:hidden"
          >
            <motion.div
              style={{
                scaleY: prefersReduced ? 1 : lineScale,
                transformOrigin: 'top',
              }}
              className="h-full w-full bg-gradient-to-b from-cyan-500 via-emerald-500 to-cyan-500"
            />
          </div>

          <ol className="relative grid grid-cols-1 gap-6 md:grid-cols-3 md:gap-7">
            {FLOW_STEPS.map((step, index) => {
              const Icon = step.icon;
              return (
                <motion.li
                  key={step.code}
                  initial={prefersReduced ? false : { opacity: 0, y: 22 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.55, delay: index * 0.14, ease: EASE_EXPO }}
                  className="group relative flex items-start gap-4 md:flex-col md:items-center md:gap-5"
                >
                  {/* Nó numerado conectado à linha */}
                  <motion.div
                    whileHover={prefersReduced ? undefined : { scale: 1.06 }}
                    transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                    className="relative z-10 flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] transition-colors duration-200 group-hover:border-cyan-500/50 md:h-[72px] md:w-[72px]"
                  >
                    <Icon
                      className="h-5 w-5 text-cyan-600 transition-transform duration-200 group-hover:scale-110 dark:text-cyan-400 md:h-6 md:w-6"
                      aria-hidden="true"
                    />
                    <span
                      className={`absolute -top-2 -right-2 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold shadow-2xs ${step.badgeTone}`}
                    >
                      {step.code}
                    </span>
                  </motion.div>

                  {/* Card com hover refinado */}
                  <div
                    className={`min-w-0 flex-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 p-5 transition-all duration-200 md:w-full md:flex-initial md:text-center sm:p-6 ${step.accent}`}
                  >
                    <h3 className="text-base font-bold tracking-tight text-[var(--text-primary)] sm:text-lg">
                      {step.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                      {step.description}
                    </p>
                    <span className="mt-3.5 inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[var(--text-muted)]">
                      {step.chip}
                    </span>
                  </div>
                </motion.li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
