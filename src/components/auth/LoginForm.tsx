'use client';

import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  EyeOff,
  FlaskConical,
  Fingerprint,
  Loader2,
  Lock,
  LogOut,
  type LucideIcon,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ProviderIcon } from '@/components/auth/ProviderIcon';
import { BrandMark } from '@/components/BrandMark';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useLifeOs } from '@/context/LifeOsContext';
import {
  AUTH_PROVIDERS,
  AUTH_PROVIDER_ORDER,
  buildSignInUrl,
  describeSession,
  getAuthCallbackPath,
  type AuthService,
} from '@/lib/authProviders';
import { cn } from '@/lib/cn';
import { formatDateTimeBR } from '@/lib/format';
import { createPkceChallenge, generateRandomToken } from '@/lib/oauth';
import { useClientValue } from '@/lib/useClientValue';
import type { AuthProviderId } from '@/types/settings';

const SERVICE_ICONS: Record<AuthService, LucideIcon> = {
  identity: Fingerprint,
  email: Mail,
  calendar: CalendarDays,
};

const PROVIDER_SUMMARIES: Record<AuthProviderId, string> = {
  google: 'Identidade, E-mail (Gmail) e Google Agenda',
  microsoft: 'Identidade, E-mail (Outlook) e Calendário 365',
  apple: 'Identidade e privacidade de e-mail (Ocultar meu e-mail)',
};

function ProviderMark({ id, size = 'md' }: { id: AuthProviderId; size?: 'sm' | 'md' }) {
  return <ProviderIcon provider={id} size={size === 'sm' ? 'sm' : 'md'} />;
}

const CLIENT_IDS: Record<AuthProviderId, string | undefined> = {
  google: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
  microsoft: process.env.NEXT_PUBLIC_MICROSOFT_CLIENT_ID,
  apple: process.env.NEXT_PUBLIC_APPLE_SERVICES_ID,
};

const URL_ERRORS: Record<string, string> = {
  access_denied: 'O acesso foi negado no provedor.',
  server_exchange_not_configured:
    'O provedor respondeu, mas a troca de token no servidor ainda não está configurada. Use a simulação local ou o modo demo.',
};

