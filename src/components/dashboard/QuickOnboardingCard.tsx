'use client';

import {
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Circle,
  PiggyBank,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import { formatBRL } from '@/lib/format';
import { t } from '@/lib/i18n';

interface QuickOnboardingCardProps {
  monthlySavingsTarget: number;
  hasFirstFinanceEntry: boolean;
  hasWeeklyTemplateOrTasks: boolean;
  onSetMonthlySavingsTarget: (amount: number) => void;
  onDismiss: () => void;
}

const SAVINGS_PRESETS = [500, 1000, 2000] as const;

export function QuickOnboardingCard({
  monthlySavingsTarget,
  hasFirstFinanceEntry,
  hasWeeklyTemplateOrTasks,
  onSetMonthlySavingsTarget,
  onDismiss,
}: QuickOnboardingCardProps) {
  const { accountProfile } = useLifeOs();
  const lang = accountProfile.language;
  const isEn = lang === 'en';
  const [editingTarget, setEditingTarget] = useState(false);
  const [targetInput, setTargetInput] = useState(
    monthlySavingsTarget > 0 ? String(monthlySavingsTarget) : '1000',
  );

  const step1Done = monthlySavingsTarget > 0;
  const step2Done = hasFirstFinanceEntry;
  const step3Done = hasWeeklyTemplateOrTasks;
  const completedCount = Number(step1Done) + Number(step2Done) + Number(step3Done);

  const handleSaveTarget = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(targetInput.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    onSetMonthlySavingsTarget(Math.round(parsed * 100) / 100);
    setEditingTarget(false);
  };

  return (
    <section
      aria-label={t(lang, 'onboarding.title')}
      className="relative overflow-hidden rounded-2xl border border-cyan-500/25 bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] sm:p-6"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -top-20 h-44 w-44 rounded-full bg-cyan-500/10 blur-3xl"
      />

      <div className="relative space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                {t(lang, 'onboarding.eyebrow')}
              </span>
              <Badge tone={completedCount === 3 ? 'emerald' : 'cyan'} className="font-mono">
                {completedCount}/3 {isEn ? 'done' : 'concluídos'}
              </Badge>
            </div>
            <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)] sm:text-lg">
              {t(lang, 'onboarding.title')}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {t(lang, 'onboarding.subtitle')}
            </p>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label={t(lang, 'onboarding.dismiss')}
            title={t(lang, 'onboarding.dismiss')}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {/* Passo 1: Meta de Sobra Mensal */}
          <div
            className={cn(
              'flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors',
              step1Done
                ? 'border-emerald-500/25 bg-emerald-500/5'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65',
            )}
          >
            <div className="flex items-start gap-2.5">
              {step1Done ? (
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
              ) : (
                <Circle
                  className="mt-0.5 h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400"
                  aria-hidden="true"
                />
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  1. {t(lang, 'onboarding.step1.title')}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  {step1Done
                    ? `${isEn ? 'Current goal' : 'Meta atual'}: ${formatBRL(monthlySavingsTarget)}/${isEn ? 'mo' : 'mês'}`
                    : isEn
                      ? 'How much do you want to save each month?'
                      : 'Quanto você quer guardar por mês?'}
                </p>
              </div>
            </div>

            {editingTarget ? (
              <form onSubmit={handleSaveTarget} className="space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  {SAVINGS_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setTargetInput(String(preset))}
                      className="cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-[11px] font-medium text-[var(--text-secondary)] hover:border-cyan-500/40 hover:text-[var(--text-primary)]"
                    >
                      {formatBRL(preset)}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <Input
                    inputSize="sm"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    autoFocus
                    value={targetInput}
                    onChange={(e) => setTargetInput(e.target.value)}
                    aria-label="Valor da meta de sobra mensal"
                    className="font-mono"
                  />
                  <Button type="submit" variant="primary" size="sm" icon={<Check className="h-3.5 w-3.5" />}>
                    {t(lang, 'common.save')}
                  </Button>
                </div>
              </form>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setEditingTarget(true)}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-400"
                >
                  <PiggyBank className="h-3.5 w-3.5" aria-hidden="true" />
                  {step1Done
                    ? isEn
                      ? 'Adjust amount'
                      : 'Ajustar valor'
                    : t(lang, 'onboarding.step1.cta')}
                </button>
                <Link
                  href="/settings/rules"
                  className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  {isEn ? 'Rules →' : 'Regras →'}
                </Link>
              </div>
            )}
          </div>

          {/* Passo 2: Cadastrar 1ª conta fixa ou receita */}
          <div
            className={cn(
              'flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors',
              step2Done
                ? 'border-emerald-500/25 bg-emerald-500/5'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65',
            )}
          >
            <div className="flex items-start gap-2.5">
              {step2Done ? (
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
              ) : (
                <Circle
                  className="mt-0.5 h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400"
                  aria-hidden="true"
                />
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  2. {t(lang, 'onboarding.step2.title')}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  {step2Done
                    ? t(lang, 'onboarding.step2.done')
                    : isEn
                      ? 'Log your salary or main recurring bill.'
                      : 'Lance seu salário ou principal conta recorrente.'}
                </p>
              </div>
            </div>

            <Link
              href="/finances"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-400"
            >
              <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t(lang, 'onboarding.step2.cta')}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {/* Passo 3: Escolher Template de Semana */}
          <div
            className={cn(
              'flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors',
              step3Done
                ? 'border-emerald-500/25 bg-emerald-500/5'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65',
            )}
          >
            <div className="flex items-start gap-2.5">
              {step3Done ? (
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
              ) : (
                <Circle
                  className="mt-0.5 h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400"
                  aria-hidden="true"
                />
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  3. {t(lang, 'onboarding.step3.title')}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  {step3Done
                    ? t(lang, 'onboarding.step3.done')
                    : isEn
                      ? 'Apply a ready-made weekly tasks template.'
                      : 'Aplique um modelo pronto de tarefas semanais.'}
                </p>
              </div>
            </div>

            <Link
              href="/settings/rules#templates"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-400"
            >
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t(lang, 'onboarding.step3.cta')}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
