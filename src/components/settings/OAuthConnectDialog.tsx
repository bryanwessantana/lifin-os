'use client';

import {
  ArrowRight,
  ChevronDown,
  Eye,
  FlaskConical,
  Lock,
  PenLine,
  ShieldCheck,
} from 'lucide-react';
import { useState } from 'react';
import { ProviderIcon } from '@/components/auth/ProviderIcon';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import {
  OAUTH_PROVIDERS,
  buildAuthorizationUrl,
  completeAuthorization,
  createPkceChallenge,
  generateRandomToken,
  getIntegrationDef,
  getRequiredScopeIds,
  startAuthorization,
  type IntegrationScopeDef,
} from '@/lib/oauth';
import type { IntegrationId, OAuthConnection, OAuthProviderId } from '@/types/settings';

export function ProviderMark({ id, size = 'sm' }: { id: OAuthProviderId; size?: 'sm' | 'md' }) {
  return <ProviderIcon provider={id} size={size === 'sm' ? 'xs' : 'md'} />;
}

const CLIENT_IDS: Record<OAuthProviderId, string | undefined> = {
  google: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
  microsoft: process.env.NEXT_PUBLIC_MICROSOFT_CLIENT_ID,
  openrouter: undefined,
};

function ScopeRow({
  scope,
  checked,
  onChange,
}: {
  scope: IntegrationScopeDef;
  checked: boolean;
  onChange?: (checked: boolean) => void;
}) {
  const locked = !onChange;
  return (
    <label
      className={cn(
        'flex items-start gap-3 rounded-xl border p-3 transition-colors',
        checked ? 'border-cyan-500/40 bg-cyan-500/5' : 'border-[var(--border-subtle)]',
        locked ? 'cursor-default' : 'cursor-pointer hover:bg-[var(--bg-elevated)]',
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={locked}
        onChange={(e) => onChange?.(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 rounded accent-cyan-600"
      />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm font-medium text-[var(--text-primary)]">{scope.label}</span>
          <Badge tone={scope.access === 'write' ? 'amber' : 'cyan'}>
            {scope.access === 'write' ? <PenLine /> : <Eye />}
            {scope.access === 'write' ? 'Escrita' : 'Leitura'}
          </Badge>
          {scope.required && (
            <Badge tone="neutral">
              <Lock />
              Obrigatória
            </Badge>
          )}
        </span>
        <span className="mt-0.5 block text-xs text-[var(--text-secondary)]">{scope.description}</span>
      </span>
    </label>
  );
}

interface OAuthConnectDialogProps {
  integrationId: IntegrationId | null;
  /** Quando definido (ex.: conta Google ou Microsoft no Neon), restringe o diálogo ao provedor da conta. */
  forcedProvider?: OAuthProviderId;
  /** Título contextual da integração (ex.: Google Calendar, Gmail, Outlook Mail). */
  displayTitle?: string;
  /** Conexão real vinda de `GET /api/integrations` quando `isCloudSession === true`. */
  liveConnection?: OAuthConnection;
  onClose: () => void;
  onResult: (integrationId: IntegrationId, message: string) => void;
}

/**
 * Passo 1: escolha do provedor e das permissões (escopos).
 * Passo 2: tela de consentimento do provedor — simulada localmente até o
 * backend com callback real (troca de `code` por token no servidor) entrar no ar.
 */
export function OAuthConnectDialog({ integrationId, ...props }: OAuthConnectDialogProps) {
  // Remontado por integração: retoma o consentimento se havia autorização pendente
  return integrationId ? <OAuthConnectDialogContent key={integrationId} integrationId={integrationId} {...props} /> : null;
}

function OAuthConnectDialogContent({
  integrationId,
  forcedProvider,
  displayTitle,
  liveConnection,
  onClose,
  onResult,
}: Omit<OAuthConnectDialogProps, 'integrationId'> & { integrationId: IntegrationId }) {
  const { integrationsDraft, setIntegrationConnection, authSession, isCloudSession } = useLifeOs();
  const connection = liveConnection ?? integrationsDraft.connections[integrationId];
  const def = getIntegrationDef(integrationId);
  const titleLabel = displayTitle ?? def.title;
  const availableProviders =
    forcedProvider && def.providers.includes(forcedProvider) ? [forcedProvider] : def.providers;
  const isRealCloudOAuth = isCloudSession && integrationId !== 'ai';
  // Princípio do menor privilégio: em novas conexões, seleciona apenas os escopos obrigatórios.
  const initialScopes =
    connection.requestedScopes.length > 0
      ? connection.requestedScopes
      : getRequiredScopeIds(integrationId);

  const [providerId, setProviderId] = useState<OAuthProviderId>(() =>
    connection.providerId && availableProviders.includes(connection.providerId)
      ? connection.providerId
      : availableProviders[0],
  );
  const [selected, setSelected] = useState<string[]>(initialScopes);
  const [step, setStep] = useState<'scopes' | 'consent'>(
    !isRealCloudOAuth && connection.status === 'awaiting_callback' ? 'consent' : 'scopes',
  );
  const [granted, setGranted] = useState<string[]>(initialScopes);
  const [accountEmail, setAccountEmail] = useState(
    connection.accountEmail ?? (authSession.mode === 'oauth' ? authSession.email : ''),
  );
  const [authUrl, setAuthUrl] = useState('');
  const [showTech, setShowTech] = useState(false);

  const provider = OAUTH_PROVIDERS[providerId];
  const toggle = (list: string[], id: string, on: boolean) => (on ? [...new Set([...list, id])] : list.filter((s) => s !== id));

  const begin = async () => {
    if (isRealCloudOAuth) {
      const connectUrl = new URL(
        `/api/integrations/connect/${integrationId}`,
        window.location.origin,
      );
      connectUrl.searchParams.set('provider', providerId);
      if (selected.length > 0) {
        connectUrl.searchParams.set('scopes', selected.join(','));
      }
      window.location.assign(connectUrl.toString());
      return;
    }

    const state = generateRandomToken(16);
    const verifier = generateRandomToken(32);
    const challenge = await createPkceChallenge(verifier);
    const redirectUri = `${window.location.origin}/api/oauth/callback/${providerId}`;
    setAuthUrl(
      buildAuthorizationUrl(integrationId, providerId, selected, {
        clientId: CLIENT_IDS[providerId] ?? 'CONFIGURE_CLIENT_ID',
        redirectUri,
        state,
        codeChallenge: challenge,
      }),
    );
    const pending = startAuthorization(integrationId, providerId, selected, state, connection);
    setIntegrationConnection(integrationId, pending);
    setGranted(pending.requestedScopes);
    setStep('consent');
  };

  const finish = (deny: boolean) => {
    const result = completeAuthorization(connection, integrationId, {
      state: connection.pendingState ?? '',
      grantedScopeIds: deny ? [] : granted,
      accountEmail: accountEmail.trim() || undefined,
      error: deny ? 'access_denied' : undefined,
    });
    setIntegrationConnection(integrationId, result);
    onResult(
      integrationId,
      result.status === 'connected'
        ? `${def.title} conectado com ${provider.name}.`
        : result.status === 'partial'
          ? `${def.title} conectado com permissões pendentes.`
          : result.errorMessage ?? 'Falha na autorização.',
    );
    onClose();
  };

  const requestedDefs = def.scopes.filter((s) => connection.requestedScopes.includes(s.id));

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      icon={step === 'scopes' ? <ShieldCheck /> : <ProviderMark id={providerId} />}
      title={step === 'scopes' ? `Conectar ${titleLabel}` : `${provider.name} · Autorizar LiFin OS`}
      description={
        step === 'scopes'
          ? 'Escolha exatamente o que o app pode ler ou escrever (princípio do menor privilégio).'
          : 'Revise as permissões. Você pode desmarcar as opcionais.'
      }
      footer={
        step === 'scopes' ? (
          <>
            <Button variant="outline" onClick={onClose}>Cancelar</Button>
            <Button variant="primary" onClick={begin} icon={<ProviderMark id={providerId} />}>
              Continuar com {provider.name}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </>
        ) : (
          <>
            <Button variant="danger" onClick={() => finish(true)}>Negar acesso</Button>
            <Button variant="primary" onClick={() => finish(false)} disabled={granted.length === 0} icon={<ShieldCheck className="h-4 w-4" />}>
              Permitir
            </Button>
          </>
        )
      }
    >
      {step === 'scopes' ? (
        <div className="space-y-5">
          <fieldset>
            <legend className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">Provedor</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {availableProviders.map((id) => (
                <label
                  key={id}
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors',
                    providerId === id ? 'border-cyan-500/50 bg-cyan-500/8 ring-1 ring-cyan-500/30' : 'border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)]',
                  )}
                >
                  <input type="radio" name="oauth-provider" className="sr-only" checked={providerId === id} onChange={() => setProviderId(id)} />
                  <ProviderMark id={id} size="md" />
                  <span>
                    <span className="block text-sm font-semibold text-[var(--text-primary)]">{OAUTH_PROVIDERS[id].name}</span>
                    <span className="block text-[11px] text-[var(--text-muted)]">OAuth 2.0 + PKCE</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">Permissões solicitadas</legend>
            {def.scopes.map((scope) => (
              <ScopeRow
                key={scope.id}
                scope={scope}
                checked={scope.required || selected.includes(scope.id)}
                onChange={scope.required ? undefined : (on) => setSelected((l) => toggle(l, scope.id, on))}
              />
            ))}
          </fieldset>

          <div className="flex items-start gap-2.5 rounded-xl bg-[var(--bg-elevated)] p-3 text-xs text-[var(--text-secondary)]">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            <p>
              {isRealCloudOAuth ? (
                <>
                  Você será redirecionado para a tela oficial do <strong>{provider.name}</strong>. Os tokens de acesso e renovação são cifrados com{' '}
                  <code className="font-mono">AES-256-GCM</code> exclusivamente no servidor e nunca ficam no navegador.
                </>
              ) : (
                <>
                  Tokens de acesso ficarão só no servidor (troca do <code className="font-mono">code</code> via callback). No modo local o callback é
                  simulado no navegador e nenhum token é gerado ou salvo.
                </>
              )}
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-violet-500/30 bg-violet-500/8 p-3 text-xs text-[var(--text-secondary)]">
            <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-violet-600 dark:text-violet-400" aria-hidden="true" />
            <p>
              <strong className="text-[var(--text-primary)]">Simulação OAuth local.</strong> Esta tela representa o consentimento do {provider.name}.
              Com o backend ativo, você será redirecionado para o provedor e voltará pelo callback.
            </p>
          </div>

          {providerId !== 'openrouter' && (
            <div>
              <label htmlFor="oauth-account" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Conta {provider.name}
              </label>
              <input
                id="oauth-account"
                type="email"
                value={accountEmail}
                onChange={(e) => setAccountEmail(e.target.value)}
                placeholder={providerId === 'google' ? 'voce@gmail.com' : 'voce@outlook.com'}
                className="h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
              />
            </div>
          )}

          <div className="space-y-2">
            <p className="text-xs font-semibold text-[var(--text-secondary)]">O LiFin OS quer:</p>
            {requestedDefs.map((scope) => (
              <ScopeRow
                key={scope.id}
                scope={scope}
                checked={granted.includes(scope.id)}
                onChange={(on) => setGranted((l) => toggle(l, scope.id, on))}
              />
            ))}
          </div>

          {authUrl && (
            <div className="rounded-xl border border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setShowTech((v) => !v)}
                className="flex w-full items-center justify-between px-3 py-2 text-xs font-medium text-[var(--text-secondary)]"
                aria-expanded={showTech}
              >
                Detalhes técnicos (URL de autorização)
                <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', showTech && 'rotate-180')} />
              </button>
              {showTech && (
                <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all border-t border-[var(--border-subtle)] px-3 py-2 font-mono text-[10px] leading-relaxed text-[var(--text-muted)]">
                  {authUrl.replace(/&/g, '\n&')}
                </pre>
              )}
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}