export function LoginForm() {
  const router = useRouter();
  const {
    isHydrated,
    authSession,
    beginOAuthSignIn,
    completeOAuthSignIn,
    cancelOAuthSignIn,
    loginAsDemo,
    logout,
    accountProfile,
  } = useLifeOs();

  // Erro devolvido pelo callback do servidor (?oauth_error=...). Lido só no cliente.
  const urlError = useClientValue<string | null>(
    () => new URLSearchParams(window.location.search).get('oauth_error'),
    null,
  );

  const [expanded, setExpanded] = useState<AuthProviderId | null>('google');
  const [optional, setOptional] = useState<Record<AuthProviderId, string[]>>({
    google: ['email.send', 'calendar'],
    microsoft: ['email.send', 'calendar'],
    apple: [],
  });
  const [error, setError] = useState<string | null>(null);
  const [authUrl, setAuthUrl] = useState('');
  const [startingProvider, setStartingProvider] = useState<AuthProviderId | null>(null);

  // Consentimento simulado
  const pending = isHydrated ? authSession.pending : undefined;
  const [accountEmail, setAccountEmail] = useState('');
  const [name, setName] = useState('');
  const [granted, setGranted] = useState<string[] | null>(null);
  const [hideAppleEmail, setHideAppleEmail] = useState(false);

  const start = async (provider: AuthProviderId) => {
    setError(null);
    setStartingProvider(provider);
    try {
      const state = generateRandomToken(16);
      const def = AUTH_PROVIDERS[provider];
      const codeChallenge = def.pkce ? await createPkceChallenge(generateRandomToken(32)) : undefined;
      setAuthUrl(
        buildSignInUrl(provider, optional[provider], {
          clientId: CLIENT_IDS[provider] ?? 'CONFIGURE_CLIENT_ID',
          redirectUri: `${window.location.origin}${getAuthCallbackPath(provider)}`,
          state,
          codeChallenge,
          nonce: provider === 'apple' ? generateRandomToken(16) : undefined,
        }),
      );
      beginOAuthSignIn(provider, optional[provider], state);
      setGranted(null);
      setAccountEmail('');
      setHideAppleEmail(false);
    } finally {
      setStartingProvider(null);
    }
  };

  const finish = (deny: boolean) => {
    if (!pending) return;
    const email =
      pending.provider === 'apple' && hideAppleEmail
        ? `${generateRandomToken(6).toLowerCase().replace(/[^a-z0-9]/g, 'x')}@privaterelay.appleid.com`
        : accountEmail;
    const result = completeOAuthSignIn({
      state: pending.state,
      email,
      name,
      grantedScopeIds: deny ? [] : (granted ?? pending.requestedScopes),
      error: deny ? 'access_denied' : undefined,
    });
    if (result.ok) {
      router.push('/');
    } else {
      setError(result.error ?? 'Falha no login.');
    }
  };

  const enterDemo = () => {
    loginAsDemo();
    router.push('/');
  };

  const shownError = error ?? (urlError ? (URL_ERRORS[urlError] ?? 'Falha no retorno do provedor.') : null);
  const grantedNow = granted ?? pending?.requestedScopes ?? [];

  return (
    <main className="w-full max-w-md animate-fade-in sm:max-w-lg">
      <div className="space-y-6 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 p-5 shadow-2xl backdrop-blur sm:p-8">
        {/* Cabeçalho */}
        <div className="space-y-2 text-center">
          <BrandMark size="xl" className="mx-auto justify-center" />
          <h1 className="pt-1 text-xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-2xl">
            Entrar no LiFin OS
          </h1>
          <p className="mx-auto max-w-sm text-sm text-[var(--text-secondary)]">
            Sem senha própria: entre com uma conta de provedor e escolha o que ela pode integrar.
          </p>
        </div>

        {/* Sessão ativa (só após ler o navegador, para não divergir do HTML do servidor) */}
        {isHydrated && authSession.isAuthenticated && !pending && (
          <div className="flex flex-col gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/8 p-3.5 sm:flex-row sm:items-center">
            {authSession.provider ? (
              <ProviderMark id={authSession.provider} size="sm" />
            ) : (
              <ProviderIcon provider="demo" size="sm" />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                {accountProfile.displayName} · sessão ativa
              </p>
              <p className="truncate text-xs text-[var(--text-secondary)]">
                {describeSession(authSession)}
                {authSession.lastLoginAt && ` · ${formatDateTimeBR(authSession.lastLoginAt, accountProfile.timezone)}`}
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="primary" size="sm" onClick={() => router.push('/')}>
                Ir para o painel
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label="Sair" title="Sair" onClick={logout} icon={<LogOut className="h-4 w-4" />} />
            </div>
          </div>
        )}

        {shownError && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/8 p-3 text-xs text-rose-700 dark:text-rose-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>{shownError}</p>
          </div>
        )}

        {pending ? (
          /* ------------------------- Consentimento simulado ------------------------ */
          <section aria-labelledby="consent-title" className="space-y-4">
            <div className="flex items-center gap-3">
              <ProviderMark id={pending.provider} />
              <div className="space-y-1">
                <h2 id="consent-title" className="text-sm font-semibold text-[var(--text-primary)]">
                  {AUTH_PROVIDERS[pending.provider].name} · autorizar acesso
                </h2>
                <Badge tone="violet">
                  <FlaskConical />
                  Simulação OAuth local
                </Badge>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Esta etapa representa a tela do provedor. Com o servidor configurado, você seria redirecionado e voltaria por{' '}
              <code className="font-mono text-[11px]">{getAuthCallbackPath(pending.provider)}</code>.
            </p>

            <div className="grid gap-3">
              <div>
                <label htmlFor="login-email" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Conta {AUTH_PROVIDERS[pending.provider].name}
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={pending.provider === 'apple' && hideAppleEmail ? '' : accountEmail}
                  disabled={pending.provider === 'apple' && hideAppleEmail}
                  onChange={(e) => {
                    setAccountEmail(e.target.value);
                    setError(null);
                  }}
                  placeholder={
                    pending.provider === 'apple' && hideAppleEmail
                      ? 'Endereço de retransmissão será gerado'
                      : AUTH_PROVIDERS[pending.provider].accountPlaceholder
                  }
                  className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none disabled:opacity-60"
                />
              </div>
              <div>
                <label htmlFor="login-name" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Nome (vem do perfil do provedor)
                </label>
                <input
                  id="login-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Seu nome"
                  className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
                />
              </div>
              {pending.provider === 'apple' && (
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <input type="checkbox" checked={hideAppleEmail} onChange={(e) => setHideAppleEmail(e.target.checked)} className="h-4 w-4 accent-cyan-600" />
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  Ocultar meu e-mail (a Apple gera um endereço de retransmissão)
                </label>
              )}
            </div>

            <fieldset className="space-y-2">
              <legend className="mb-1 text-xs font-semibold text-[var(--text-secondary)]">Permissões solicitadas</legend>
              {AUTH_PROVIDERS[pending.provider].scopes
                .filter((s) => pending.requestedScopes.includes(s.id))
                .map((scope) => {
                  const Icon = SERVICE_ICONS[scope.service];
                  const checked = grantedNow.includes(scope.id);
                  return (
                    <label key={scope.id} className={cn('flex cursor-pointer items-start gap-3 rounded-xl border p-3', checked ? 'border-cyan-500/40 bg-cyan-500/5' : 'border-[var(--border-subtle)]')}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setGranted(e.target.checked ? [...grantedNow, scope.id] : grantedNow.filter((s) => s !== scope.id))
                        }
                        className="mt-0.5 h-4 w-4 accent-cyan-600"
                      />
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-[var(--text-primary)]">
                          {scope.label}
                          {scope.required && <span className="ml-1.5 text-[10px] font-normal text-[var(--text-muted)]">(obrigatória)</span>}
                        </span>
                        <span className="block text-xs text-[var(--text-secondary)]">{scope.description}</span>
                      </span>
                    </label>
                  );
                })}
            </fieldset>

            {authUrl && (
              <details className="rounded-xl border border-[var(--border-subtle)] text-xs">
                <summary className="cursor-pointer px-3 py-2 font-medium text-[var(--text-secondary)]">Detalhes técnicos (URL de autorização)</summary>
                <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all border-t border-[var(--border-subtle)] px-3 py-2 font-mono text-[10px] leading-relaxed text-[var(--text-muted)]">
                  {authUrl.replace(/&/g, '\n&')}
                </pre>
              </details>
            )}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
              <Button variant="ghost" onClick={cancelOAuthSignIn}>
                Voltar
              </Button>
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button variant="danger" onClick={() => finish(true)}>
                  Negar
                </Button>
                <Button variant="primary" onClick={() => finish(false)} icon={<ShieldCheck className="h-4 w-4" />}>
                  Permitir e entrar
                </Button>
              </div>
            </div>
          </section>
        ) : (
          /* --------------------------- Escolha do provedor -------------------------- */
          <section aria-label="Provedores de login" className="space-y-3">
            {AUTH_PROVIDER_ORDER.map((id) => {
              const def = AUTH_PROVIDERS[id];
              const open = expanded === id;
              const isStarting = startingProvider === id;
              return (
                <div
                  key={id}
                  className={cn(
                    'overflow-hidden rounded-2xl border transition-colors',
                    open
                      ? 'border-cyan-500/50 bg-[var(--bg-elevated)]/70 shadow-xs'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setExpanded(open ? null : id)}
                    aria-expanded={open}
                    aria-controls={`provider-${id}`}
                    className="flex w-full items-center gap-3.5 p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring)] sm:p-4"
                  >
                    <ProviderMark id={id} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                        Continuar com {def.name}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-[var(--text-secondary)]">
                        {PROVIDER_SUMMARIES[id]}
                      </span>
                    </span>
                    <ChevronDown
                      className={cn(
                        'h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-200',
                        open && 'rotate-180 text-cyan-600 dark:text-cyan-400',
                      )}
                      aria-hidden="true"
                    />
                  </button>

                  {open && (
                    <div id={`provider-${id}`} className="space-y-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-3.5 sm:p-4">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Permissões para {def.name}
                      </p>
                      <ul className="space-y-2.5">
                        {def.scopes.map((scope) => {
                          const Icon = SERVICE_ICONS[scope.service];
                          const on = scope.required || optional[id].includes(scope.id);
                          return (
                            <li key={scope.id}>
                              <label className={cn('flex items-start gap-3 rounded-lg p-1.5 transition-colors', scope.required ? 'cursor-default' : 'cursor-pointer hover:bg-[var(--bg-surface)]/70')}>
                                <input
                                  type="checkbox"
                                  checked={on}
                                  disabled={scope.required}
                                  onChange={(e) =>
                                    setOptional((prev) => ({
                                      ...prev,
                                      [id]: e.target.checked ? [...prev[id], scope.id] : prev[id].filter((s) => s !== scope.id),
                                    }))
                                  }
                                  className="mt-0.5 h-4 w-4 accent-cyan-600"
                                />
                                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                                <span className="min-w-0">
                                  <span className="flex items-center gap-1.5 text-sm font-medium text-[var(--text-primary)]">
                                    {scope.label}
                                    {scope.required && <Lock className="h-3 w-3 text-[var(--text-muted)]" aria-label="Obrigatória" />}
                                  </span>
                                  <span className="block text-xs text-[var(--text-secondary)]">{scope.description}</span>
                                </span>
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                      <Button
                        variant="primary"
                        size="md"
                        className="w-full"
                        disabled={isStarting}
                        onClick={() => void start(id)}
                      >
                        {isStarting ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            Preparando conexão...
                          </>
                        ) : (
                          <>
                            Continuar com {def.name}
                            <ArrowRight className="h-4 w-4" aria-hidden="true" />
                          </>
                        )}
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        )}

        {!pending && (
          <>
            <div className="flex items-center gap-3" aria-hidden="true">
              <div className="h-px flex-1 bg-[var(--border-subtle)]" />
              <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">ou</span>
              <div className="h-px flex-1 bg-[var(--border-subtle)]" />
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={enterDemo}
                className="flex w-full items-center justify-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-cyan-500/40 hover:bg-[var(--bg-subtle)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <ProviderIcon provider="demo" size="sm" />
                <span>Continuar em modo local / demo</span>
              </button>
              <p className="text-center text-xs text-[var(--text-muted)]">
                Sem conta externa: seus dados ficam salvos apenas neste navegador.
              </p>
            </div>
          </>
        )}

        <ul className="space-y-1.5 border-t border-[var(--border-subtle)] pt-4 text-[11px] leading-relaxed text-[var(--text-muted)]">
          <li className="flex gap-2">
            <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" aria-hidden="true" />
            Nenhuma senha é criada ou armazenada por este app.
          </li>
          <li className="flex gap-2">
            <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" aria-hidden="true" />
            Por enquanto sessão e permissões ficam neste navegador; tokens serão trocados só no servidor.
          </li>
          <li className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Link href="/apresentacao" className="font-medium text-cyan-600 hover:underline dark:text-cyan-400">
              Conhecer o LiFin OS
            </Link>
            <Link href="/planos" className="font-medium text-cyan-600 hover:underline dark:text-cyan-400">
              Ver planos e preços →
            </Link>
          </li>
        </ul>
      </div>
    </main>
  );
}
