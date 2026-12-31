'use client';

import { AlertTriangle, Loader2, LogOut, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ProviderIcon } from '@/components/auth/ProviderIcon';
import { BrandMark } from '@/components/BrandMark';
import { Button } from '@/components/ui/Button';
import { useLifeOs } from '@/context/LifeOsContext';
import { AUTH_PROVIDERS, describeSession } from '@/lib/authProviders';
import { cn } from '@/lib/cn';
import {
  buildSettingsPlanCheckoutPath,
  parsePlanCheckoutIntentFromParams,
  parsePlanCheckoutIntentFromPath,
  toCheckoutPlanSlug,
} from '@/lib/planCheckoutIntent';
import { PLANS } from '@/lib/plans';
import { useClientValue } from '@/lib/useClientValue';
import type { AuthProviderId } from '@/types/settings';

const VISIBLE_PROVIDERS: AuthProviderId[] = ['google', 'microsoft'];

const URL_ERRORS: Record<string, string> = {
  access_denied: 'O acesso foi cancelado ou negado no provedor.',
  invalid_state: 'A validação de segurança expirou. Tente entrar novamente.',
  missing_code: 'O provedor não retornou o código de autorização.',
  unknown_provider: 'Provedor de autenticação não reconhecido.',
  token_exchange_failed: 'Não foi possível concluir a autenticação. Tente novamente.',
  server_exchange_not_configured:
    'Este provedor ainda não está configurado neste ambiente.',
};

function sanitizeNextPath(raw: string | null): string {
  if (!raw) return '/home';
  if (raw === '/' || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/login')) {
    return '/home';
  }
  return raw;
}

