'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  Camera,
  Check,
  CheckCircle2,
  MessageSquareText,
  Mic,
  PiggyBank,
  Plus,
  RotateCcw,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  AnimatedCounter,
  EASE_EXPO,
  Reveal,
  SpotlightCard,
} from '@/components/marketing/MotionPrimitives';
import { cn } from '@/lib/cn';

const QUICK_ADD_DEMOS = [
  {
    phrase: 'Almoço 35 VR',
    tokens: [
      { label: 'Tipo', value: 'Saída' },
      { label: 'Valor', value: 'R$ 35,00' },
      { label: 'Meio', value: 'VR' },
    ],
  },
  {
    phrase: 'Aporte 500 reserva',
    tokens: [
      { label: 'Tipo', value: 'Meta' },
      { label: 'Valor', value: 'R$ 500,00' },
      { label: 'Destino', value: 'Reserva' },
    ],
  },
  {
    phrase: 'Treino academia',
    tokens: [
      { label: 'Tipo', value: 'Rotina' },
      { label: 'Bloco', value: 'Hoje' },
      { label: 'Status', value: 'Pronto' },
    ],
  },
] as const;

const HEATMAP_LEVELS = [
  1, 3, 2, 3, 3, 2, 1,
  2, 3, 3, 2, 3, 3, 2,
  3, 2, 3, 3, 2, 3, 3,
  3, 3, 2, 3, 3, 3, 2,
];

type AiEngineId = 'groq' | 'gemini' | 'claude' | 'openrouter';

const AI_ENGINES: Array<{
  id: AiEngineId;
  name: string;
  hoverClass: string;
}> = [
  {
    id: 'groq',
    name: 'Groq',
    hoverClass:
      'hover:border-[#F55036]/45 hover:bg-[#F55036]/[0.07] dark:hover:border-[#F55036]/50 dark:hover:bg-[#F55036]/12',
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    hoverClass:
      'hover:border-[#4285F4]/45 hover:bg-[#4285F4]/[0.07] dark:hover:border-[#60A5FA]/50 dark:hover:bg-[#4285F4]/12',
  },
  {
    id: 'claude',
    name: 'Anthropic Claude',
    hoverClass:
      'hover:border-[#D97757]/45 hover:bg-[#D97757]/[0.07] dark:hover:border-[#E59273]/50 dark:hover:bg-[#D97757]/12',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    hoverClass:
      'hover:border-[#6366F1]/45 hover:bg-[#6366F1]/[0.07] dark:hover:border-[#818CF8]/50 dark:hover:bg-[#6366F1]/12',
  },
];

function AiEngineIcon({ id }: { id: AiEngineId }) {
  if (id === 'groq') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="h-3.5 w-3.5 shrink-0 text-[#F55036]"
        aria-hidden="true"
      >
        <path
          d="M12 3a9 9 0 1 0 9 9v-1.2h-7.8v2.6h4.9A6.4 6.4 0 1 1 12 5.6c1.9 0 3.6.8 4.8 2.1l1.9-1.9A9 9 0 0 0 12 3Z"
          fill="currentColor"
        />
      </svg>
    );
  }

  if (id === 'gemini') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="h-3.5 w-3.5 shrink-0"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="lifin-gemini-grad" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4285F4" />
            <stop offset="55%" stopColor="#9B72CB" />
            <stop offset="100%" stopColor="#D96570" />
          </linearGradient>
        </defs>
        <path
          d="M12 2.2c.6 5.2 4.6 9.2 9.8 9.8-5.2.6-9.2 4.6-9.8 9.8-.6-5.2-4.6-9.2-9.8-9.8 5.2-.6 9.2-4.6 9.8-9.8Z"
          fill="url(#lifin-gemini-grad)"
        />
      </svg>
    );
  }

  if (id === 'claude') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="h-3.5 w-3.5 shrink-0 text-[#D97757]"
        aria-hidden="true"
      >
        <path
          d="M12 2.5v19M2.5 12h19M5.3 5.3l13.4 13.4M18.7 5.3L5.3 18.7"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
        <circle cx="12" cy="12" r="2.2" fill="currentColor" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className="h-3.5 w-3.5 shrink-0 text-[#6366F1] dark:text-[#818CF8]"
      aria-hidden="true"
    >
      <path
        d="M4.5 12h4.2c1.8 0 2.7-5 5-5h5.8M4.5 12h4.2c1.8 0 2.7 5 5 5h5.8"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M17.2 4.8L19.8 7l-2.6 2.2M17.2 14.8l2.6 2.2-2.6 2.2"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="4.5" cy="12" r="2" fill="currentColor" />
    </svg>
  );
}

