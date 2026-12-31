'use client';

import {
  ArrowRight,
  Check,
  CircleAlert,
  CreditCard,
  ExternalLink,
  FlaskConical,
  Gem,
  Info,
  Loader2,
  Minus,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Ticket,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Switch } from '@/components/ui/Switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/Table';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import { isLocalDemoAllowed } from '@/lib/demoMode';
import { formatBRL, formatDateTimeBR } from '@/lib/format';
import {
  parsePlanCheckoutIntentFromParams,
  type PlanCheckoutIntent,
} from '@/lib/planCheckoutIntent';
import { useClientValue } from '@/lib/useClientValue';
import {
  ALL_FEATURES,
  DEFAULT_PLAN_SUBSCRIPTION,
  FEATURE_DEPENDENCIES,
  FEATURE_LABELS,
  FEATURE_PRICES_BRL,
  PLAN_ORDER,
  PLANS,
  calculateBillingPrice,
  calculateSubscriptionPriceBrl,
  describeSubscription,
  getEntitlements,
  getLostFeatures,
  toggleCustomFeatureWithDependencies,
  type FeatureId,
  type PlanSubscription,
} from '@/lib/plans';

export default function ConfiguracoesPlanoPage() {
  const router = useRouter();
  const {
    planSubscription,
    updatePlanSubscription,
    accountProfile,
    isHydrated,
    isCloudSession,
    reloadFromCloud,
  } = useLifeOs();
  // Troca que remove features aguarda confirmação explícita
  const [pending, setPending] = useState<PlanSubscription | null>(null);
  const [dependencyNotice, setDependencyNotice] = useState<string | null>(null);

  // Resgate de código de convite / Beta (suporta ?code=... na URL) e checkout Stripe (?plan=...&billing=...&checkout=1)
  const allowLocalDemo = isLocalDemoAllowed();
  const searchString = useClientValue<string>(() => window.location.search, '');
  const searchParams = new URLSearchParams(searchString);
  const urlCode = (searchParams.get('code') ?? '').trim().toUpperCase();
  const checkoutParam = searchParams.get('checkout');
  const urlPlanIntent = parsePlanCheckoutIntentFromParams(searchParams);
  const shouldAutoCheckout = checkoutParam === '1' && Boolean(urlPlanIntent);
  const autoCheckoutTriggeredRef = useRef<string | null>(null);
  const [draftCode, setDraftCode] = useState<string | null>(null);
  const [isRedeeming, setIsRedeeming] = useState(false);
  const [redeemFeedback, setRedeemFeedback] = useState<{
    tone: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isStartingCheckout, setIsStartingCheckout] = useState(false);
  const [isOpeningPortal, setIsOpeningPortal] = useState(false);
  const [stripeFeedback, setStripeFeedback] = useState<{
    tone: 'info' | 'error' | 'success';
    message: string;
  } | null>(null);

  const codeValue = draftCode ?? urlCode;
  const isBetaActive = planSubscription.source === 'beta_code';
  const hasStripeBilling = Boolean(
    planSubscription.hasStripeSubscription || planSubscription.hasStripeCustomer,
  );
  const isStripeTrialing =
    planSubscription.source === 'stripe' && planSubscription.status === 'trialing';
  const hasActiveSubscription =
    isBetaActive ||
    planSubscription.status === 'active' ||
    Boolean(planSubscription.hasStripeSubscription && isStripeTrialing);
  const isPastDue = planSubscription.status === 'past_due';

  useEffect(() => {
    if (checkoutParam === 'success' && isCloudSession) {
      void reloadFromCloud();
    }
  }, [checkoutParam, isCloudSession, reloadFromCloud]);

  const startStripeCheckout = useCallback(
    async (intentOverride?: PlanCheckoutIntent) => {
      const targetTier = intentOverride?.planTier ?? planSubscription.planTier;
      const targetCycle =
        intentOverride?.billingCycle ?? planSubscription.billingCycle ?? 'monthly';
      const targetAi =
        intentOverride?.includeAiAddon ?? planSubscription.addOns.aiCopilot;
      const targetFeatures =
        targetTier === 'custom'
          ? (intentOverride?.customFeatures ??
              (planSubscription.planTier === 'custom'
                ? (planSubscription.customFeatures ?? [])
                : PLANS[planSubscription.planTier].features))
          : undefined;

      setStripeFeedback(null);
      setIsStartingCheckout(true);
      try {
        const res = await fetch('/api/stripe/checkout', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            planId: targetTier,
            billingCycle: targetCycle,
            includeAiAddon: targetAi,
            ...(targetTier === 'custom' ? { customFeatures: targetFeatures } : {}),
          }),
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          url?: string;
          error?: string;
          message?: string;
        } | null;

        if (!res.ok || !data?.url) {
          setStripeFeedback({
            tone: data?.error === 'stripe_not_configured' ? 'info' : 'error',
            message:
              data?.message ??
              'Não foi possível iniciar o checkout no Stripe agora. Tente novamente.',
          });
          return;
        }

        window.location.assign(data.url);
      } catch {
        setStripeFeedback({
          tone: 'error',
          message: 'Erro de conexão ao iniciar o checkout Stripe. Tente novamente.',
        });
      } finally {
        setIsStartingCheckout(false);
      }
    },
    [planSubscription],
  );

  // Checkout automático após login vindo de `/` ou `/planos` com `?plan=...&billing=...&checkout=1`
  useEffect(() => {
    if (!isHydrated || !isCloudSession || !shouldAutoCheckout || !urlPlanIntent) {
      return;
    }
    if (hasActiveSubscription) {
      router.replace('/home');
      return;
    }
    const triggerKey = `${urlPlanIntent.planTier}:${urlPlanIntent.billingCycle}:${urlPlanIntent.includeAiAddon ? '1' : '0'}:${(urlPlanIntent.customFeatures ?? []).join(',')}`;
    if (autoCheckoutTriggeredRef.current === triggerKey) {
      return;
    }
    autoCheckoutTriggeredRef.current = triggerKey;

    const timer = window.setTimeout(() => {
      void startStripeCheckout(urlPlanIntent);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [
    isHydrated,
    isCloudSession,
    shouldAutoCheckout,
    urlPlanIntent,
    hasActiveSubscription,
    router,
    startStripeCheckout,
  ]);

  const handleStartStripeCheckout = () => startStripeCheckout();

  const handleOpenStripePortal = async () => {
    setStripeFeedback(null);
    setIsOpeningPortal(true);
    try {
      const res = await fetch('/api/stripe/portal', {
        method: 'POST',
        credentials: 'same-origin',
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        url?: string;
        error?: string;
        message?: string;
      } | null;

      if (!res.ok || !data?.url) {
        setStripeFeedback({
          tone: data?.error === 'stripe_not_configured' ? 'info' : 'error',
          message:
            data?.message ??
            'Não foi possível abrir o portal de cobrança agora. Tente novamente.',
        });
        return;
      }

      window.location.assign(data.url);
    } catch {
      setStripeFeedback({
        tone: 'error',
        message: 'Erro de conexão ao abrir o portal de assinatura. Tente novamente.',
      });
    } finally {
      setIsOpeningPortal(false);
    }
  };

  const handleRedeemCode = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = codeValue.trim().toUpperCase();
    if (!cleaned) {
      setRedeemFeedback({
        tone: 'error',
        message: 'Digite um código de convite para resgatar.',
      });
      return;
    }

    setIsRedeeming(true);
    setRedeemFeedback(null);
    try {
      const res = await fetch('/api/billing/redeem-code', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: cleaned }),
      });
      const data = (await res.json().catch(() => null)) as
        | {
            ok?: boolean;
            message?: string;
            subscription?: {
              planTier?: string;
              includesAiAddon?: boolean;
              redeemedCode?: string;
            };
          }
        | null;

      if (!res.ok || !data?.ok) {
        setRedeemFeedback({
          tone: 'error',
          message:
            data?.message ??
            (res.status === 401
              ? 'Faça login com uma conta real para resgatar um código Beta.'
              : 'Não foi possível resgatar o código informado.'),
        });
        return;
      }

      await reloadFromCloud();
      setDraftCode('');

      const tier = data.subscription?.planTier;
      const tierName =
        tier && tier in PLANS ? PLANS[tier as keyof typeof PLANS].name : 'Completo';
      const hasAi = Boolean(data.subscription?.includesAiAddon);
      const unlockedLabel = hasAi ? `${tierName} + IA` : tierName;

      setRedeemFeedback({
        tone: 'success',
        message: `Código resgatado! O plano ${unlockedLabel} foi liberado na sua conta.`,
      });
    } catch {
      setRedeemFeedback({
        tone: 'error',
        message: 'Erro de conexão ao resgatar o código. Tente novamente.',
      });
    } finally {
      setIsRedeeming(false);
    }
  };

  const request = (next: PlanSubscription) => {
    if (getLostFeatures(planSubscription, next).length > 0) setPending(next);
    else {
      setPending(null);
      updatePlanSubscription(next);
    }
  };

  const lost = pending ? getLostFeatures(planSubscription, pending) : [];
  const currentTotalPrice = calculateSubscriptionPriceBrl(planSubscription);
  const currentPlanDef = PLANS[planSubscription.planTier] ?? PLANS.full;
  const currentEntitlements = getEntitlements(planSubscription);
  const enabledFeatureLabels = ALL_FEATURES.filter((f) => currentEntitlements.can(f)).map(
    (f) => FEATURE_LABELS[f],
  );
  const customModules = ALL_FEATURES.filter((f) => f !== 'aiAssistant');
  const activeCustomFeatures =
    planSubscription.planTier === 'custom'
      ? (planSubscription.customFeatures ?? [])
      : PLANS[planSubscription.planTier].features;

  const handleToggleCustomModule = (feature: FeatureId, checked: boolean) => {
    const res = toggleCustomFeatureWithDependencies(
      activeCustomFeatures,
      feature,
      checked,
    );
    setDependencyNotice(res.message);
    request({
      ...planSubscription,
      planTier: 'custom',
      customFeatures: res.features,
    });
  };

  return (
    <div className="space-y-[var(--space-stack)] animate-fade-in">
      {/* Card de checkout direto pós-login (?plan=...&billing=...&checkout=1) */}
      {shouldAutoCheckout && urlPlanIntent && isCloudSession && !hasActiveSubscription && (
        <Card className="border-cyan-500/40 bg-cyan-500/[0.04]">
          <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="cyan">
                  {isStartingCheckout ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <CreditCard />
                  )}
                  14 dias grátis · Stripe Checkout
                </Badge>
                <Badge tone="neutral">
                  {urlPlanIntent.billingCycle === 'annual' ? 'Anual (-20%)' : 'Mensal'}
                </Badge>
              </div>
              <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
                {isStartingCheckout
                  ? `Preparando checkout do plano ${PLANS[urlPlanIntent.planTier].name}…`
                  : `Plano selecionado: ${PLANS[urlPlanIntent.planTier].name}${urlPlanIntent.includeAiAddon ? ' + IA' : ''}`}
              </h2>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {(() => {
                  const monthly = calculateSubscriptionPriceBrl({
                    planTier: urlPlanIntent.planTier,
                    billingCycle: urlPlanIntent.billingCycle,
                    addOns: { aiCopilot: Boolean(urlPlanIntent.includeAiAddon) },
                    customFeatures: urlPlanIntent.customFeatures,
                    simulated: false,
                  });
                  const pricing = calculateBillingPrice(monthly, urlPlanIntent.billingCycle);
                  return urlPlanIntent.billingCycle === 'annual'
                    ? `${formatBRL(pricing.monthlyEquivalentBrl)}/mês (${formatBRL(pricing.annualTotalBrl)}/ano) após o período gratuito de 14 dias.`
                    : `${formatBRL(pricing.monthlyEquivalentBrl)}/mês após o período gratuito de 14 dias. Cancele antes sem pagar nada.`;
                })()}
              </p>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Button
                variant="primary"
                size="sm"
                className="w-full justify-center sm:w-auto"
                disabled={isStartingCheckout}
                onClick={() => void startStripeCheckout(urlPlanIntent)}
                icon={
                  isStartingCheckout ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                  )
                }
              >
                {isStartingCheckout ? 'Redirecionando…' : 'Continuar para o Stripe'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-center sm:w-auto"
                disabled={isStartingCheckout}
                onClick={() => router.replace('/settings/plan')}
              >
                Cancelar
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Resumo em destaque do Plano Atual */}
      <Card className="border-[#111827]/20 dark:border-cyan-500/35">
        <CardContent className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="emerald">
                <Check />
                Seu plano atual
              </Badge>
              <Badge tone="neutral">{currentPlanDef.name}</Badge>
              {planSubscription.addOns.aiCopilot && (
                <Badge tone="violet">
                  <Sparkles />+ IA &amp; Automações
                </Badge>
              )}
              {isBetaActive && (
                <Badge tone="cyan">
                  <Ticket />
                  Acesso Beta
                </Badge>
              )}
              {isStripeTrialing && (
                <Badge tone="cyan">
                  <ShieldCheck />
                  14 dias grátis
                </Badge>
              )}
              {isPastDue && (
                <Badge tone="rose">
                  <CircleAlert />
                  Pagamento pendente
                </Badge>
              )}
            </div>

            <div className="flex flex-wrap items-baseline gap-2.5">
              <h2 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                {describeSubscription(planSubscription)}
              </h2>
              <span className="font-mono text-lg font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {isBetaActive ? 'Acesso Beta' : formatBRL(currentTotalPrice)}
                {!isBetaActive && (
                  <span className="text-xs font-normal text-[var(--text-muted)]">/mês</span>
                )}
              </span>
            </div>

            <p className="text-xs text-[var(--text-muted)]">
              Módulos liberados:{' '}
              <strong className="font-medium text-[var(--text-secondary)]">
                {enabledFeatureLabels.length > 0 ? enabledFeatureLabels.join(' · ') : 'Nenhum módulo ativo'}
              </strong>
            </p>
            {planSubscription.trialEndsAt && isStripeTrialing && (
              <p className="text-xs text-cyan-700 dark:text-cyan-300">
                Período gratuito ativo até{' '}
                <strong>
                  {formatDateTimeBR(planSubscription.trialEndsAt, accountProfile.timezone)}
                </strong>
                . Cancele antes no portal para não ser cobrado.
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {isCloudSession && hasStripeBilling && (
              <Button
                variant="primary"
                size="sm"
                disabled={isOpeningPortal}
                onClick={() => void handleOpenStripePortal()}
                icon={
                  isOpeningPortal ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                  )
                }
              >
                {isOpeningPortal ? 'Abrindo portal…' : 'Gerenciar assinatura'}
              </Button>
            )}
            {isCloudSession && !isBetaActive && !hasStripeBilling && (
              <Button
                variant="primary"
                size="sm"
                disabled={isStartingCheckout}
                onClick={() => void handleStartStripeCheckout()}
                icon={
                  isStartingCheckout ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                  )
                }
              >
                {isStartingCheckout ? 'Iniciando checkout…' : 'Testar 14 dias grátis'}
              </Button>
            )}
            <Link href="/settings/ai" className={buttonClasses('secondary', 'sm')}>
              <Sparkles className="h-3.5 w-3.5 text-violet-500" aria-hidden="true" />
              Gerenciar IA &amp; Automações
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link href="/planos" className={buttonClasses('outline', 'sm')}>
              Vitrine /planos
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </CardContent>
      </Card>

      {(checkoutParam === 'success' || checkoutParam === 'canceled' || stripeFeedback) && (
        <div
          role={stripeFeedback?.tone === 'error' ? 'alert' : 'status'}
          className={cn(
            'flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs leading-relaxed',
            checkoutParam === 'success' || stripeFeedback?.tone === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
              : stripeFeedback?.tone === 'error'
                ? 'border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200'
                : 'border-cyan-500/30 bg-cyan-500/10 text-cyan-900 dark:text-cyan-100',
          )}
        >
          {checkoutParam === 'success' ? (
            <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : stripeFeedback?.tone === 'error' ? (
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <p>
            {stripeFeedback?.message ??
              (checkoutParam === 'success'
                ? 'Assinatura confirmada! Seus 14 dias grátis já estão ativos na sua conta.'
                : 'Checkout cancelado. Nenhuma cobrança foi realizada — você pode tentar novamente quando quiser.')}
          </p>
        </div>
      )}

      {/* Card discreto de Código de Convite / Beta */}
      <Card>
        <CardHeader
          icon={<Ticket />}
          title="Tem um código de convite / beta?"
          description="Resgate seu código de acesso antecipado para liberar o plano Completo + IA sem cobrança."
          actions={
            isBetaActive && planSubscription.redeemedCode ? (
              <Badge tone="emerald">
                <Check />
                Código ativo: {planSubscription.redeemedCode}
              </Badge>
            ) : undefined
          }
        />
        <CardContent className="space-y-3">
          {isCloudSession ? (
            <form
              onSubmit={(e) => void handleRedeemCode(e)}
              className="flex flex-col gap-3 sm:flex-row sm:items-end"
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <label
                  htmlFor="beta-invite-code"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Código de convite
                </label>
                <Input
                  id="beta-invite-code"
                  type="text"
                  value={codeValue}
                  onChange={(e) => {
                    setDraftCode(e.target.value.toUpperCase());
                    if (redeemFeedback) setRedeemFeedback(null);
                  }}
                  placeholder="EX.: LIFIN-BETA-2026"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={64}
                  className="font-mono uppercase tracking-wider"
                  disabled={isRedeeming}
                />
              </div>
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={isRedeeming || !codeValue.trim()}
                className="shrink-0"
              >
                {isRedeeming ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Validando…
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    Resgatar código
                  </>
                )}
              </Button>
            </form>
          ) : (
            <div className="flex flex-col gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Códigos de convite Beta são vinculados à sua conta na nuvem. Entre com Google,
                Microsoft ou Apple para resgatar
                {codeValue ? (
                  <>
                    {' '}
                    o código <code className="font-mono font-semibold text-[var(--text-primary)]">{codeValue}</code>
                  </>
                ) : null}
                .
              </p>
              <Link
                href={
                  codeValue
                    ? `/login?next=${encodeURIComponent(`/settings/plan?code=${codeValue}`)}`
                    : '/login?next=%2Fsettings%2Fplan'
                }
                className={cn(buttonClasses('secondary', 'sm'), 'shrink-0')}
              >
                Entrar na conta
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          )}

          {redeemFeedback && (
            <div
              role={redeemFeedback.tone === 'error' ? 'alert' : 'status'}
              className={cn(
                'flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs',
                redeemFeedback.tone === 'success'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200',
              )}
            >
              {redeemFeedback.tone === 'success' ? (
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              ) : (
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
              )}
              <p className="leading-relaxed">{redeemFeedback.message}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Seleção dos 4 planos */}
      <Card>
        <CardHeader
          icon={<Gem />}
          title="Escolher plano"
          description="Compare e alterne entre os planos modulares. Seus dados nunca são apagados ao reduzir o plano."
          actions={
            <Button
              variant="ghost"
              size="sm"
              onClick={() => request(DEFAULT_PLAN_SUBSCRIPTION)}
              icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Restaurar padrão
            </Button>
          }
        />

        <CardContent className="space-y-5">
          {!isBetaActive && allowLocalDemo && (
            <div className="flex items-start gap-2.5 rounded-xl bg-amber-500/8 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
              <FlaskConical className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p className="leading-relaxed">
                Modo de teste: o plano fica salvo só neste navegador e pode ser trocado à vontade, sem
                cobrança.
              </p>
            </div>
          )}

          {!isBetaActive && !allowLocalDemo && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-500/20 bg-cyan-500/6 px-4 py-3 text-xs text-[var(--text-secondary)]">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
                <p className="leading-relaxed">
                  Todos os planos incluem <strong className="text-[var(--text-primary)]">14 dias grátis</strong>.
                  A cobrança só acontece no 15º dia — cancele antes pelo portal Stripe sem pagar nada.
                </p>
              </div>
              {isCloudSession && !hasStripeBilling && (
                <Button
                  variant="primary"
                  size="xs"
                  disabled={isStartingCheckout}
                  onClick={() => void handleStartStripeCheckout()}
                >
                  {isStartingCheckout ? 'Iniciando…' : 'Testar 14 dias grátis'}
                </Button>
              )}
            </div>
          )}

          <div
            role="radiogroup"
            aria-label="Plano"
            className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4"
          >
            {PLAN_ORDER.map((id) => {
              const plan = PLANS[id];
              const active = planSubscription.planTier === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    setDependencyNotice(null);
                    request({ ...planSubscription, planTier: id });
                  }}
                  className={cn(
                    'flex cursor-pointer flex-col gap-3 rounded-2xl border p-5 text-left transition-colors',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
                    active
                      ? 'border-[#111827] bg-[var(--bg-elevated)] ring-1 ring-[#111827]/15 dark:border-cyan-500/70 dark:ring-cyan-500/25'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]/60',
                  )}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      {plan.name}
                    </span>
                    {active && (
                      <Badge tone="emerald">
                        <Check /> Atual
                      </Badge>
                    )}
                  </span>

                  <span className="font-mono text-2xl font-semibold tracking-tight text-[var(--text-primary)] tabular-nums">
                    {formatBRL(plan.priceMonthlyBrl)}
                    <span className="text-xs font-normal text-[var(--text-muted)]">/mês</span>
                  </span>

                  <span className="text-xs leading-relaxed text-[var(--text-muted)]">
                    {plan.description}
                  </span>

                  <span className="mt-auto flex flex-wrap gap-1.5 pt-2">
                    {plan.features.map((f) => (
                      <Badge key={f} tone="neutral">
                        {FEATURE_LABELS[f]}
                      </Badge>
                    ))}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              role="radio"
              aria-checked={planSubscription.planTier === 'custom'}
              onClick={() =>
                request({
                  ...planSubscription,
                  planTier: 'custom',
                  customFeatures:
                    planSubscription.planTier === 'custom'
                      ? (planSubscription.customFeatures ?? [])
                      : activeCustomFeatures,
                })
              }
              className={cn(
                'flex cursor-pointer flex-col gap-3 rounded-2xl border p-5 text-left transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
                planSubscription.planTier === 'custom'
                  ? 'border-[#111827] bg-[var(--bg-elevated)] ring-1 ring-[#111827]/15 dark:border-cyan-500/70 dark:ring-cyan-500/25'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]/60',
              )}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                  <Sliders className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                  {PLANS.custom.name}
                </span>
                {planSubscription.planTier === 'custom' && (
                  <Badge tone="emerald">
                    <Check /> Atual
                  </Badge>
                )}
              </span>

              <span className="font-mono text-2xl font-semibold tracking-tight text-[var(--text-primary)] tabular-nums">
                {formatBRL(
                  calculateSubscriptionPriceBrl({
                    ...planSubscription,
                    planTier: 'custom',
                    customFeatures: activeCustomFeatures,
                    addOns: { aiCopilot: false },
                  }),
                )}
                <span className="text-xs font-normal text-[var(--text-muted)]">/mês</span>
              </span>

              <span className="text-xs leading-relaxed text-[var(--text-muted)]">
                {PLANS.custom.description}
              </span>

              <span className="mt-auto pt-2 text-xs font-medium text-[var(--text-secondary)]">
                Configure os módulos abaixo ↓
              </span>
            </button>
          </div>

          {pending && lost.length > 0 && (
            <div
              role="alert"
              className="space-y-3 rounded-2xl border border-rose-500/25 bg-rose-500/8 p-4"
            >
              <p className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <CircleAlert className="h-4 w-4 text-rose-500" aria-hidden="true" />
                Mudar para {describeSubscription(pending)}?
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Deixam de aparecer:{' '}
                <strong>{lost.map((f) => FEATURE_LABELS[f]).join(', ')}</strong>. Os dados
                continuam salvos e voltam ao reativar.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    updatePlanSubscription(pending);
                    setPending(null);
                  }}
                >
                  Confirmar troca
                </Button>
                <Button variant="outline" size="sm" onClick={() => setPending(null)}>
                  Cancelar
                </Button>
              </div>
            </div>
          )}

          {planSubscription.updatedAt && (
            <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
              Última troca:{' '}
              {formatDateTimeBR(planSubscription.updatedAt, accountProfile.timezone)}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Construtor de Plano Personalizado */}
      <Card>
        <CardHeader
          icon={<Sliders />}
          title="Construtor de Plano Personalizado"
          description="Ative módulos individualmente. Dependências obrigatórias são ajustadas automaticamente."
          actions={
            <Badge tone="cyan" className="font-mono">
              Total: {formatBRL(currentTotalPrice)}/mês
            </Badge>
          }
        />

        {dependencyNotice && (
          <div className="border-b border-[var(--border-subtle)] px-[var(--space-card)] py-3">
            <p
              role="status"
              className="flex items-center gap-2 rounded-xl bg-cyan-500/10 px-3.5 py-2 text-xs text-cyan-800 dark:text-cyan-200"
            >
              <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{dependencyNotice}</span>
            </p>
          </div>
        )}

        <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
          {customModules.map((feature) => {
            const enabled = activeCustomFeatures.includes(feature);
            const deps = FEATURE_DEPENDENCIES[feature] ?? [];
            return (
              <div
                key={feature}
                className="flex items-center justify-between gap-4 px-[var(--space-card)] py-4 transition-colors hover:bg-[var(--bg-elevated)]/50"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    {FEATURE_LABELS[feature]}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    {deps.length > 0
                      ? `Requer: ${deps.map((d) => FEATURE_LABELS[d]).join(', ')}`
                      : 'Módulo independente — pode ser ativado sozinho.'}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-4">
                  <span className="font-mono text-xs font-medium text-[var(--text-secondary)] tabular-nums">
                    + {formatBRL(FEATURE_PRICES_BRL[feature])}/mês
                  </span>
                  <Switch
                    checked={enabled}
                    onCheckedChange={(checked) => handleToggleCustomModule(feature, checked)}
                    label={`Ativar módulo ${FEATURE_LABELS[feature]}`}
                  />
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Comparação clara das diferenças entre planos */}
      <Card>
        <CardHeader
          title="Comparação entre planos"
          description="Veja rapidamente o que cada plano libera e qual está ativo na sua conta."
        />
        <CardContent className="p-0">
          <Table className="min-w-[580px]">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Recurso / Módulo</TableHead>
                {PLAN_ORDER.map((id) => {
                  const isCurrent = planSubscription.planTier === id;
                  return (
                    <TableHead
                      key={id}
                      className={cn(
                        'text-center',
                        isCurrent && 'bg-[var(--bg-elevated)]/80 font-semibold text-[var(--text-primary)]',
                      )}
                    >
                      <div className="flex flex-col items-center gap-1">
                        <span>{PLANS[id].shortName}</span>
                        {isCurrent && <Badge tone="emerald">Atual</Badge>}
                      </div>
                    </TableHead>
                  );
                })}
                <TableHead
                  className={cn(
                    'text-center',
                    planSubscription.planTier === 'custom' &&
                      'bg-[var(--bg-elevated)]/80 font-semibold text-[var(--text-primary)]',
                  )}
                >
                  <div className="flex flex-col items-center gap-1">
                    <span>Personalizado</span>
                    {planSubscription.planTier === 'custom' && <Badge tone="emerald">Atual</Badge>}
                  </div>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ALL_FEATURES.map((feature) => {
                const isAi = feature === 'aiAssistant';
                const customHas = isAi
                  ? planSubscription.addOns.aiCopilot
                  : activeCustomFeatures.includes(feature);
                return (
                  <TableRow key={feature}>
                    <TableCell className="font-medium text-[var(--text-primary)]">
                      <span>{FEATURE_LABELS[feature]}</span>
                      {isAi && (
                        <Badge tone="violet" className="ml-2">
                          Add-on
                        </Badge>
                      )}
                    </TableCell>
                    {PLAN_ORDER.map((id) => {
                      const ok = getEntitlements({
                        planTier: id,
                        addOns: { aiCopilot: true },
                        simulated: true,
                      }).can(feature);
                      const isCurrent = planSubscription.planTier === id;
                      return (
                        <TableCell
                          key={id}
                          className={cn(
                            'text-center',
                            isCurrent && 'bg-[var(--bg-elevated)]/50',
                          )}
                        >
                          {ok ? (
                            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                              <Check className="h-3.5 w-3.5" aria-label="Incluído" />
                            </span>
                          ) : (
                            <Minus
                              className="mx-auto h-4 w-4 text-[var(--text-muted)]/50"
                              aria-label="Não incluído"
                            />
                          )}
                        </TableCell>
                      );
                    })}
                    <TableCell
                      className={cn(
                        'text-center',
                        planSubscription.planTier === 'custom' && 'bg-[var(--bg-elevated)]/50',
                      )}
                    >
                      {customHas ? (
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                          <Check className="h-3.5 w-3.5" aria-label="Incluído" />
                        </span>
                      ) : (
                        <Minus
                          className="mx-auto h-4 w-4 text-[var(--text-muted)]/50"
                          aria-label="Não incluído"
                        />
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