export function LoginForm() {
  const router = useRouter();
  const { isHydrated, authSession, logout, accountProfile } = useLifeOs();

  const searchString = useClientValue<string>(() => window.location.search, '');
  const searchParams = new URLSearchParams(searchString);
  const rawNext = sanitizeNextPath(searchParams.get('next'));
  const planIntent =
    parsePlanCheckoutIntentFromParams(searchParams) ??
    parsePlanCheckoutIntentFromPath(rawNext);
  const urlMeta = {
    error: searchParams.get('error') ?? searchParams.get('oauth_error'),
    provider: searchParams.get('provider'),
    next: planIntent ? buildSettingsPlanCheckoutPath(planIntent) : rawNext,
  };

  const [error, setError] = useState<string | null>(null);
  const [startingState, setStartingState] = useState<{
    provider: AuthProviderId;
    forSearch: string;
  } | null>(null);

  // Qualquer mudança na query string (ex.: retorno com `?error=...`) libera os botões imediatamente
  const startingProvider =
    startingState && startingState.forSearch === searchString ? startingState.provider : null;

  // Reseta o estado de carregamento ao voltar pelo bfcache do navegador (botão Voltar)
  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setStartingState(null);
      }
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => {
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, []);

  // Timeout de segurança (15s): libera os botões caso o redirect OAuth não ocorra
  useEffect(() => {
    if (!startingProvider) return;
    const timer = window.setTimeout(() => {
      setStartingState(null);
    }, 15_000);
    return () => window.clearTimeout(timer);
  }, [startingProvider]);

  const start = (provider: AuthProviderId) => {
    setError(null);
    setStartingState({ provider, forSearch: searchString });
    const startUrl = new URL(`/api/auth/start/${provider}`, window.location.origin);
    if (planIntent) {
      startUrl.searchParams.set('plan', toCheckoutPlanSlug(planIntent.planTier));
      startUrl.searchParams.set('billing', planIntent.billingCycle);
      if (planIntent.includeAiAddon) {
        startUrl.searchParams.set('ai', '1');
      }
      if (
        planIntent.planTier === 'custom' &&
        planIntent.customFeatures &&
        planIntent.customFeatures.length > 0
      ) {
        startUrl.searchParams.set('features', planIntent.customFeatures.join(','));
      }
    }
    if (urlMeta.next && urlMeta.next !== '/home') {
      startUrl.searchParams.set('next', urlMeta.next);
    }
    window.location.assign(startUrl.toString());
  };

  const urlProviderName =
    urlMeta.provider && urlMeta.provider in AUTH_PROVIDERS
      ? AUTH_PROVIDERS[urlMeta.provider as AuthProviderId].name
      : null;
  const shownError =
    error ??
    (urlMeta.error
      ? `${urlProviderName ? `${urlProviderName}: ` : ''}${URL_ERRORS[urlMeta.error] ?? 'Não foi possível concluir o acesso.'}`
      : null);

  return (
    <main className="w-full max-w-[400px] animate-fade-in">
      <div className="space-y-6 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 p-6 shadow-[var(--shadow-elevated)] backdrop-blur sm:p-8">
        {/* Cabeçalho compacto */}
        <div className="space-y-2 text-center">
          <BrandMark size="lg" className="mx-auto justify-center" />
          <h1 className="pt-1 text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Entrar no LiFin OS
          </h1>
          <p className="text-xs text-[var(--text-muted)] sm:text-sm">
            Finanças, metas e rotina sincronizados na sua conta.
          </p>
        </div>

        {/* Resumo do plano escolhido antes do login */}
        {planIntent && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-cyan-500/25 bg-cyan-500/8 px-3.5 py-2.5 text-xs text-cyan-800 dark:text-cyan-200">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
            <p className="leading-relaxed">
              Plano selecionado:{' '}
              <strong className="font-semibold text-[var(--text-primary)]">
                {PLANS[planIntent.planTier].name}
                {planIntent.includeAiAddon ? ' + IA' : ''}
              </strong>{' '}
              ({planIntent.billingCycle === 'annual' ? 'Anual -20%' : 'Mensal'}) ·{' '}
              <span className="font-medium">14 dias grátis</span> após entrar.
            </p>
          </div>
        )}

        {/* Sessão ativa */}
        {isHydrated && authSession.isAuthenticated && (
          <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/8 p-3">
            <ProviderIcon provider={authSession.provider ?? 'demo'} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                {accountProfile.displayName}
              </p>
              <p className="truncate text-[11px] text-[var(--text-muted)]">
                {describeSession(authSession)}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <Button
                variant="primary"
                size="xs"
                onClick={() => router.push(planIntent ? urlMeta.next : '/home')}
              >
                {planIntent ? 'Continuar' : 'Abrir'}
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Sair"
                title="Sair"
                onClick={logout}
                icon={<LogOut className="h-3.5 w-3.5" />}
              />
            </div>
          </div>
        )}

        {shownError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/8 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p className="leading-relaxed">{shownError}</p>
          </div>
        )}

        {/* Botões de login 1-clique (Google e Microsoft 365) */}
        <section aria-label="Provedores de login" className="space-y-2.5">
          {VISIBLE_PROVIDERS.map((id) => {
            const def = AUTH_PROVIDERS[id];
            const isStarting = startingProvider === id;
            const isPrimary = id === 'google';

            return (
              <button
                key={id}
                type="button"
                disabled={startingProvider !== null}
                onClick={() => start(id)}
                className={cn(
                  'flex h-11 w-full cursor-pointer items-center justify-center gap-3 rounded-xl border px-4 text-sm font-medium transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
                  isPrimary
                    ? 'border-[#111827] bg-[#111827] text-white shadow-xs hover:bg-[#1f2937] dark:border-white/90 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]',
                  startingProvider !== null && !isStarting && 'opacity-55',
                )}
              >
                {isStarting ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                ) : (
                  <ProviderIcon provider={id} size="xs" />
                )}
                <span className="truncate">
                  {isStarting ? `Conectando com ${def.name}…` : `Continuar com ${def.name}`}
                </span>
              </button>
            );
          })}

          <p className="pt-1 text-center text-[11px] leading-relaxed text-[var(--text-muted)]">
            Ao continuar, você concorda com os{' '}
            <Link
              href="/termos"
              className="font-medium text-[var(--text-secondary)] underline decoration-[var(--border-strong)] underline-offset-2 transition-colors hover:text-[var(--text-primary)]"
            >
              Termos de uso
            </Link>{' '}
            e a{' '}
            <Link
              href="/privacidade"
              className="font-medium text-[var(--text-secondary)] underline decoration-[var(--border-strong)] underline-offset-2 transition-colors hover:text-[var(--text-primary)]"
            >
              Política de privacidade
            </Link>
            .
          </p>
        </section>

        {/* Rodapé discreto */}
        <footer className="space-y-3 border-t border-[var(--border-subtle)] pt-4 text-center">
          <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
            Acesso sem senha · Solicitamos apenas nome e e-mail. Integrações opcionais podem ser
            conectadas depois nas configurações.
          </p>
          <div className="flex items-center justify-center gap-4 text-xs font-medium">
            <Link
              href="/"
              className="text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              Conhecer o LiFin OS
            </Link>
            <span className="text-[var(--border-strong)]" aria-hidden="true">
              ·
            </span>
            <Link
              href="/planos"
              className="text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              Planos
            </Link>
          </div>
        </footer>
      </div>
    </main>
  );
}