export function BentoFeaturesSection() {
  const prefersReduced = useReducedMotion();

  // Animação de digitação do Smart Quick Add
  const [demoIndex, setDemoIndex] = useState(0);
  const [typedLength, setTypedLength] = useState<number>(QUICK_ADD_DEMOS[0].phrase.length);

  // Interação de aporte rápido em Metas & Reserva
  const [goalBalance, setGoalBalance] = useState(15600);
  const goalTarget = 20000;
  const goalPercent = Math.min(100, Math.round((goalBalance / goalTarget) * 100));

  // Interação de Confirmar / Desfazer na prévia estruturada da IA
  const [bentoActionConfirmed, setBentoActionConfirmed] = useState(false);

  useEffect(() => {
    if (prefersReduced) return;

    const currentPhrase = QUICK_ADD_DEMOS[demoIndex].phrase;
    if (typedLength < currentPhrase.length) {
      const timer = setTimeout(() => setTypedLength((len) => len + 1), 65);
      return () => clearTimeout(timer);
    }

    const pauseTimer = setTimeout(() => {
      setDemoIndex((idx) => (idx + 1) % QUICK_ADD_DEMOS.length);
      setTypedLength(0);
    }, 2200);
    return () => clearTimeout(pauseTimer);
  }, [demoIndex, typedLength, prefersReduced]);

  const currentDemo = QUICK_ADD_DEMOS[demoIndex];
  const visibleText = prefersReduced
    ? currentDemo.phrase
    : currentDemo.phrase.slice(0, typedLength);
  const tokensVisible = prefersReduced || typedLength >= currentDemo.phrase.length - 2;

  const handleQuickDeposit = () => {
    setGoalBalance((prev) => (prev + 500 > goalTarget ? 15600 : prev + 500));
  };

  return (
    <section
      id="recursos"
      aria-labelledby="recursos-heading"
      className="scroll-mt-20 pt-12 pb-20 sm:pt-16 sm:pb-24 md:scroll-mt-24"
    >
      <div className="mx-auto max-w-6xl space-y-12 px-4 sm:px-6 lg:px-8">
        <Reveal className="max-w-2xl space-y-3">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-cyan-600 dark:text-cyan-400">
            Recursos
          </p>
          <h2
            id="recursos-heading"
            className="text-3xl font-bold tracking-[-0.03em] text-[var(--text-primary)] sm:text-4xl"
          >
            Projetado para velocidade no dia a dia e clareza no longo prazo.
          </h2>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
            Cada módulo conversa entre si: o que você captura por voz ou foto atualiza seu caixa,
            suas metas e seus indicadores de rotina no mesmo instante.
          </p>
        </Reveal>

        {/* Bento Grid Assimétrico (6 colunas no desktop) */}
        <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-6">
          {/* Card 1 (Largo: col-span-4) — Assistente IA Multimodal */}
          <Reveal className="min-w-0 md:col-span-4" delay={0.04}>
            <SpotlightCard accent="cyan" className="h-full min-w-0 p-5 sm:p-7">
              <div className="flex h-full min-w-0 flex-col justify-between gap-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 max-w-md space-y-2">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/12 text-cyan-600 dark:text-cyan-400">
                      <Sparkles className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h3 className="pt-1 text-lg font-bold tracking-tight text-[var(--text-primary)]">
                      Assistente IA Multimodal
                    </h3>
                    <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                      Converse em texto, fale pelo microfone (Whisper) ou envie fotos de
                      comprovantes. Toda alteração passa por prévia explícita e botão Desfazer.
                    </p>
                  </div>

                  {/* Provedores suportados com ícones vetoriais oficiais */}
                  <div className="flex max-w-full flex-wrap gap-2">
                    {AI_ENGINES.map((engine) => (
                      <span
                        key={engine.id}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] shadow-2xs transition-colors duration-200 sm:px-3 sm:text-xs',
                          engine.hoverClass,
                        )}
                      >
                        <AiEngineIcon id={engine.id} />
                        <span>{engine.name}</span>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Transparência de capacidades por provedor */}
                <div className="grid grid-cols-1 gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 px-3.5 py-3 text-[11px] leading-relaxed text-[var(--text-secondary)] sm:grid-cols-2">
                  <div>
                    <span className="font-semibold text-[var(--text-primary)]">
                      Texto &amp; Voz (Whisper):
                    </span>{' '}
                    Groq (padrão gratuito), Google Gemini, Anthropic Claude e OpenRouter.
                  </div>
                  <div>
                    <span className="font-semibold text-[var(--text-primary)]">
                      Leitura de Imagens:
                    </span>{' '}
                    requer provedor/API key com visão (Google Gemini, Anthropic Claude ou OpenRouter).
                  </div>
                </div>

                {/* Mini-UI Viva: Entrada multimodal -> Extração estruturada */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="flex min-w-0 flex-col justify-between gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 p-3.5 sm:col-span-5 sm:p-4">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Entradas aceitas
                    </p>
                    <div className="space-y-2">
                      {[
                        { icon: Mic, label: 'Voz em português (Whisper)' },
                        { icon: MessageSquareText, label: 'Chat em linguagem natural' },
                        { icon: Camera, label: 'Foto de nota (provedor com visão)' },
                      ].map((row) => (
                        <div
                          key={row.label}
                          className="flex min-w-0 items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]"
                        >
                          <row.icon className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                          <span className="truncate">{row.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div
                    className={cn(
                      'flex min-w-0 flex-col justify-between gap-3 rounded-2xl border bg-[var(--bg-elevated)]/80 p-3.5 transition-colors sm:col-span-7 sm:p-4',
                      bentoActionConfirmed
                        ? 'border-emerald-500/40 bg-emerald-500/[0.05]'
                        : 'border-cyan-500/25',
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={cn(
                          'font-mono text-[10px] font-semibold uppercase tracking-wider',
                          bentoActionConfirmed
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-cyan-600 dark:text-cyan-400',
                        )}
                      >
                        {bentoActionConfirmed ? 'Lançamento aplicado' : 'Prévia estruturada'}
                      </span>
                      <span
                        className={cn(
                          'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold',
                          bentoActionConfirmed
                            ? 'bg-emerald-500/18 text-emerald-700 dark:text-emerald-300'
                            : 'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300',
                        )}
                      >
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        {bentoActionConfirmed ? 'Lançado no fluxo do mês' : 'Validado'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs">
                      <div className="min-w-0">
                        <p className="text-[10px] text-[var(--text-muted)]">Estabelecimento</p>
                        <p className="truncate font-semibold text-[var(--text-primary)]">
                          Mercado Central
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] text-[var(--text-muted)]">Valor extraído</p>
                        <p className="truncate font-mono font-bold text-[var(--text-primary)]">
                          -R$ 148,90
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] text-[var(--text-muted)]">Categoria</p>
                        <p className="truncate font-medium text-[var(--text-secondary)]">
                          Alimentação
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] text-[var(--text-muted)]">Pagamento</p>
                        <p className="truncate font-medium text-[var(--text-secondary)]">
                          Crédito · Pago
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <AnimatePresence mode="wait" initial={false}>
                        {bentoActionConfirmed ? (
                          <motion.span
                            key="bento-confirmed"
                            initial={{ opacity: 0, y: 3 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -3 }}
                            transition={{ duration: 0.18, ease: EASE_EXPO }}
                            className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-300"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            Lançado no fluxo do mês
                          </motion.span>
                        ) : (
                          <motion.span
                            key="bento-pending"
                            initial={{ opacity: 0, y: 3 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -3 }}
                            transition={{ duration: 0.18, ease: EASE_EXPO }}
                            className="text-[var(--text-muted)]"
                          >
                            Ação pronta para confirmação
                          </motion.span>
                        )}
                      </AnimatePresence>

                      <div className="flex items-center gap-1.5">
                        {!bentoActionConfirmed ? (
                          <button
                            type="button"
                            onClick={() => setBentoActionConfirmed(true)}
                            className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg bg-cyan-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-cyan-500 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                            Confirmar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setBentoActionConfirmed(false)}
                            className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
                          >
                            <RotateCcw className="h-3 w-3" aria-hidden="true" />
                            Desfazer
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </SpotlightCard>
          </Reveal>

          {/* Card 2 (Médio: col-span-2) — Smart Quick Add com Voz */}
          <Reveal className="min-w-0 md:col-span-2" delay={0.1}>
            <SpotlightCard accent="emerald" className="h-full min-w-0 p-5 sm:p-7">
              <div className="flex h-full min-w-0 flex-col justify-between gap-5">
                <div className="space-y-2">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                    <Zap className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="pt-1 text-lg font-bold tracking-tight text-[var(--text-primary)]">
                    Smart Quick Add com Voz
                  </h3>
                  <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                    Digite ou fale uma frase curta — valor, categoria e meio de pagamento são
                    extraídos na hora.
                  </p>
                </div>

                {/* Mini-UI Viva: Typing animation + parser tokens */}
                <div className="min-w-0 space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 p-3.5">
                  <div className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2.5">
                    <span className="min-h-[1.25rem] min-w-0 flex-1 truncate font-mono text-xs font-medium text-[var(--text-primary)]">
                      {visibleText}
                      {!prefersReduced && (
                        <span
                          aria-hidden="true"
                          className="ml-0.5 inline-block h-3.5 w-0.5 animate-pulse bg-cyan-500 align-middle"
                        />
                      )}
                    </span>
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                      <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>

                  <div className="min-h-[54px]">
                    <AnimatePresence mode="wait">
                      {tokensVisible && (
                        <motion.div
                          key={currentDemo.phrase}
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.2, ease: EASE_EXPO }}
                          className="flex flex-wrap gap-1.5"
                        >
                          {currentDemo.tokens.map((tok) => (
                            <span
                              key={tok.label}
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px]"
                            >
                              <span className="text-[var(--text-muted)]">{tok.label}:</span>
                              <span className="font-mono font-semibold text-[var(--text-primary)]">
                                {tok.value}
                              </span>
                            </span>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </div>
            </SpotlightCard>
          </Reveal>

          {/* Card 3 (Médio: col-span-2) — Metas & Reserva */}
          <Reveal className="min-w-0 md:col-span-2" delay={0.14}>
            <SpotlightCard accent="emerald" className="h-full min-w-0 p-5 sm:p-7">
              <div className="flex h-full min-w-0 flex-col justify-between gap-5">
                <div className="space-y-2">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                    <PiggyBank className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="pt-1 text-lg font-bold tracking-tight text-[var(--text-primary)]">
                    Metas & Reserva
                  </h3>
                  <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                    Aportes vinculados ao fluxo do mês com progresso claro do acumulado até o alvo.
                  </p>
                </div>

                {/* Mini-UI Viva: Barra animada + aporte rápido clicável */}
                <div className="min-w-0 space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 p-3.5 sm:p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                      <Target className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
                      <span className="truncate">Reserva 2026</span>
                    </span>
                    <span className="shrink-0 font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
                      {goalPercent}%
                    </span>
                  </div>

                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <motion.div
                      animate={{ width: `${goalPercent}%` }}
                      transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                      className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-500"
                    />
                  </div>

                  <div className="flex flex-wrap items-baseline justify-between gap-1 font-mono text-xs">
                    <AnimatedCounter
                      value={goalBalance}
                      prefix="R$ "
                      className="font-bold text-[var(--text-primary)]"
                    />
                    <span className="text-[var(--text-muted)]">de R$ 20.000</span>
                  </div>

                  <button
                    type="button"
                    onClick={handleQuickDeposit}
                    className="flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-emerald-500/40 hover:bg-emerald-500/8"
                  >
                    {goalBalance >= goalTarget ? (
                      <>
                        <RotateCcw className="h-3.5 w-3.5 shrink-0 text-cyan-500" aria-hidden="true" />
                        <span>Reiniciar simulação</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
                        <span>Simular aporte +R$ 500</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </SpotlightCard>
          </Reveal>

          {/* Card 4 (Largo: col-span-4) — Rotina & Performance Integradas */}
          <Reveal className="min-w-0 md:col-span-4" delay={0.18}>
            <SpotlightCard accent="cyan" className="h-full min-w-0 p-5 sm:p-7">
              <div className="flex h-full min-w-0 flex-col justify-between gap-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 max-w-md space-y-2">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/12 text-cyan-600 dark:text-cyan-400">
                      <Activity className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h3 className="pt-1 text-lg font-bold tracking-tight text-[var(--text-primary)]">
                      Rotina & Performance Integradas
                    </h3>
                    <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                      Grade horária semanal, tarefas com rollover automático e índice combinado
                      ponderado entre execução semanal e constância diária.
                    </p>
                  </div>

                  <div className="shrink-0 rounded-2xl border border-cyan-500/25 bg-cyan-500/8 px-3.5 py-2 text-right">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Índice Combinado
                    </p>
                    <p className="text-2xl font-bold text-cyan-600 dark:text-cyan-400">
                      <AnimatedCounter value={86} suffix="%" />
                    </p>
                  </div>
                </div>

                {/* Mini-UI Viva: Heatmap + Checklist semanal */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:gap-4">
                  <div className="min-w-0 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 p-3.5 sm:col-span-6 sm:p-4">
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-medium text-[var(--text-muted)]">
                      <span>Consistência (28 dias)</span>
                      <span className="font-mono text-emerald-600 dark:text-emerald-400">
                        +12% vs. ant.
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-7 gap-1 sm:gap-1.5" aria-hidden="true">
                      {HEATMAP_LEVELS.map((level, i) => (
                        <motion.span
                          key={i}
                          initial={prefersReduced ? false : { opacity: 0, scale: 0.7 }}
                          whileInView={{ opacity: 1, scale: 1 }}
                          viewport={{ once: true, amount: 0.3 }}
                          transition={{ duration: 0.25, delay: i * 0.012, ease: EASE_EXPO }}
                          className={cn(
                            'aspect-square rounded-md',
                            level === 3
                              ? 'bg-emerald-500/85 dark:bg-emerald-400/80'
                              : level === 2
                                ? 'bg-cyan-500/50 dark:bg-cyan-400/45'
                                : 'bg-[var(--bg-subtle)]',
                          )}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="flex min-w-0 flex-col justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 p-3.5 sm:col-span-6 sm:p-4">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Semana atual · Pesos 60/40
                    </p>
                    <ul className="space-y-2 text-xs">
                      {[
                        { label: 'Fechar orçamento de dezembro', done: true },
                        { label: '4x Treinos na semana', done: true },
                        { label: 'Revisar aporte da reserva', done: true },
                        { label: 'Planejar metas de janeiro', done: false },
                      ].map((task) => (
                        <li key={task.label} className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={cn(
                              'inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                              task.done
                                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-transparent',
                            )}
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                          </span>
                          <span
                            className={cn(
                              'truncate',
                              task.done
                                ? 'text-[var(--text-primary)]'
                                : 'text-[var(--text-muted)]',
                            )}
                          >
                            {task.label}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </SpotlightCard>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
