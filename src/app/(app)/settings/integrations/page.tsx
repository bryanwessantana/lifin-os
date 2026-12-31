'use client';

import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  Clock,
  Eye,
  FlaskConical,
  Loader2,
  type LucideIcon,
  PenLine,
  PlugZap,
  RefreshCw,
  ShieldCheck,
  ShieldPlus,
  Unplug,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { OAuthConnectDialog, ProviderMark } from '@/components/settings/OAuthConnectDialog';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import {
  IntegrationBrandLogo,
  type IntegrationBrandId,
} from '@/components/ui/BrandLogos';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Switch } from '@/components/ui/Switch';
import { useLifeOs } from '@/context/LifeOsContext';
import { formatDateTimeBR } from '@/lib/format';
import {
  CONNECTION_STATUS_LABELS,
  INTEGRATIONS,
  OAUTH_PROVIDERS,
  disconnect,
  getMissingScopes,
  hasScope,
  isConnectionExpired,
  isUsable,
  type IntegrationDef,
} from '@/lib/oauth';
import type { SafeIntegrationConnectionDto } from '@/lib/server/integrationsHelper';
import { useClientValue } from '@/lib/useClientValue';
import {
  DISCONNECTED_CONNECTION,
  type AuthProviderId,
  type ConnectionStatus,
  type DigestFrequency,
  type IntegrationId,
  type OAuthConnection,
  type OAuthProviderId,
  type ReminderChannel,
} from '@/types/settings';

function resolveProductivityBrand(
  integrationId: IntegrationId,
  authProvider: AuthProviderId | undefined,
  connectedProvider: OAuthProviderId | null,
): IntegrationBrandId {
  const effective = connectedProvider ?? (authProvider === 'microsoft' ? 'microsoft' : 'google');
  if (effective === 'microsoft') {
    if (integrationId === 'calendar') return 'outlook_calendar';
    if (integrationId === 'email') return 'outlook_mail';
    if (integrationId === 'reminders') return 'microsoft_todo';
    return 'microsoft';
  }
  if (integrationId === 'calendar') return 'google_calendar';
  if (integrationId === 'email') return 'gmail';
  if (integrationId === 'reminders') return 'google_tasks';
  return 'google';
}

const STATUS_STYLES: Record<ConnectionStatus, { tone: BadgeTone; icon: LucideIcon }> = {
  disconnected: { tone: 'neutral', icon: CircleDashed },
  awaiting_callback: { tone: 'violet', icon: Loader2 },
  partial: { tone: 'amber', icon: AlertTriangle },
  connected: { tone: 'emerald', icon: CheckCircle2 },
  error: { tone: 'rose', icon: XCircle },
};

const AI_MODELS = [
  'openrouter/auto',
  'meta-llama/llama-3.3-70b-instruct',
  'google/gemini-2.5-flash',
];

const CALLBACK_ERRORS: Record<string, string> = {
  access_denied: 'Autorização negada no provedor.',
  invalid_state: 'Validação de segurança (state) falhou. Tente conectar novamente.',
  missing_code: 'O provedor não retornou o código de autorização.',
  provider_not_configured: 'Credenciais OAuth do provedor não configuradas no servidor.',
  encryption_not_configured: 'Chave TOKEN_ENCRYPTION_KEY não configurada no servidor.',
  token_exchange_failed: 'Falha ao trocar o código por tokens no provedor.',
  unsupported_integration: 'Integração não suportada para este provedor.',
};

const fieldClass =
  'h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none disabled:opacity-50';

function getProviderDisplayCopy(
  def: IntegrationDef,
  authProvider: AuthProviderId | undefined,
  isCloudSession: boolean,
): { title: string; description: string; forcedProvider?: OAuthProviderId } {
  if (!isCloudSession) {
    return { title: def.title, description: def.description };
  }

  if (authProvider === 'google') {
    if (def.id === 'calendar') {
      return {
        title: 'Google Calendar',
        description: 'Sincronize blocos da grade semanal e vencimentos com sua Agenda Google.',
        forcedProvider: 'google',
      };
    }
    if (def.id === 'email') {
      return {
        title: 'Gmail',
        description: 'Envie resumos, alertas de contas e lembretes diretamente pelo Gmail.',
        forcedProvider: 'google',
      };
    }
    if (def.id === 'reminders') {
      return {
        title: 'Google Tasks',
        description: 'Sincronize tarefas semanais e check-ins diários com o Google Tasks.',
        forcedProvider: 'google',
      };
    }
  }

  if (authProvider === 'microsoft') {
    if (def.id === 'calendar') {
      return {
        title: 'Outlook Calendar',
        description: 'Sincronize blocos da grade semanal e vencimentos com o Calendário 365.',
        forcedProvider: 'microsoft',
      };
    }
    if (def.id === 'email') {
      return {
        title: 'Outlook Mail',
        description: 'Envie resumos, alertas de contas e lembretes pelo Outlook.',
        forcedProvider: 'microsoft',
      };
    }
    if (def.id === 'reminders') {
      return {
        title: 'Microsoft To Do',
        description: 'Sincronize tarefas semanais e lembretes com o Microsoft To Do.',
        forcedProvider: 'microsoft',
      };
    }
  }

  return { title: def.title, description: def.description };
}

function dtoToConnection(dto: SafeIntegrationConnectionDto): OAuthConnection {
  const providerId: OAuthProviderId | null =
    dto.providerId === 'google' ||
    dto.providerId === 'microsoft' ||
    dto.providerId === 'openrouter'
      ? dto.providerId
      : null;
  return {
    status: dto.status,
    providerId,
    requestedScopes: dto.requestedScopes,
    grantedScopes: dto.grantedScopes,
    accountEmail: dto.accountEmail ?? undefined,
    connectedAt: dto.connectedAt ?? undefined,
    expiresAt: dto.expiresAt ?? undefined,
    hasRefreshToken: Boolean(dto.hasRefreshToken),
    errorMessage: dto.lastError ?? undefined,
    simulated: false,
  };
}

function PrefRow({ label, hint, control }: { label: string; hint?: string; control: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <div className="min-w-0">
        <p className="text-xs font-medium text-[var(--text-primary)]">{label}</p>
        {hint && <p className="text-[11px] text-[var(--text-muted)]">{hint}</p>}
      </div>
      {control}
    </div>
  );
}

export default function ConfiguracoesIntegracoesPage() {
  const {
    isHydrated,
    isCloudSession,
    authSession,
    integrationsDraft,
    setIntegrationConnection,
    updateIntegrationPrefs,
    resetIntegrations,
    accountProfile,
  } = useLifeOs();

  const [dialogFor, setDialogFor] = useState<IntegrationId | null>(null);
  const [feedback, setFeedback] = useState<{ id: IntegrationId | 'global'; message: string; isError?: boolean } | null>(null);
  const [cloudConnections, setCloudConnections] = useState<
    Record<IntegrationId, OAuthConnection> | null
  >(null);
  const [busyId, setBusyId] = useState<IntegrationId | 'all' | 'reconnect-all' | null>(null);

  // Lê retorno de callback (?connected=... ou ?integration_error=...) somente no cliente
  const queryString = useClientValue<string>(() => window.location.search, '');
  const queryParams = new URLSearchParams(queryString);
  const callbackConnected = queryParams.get('connected');
  const callbackError = queryParams.get('integration_error');
  const callbackIntegration = queryParams.get('integration');

  const loadConnectionsFromServer = useCallback(async () => {
    const res = await fetch('/api/integrations', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as {
      connections?: SafeIntegrationConnectionDto[];
    };
    const mapped: Record<IntegrationId, OAuthConnection> = {
      calendar: { ...DISCONNECTED_CONNECTION, simulated: false },
      email: { ...DISCONNECTED_CONNECTION, simulated: false },
      reminders: { ...DISCONNECTED_CONNECTION, simulated: false },
      ai: { ...DISCONNECTED_CONNECTION, simulated: false },
    };
    for (const dto of payload.connections ?? []) {
      mapped[dto.integrationId] = dtoToConnection(dto);
    }
    return mapped;
  }, []);

  const fetchCloudConnections = useCallback(async () => {
    const mapped = await loadConnectionsFromServer();
    if (mapped) setCloudConnections(mapped);
  }, [loadConnectionsFromServer]);

  useEffect(() => {
    if (!isHydrated || !isCloudSession) return;
    let cancelled = false;
    void loadConnectionsFromServer().then((mapped) => {
      if (!cancelled && mapped) setCloudConnections(mapped);
    });
    return () => {
      cancelled = true;
    };
  }, [isCloudSession, isHydrated, loadConnectionsFromServer]);

  const loadingCloud = isHydrated && isCloudSession && cloudConnections === null;

  const connections =
    isCloudSession && cloudConnections ? cloudConnections : integrationsDraft.connections;

  const productivityDefs = INTEGRATIONS.filter((i) => i.id !== 'ai');
  const connectedCount = productivityDefs.filter(
    (d) => connections[d.id].status === 'connected' || connections[d.id].status === 'partial',
  ).length;

  const handleDisconnectOne = async (id: IntegrationId, displayTitle: string) => {
    if (!isCloudSession || id === 'ai') {
      setIntegrationConnection(id, disconnect());
      setFeedback({ id, message: `${displayTitle} desconectado e vínculo revogado.` });
      return;
    }

    setBusyId(id);
    try {
      const res = await fetch(`/api/integrations/disconnect/${id}`, {
        method: 'POST',
        credentials: 'same-origin',
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as { message?: string } | null;
        throw new Error(err?.message || 'Falha ao desconectar integração.');
      }
      await fetchCloudConnections();
      window.dispatchEvent(new Event('lifin:integrations-updated'));
      setFeedback({ id, message: `${displayTitle} desconectado e tokens revogados no servidor.` });
    } catch (err) {
      setFeedback({
        id,
        message: err instanceof Error ? err.message : 'Erro ao revogar integração.',
        isError: true,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDisconnectAll = async () => {
    if (!isCloudSession) {
      resetIntegrations();
      return;
    }
    setBusyId('all');
    try {
      const linkedIds = (Object.keys(connections) as IntegrationId[]).filter(
        (id) =>
          id !== 'ai' &&
          (connections[id].status === 'connected' || connections[id].status === 'partial'),
      );
      await Promise.all(
        linkedIds.map((id) =>
          fetch(`/api/integrations/disconnect/${id}`, {
            method: 'POST',
            credentials: 'same-origin',
          }),
        ),
      );
      await fetchCloudConnections();
      window.dispatchEvent(new Event('lifin:integrations-updated'));
      setFeedback({ id: 'global', message: 'Todas as integrações conectadas foram revogadas.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleReconnectAllGoogle = () => {
    if (!isCloudSession) {
      const nowIso = new Date().toISOString();
      const expIso = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      for (const def of productivityDefs) {
        const allScopes = def.scopes.map((s) => s.id);
        setIntegrationConnection(def.id, {
          status: 'connected',
          providerId: 'google',
          requestedScopes: allScopes,
          grantedScopes: allScopes,
          accountEmail: authSession.email || 'usuario@gmail.com',
          connectedAt: nowIso,
          expiresAt: expIso,
          hasRefreshToken: true,
          simulated: true,
        });
      }
      setFeedback({
        id: 'global',
        message: 'Google Calendar, Gmail e Google Tasks reconectados no modo local.',
      });
      return;
    }

    setBusyId('reconnect-all');
    const connectUrl = new URL('/api/integrations/connect/all', window.location.origin);
    connectUrl.searchParams.set('provider', 'google');
    window.location.assign(connectUrl.toString());
  };

  const renderPrefs = (id: IntegrationId) => {
    const c = connections[id];
    switch (id) {
      case 'calendar': {
        const canWrite = hasScope(c, 'calendar.write');
        return (
          <>
            <PrefRow
              label="Publicar blocos da grade semanal"
              hint={canWrite ? undefined : 'Requer permissão de escrita'}
              control={
                <Switch
                  checked={canWrite && integrationsDraft.calendar.syncScheduleBlocks}
                  disabled={!canWrite}
                  label="Publicar blocos"
                  onCheckedChange={(v) => updateIntegrationPrefs('calendar', { syncScheduleBlocks: v })}
                />
              }
            />
            <PrefRow
              label="Criar eventos de vencimento de contas"
              hint={canWrite ? undefined : 'Requer permissão de escrita'}
              control={
                <Switch
                  checked={canWrite && integrationsDraft.calendar.syncBillsDue}
                  disabled={!canWrite}
                  label="Eventos de vencimento"
                  onCheckedChange={(v) => updateIntegrationPrefs('calendar', { syncBillsDue: v })}
                />
              }
            />
          </>
        );
      }
      case 'email':
        return (
          <>
            <PrefRow
              label="Frequência do resumo"
              control={
                <select
                  aria-label="Frequência do resumo"
                  value={integrationsDraft.email.frequency}
                  onChange={(e) =>
                    updateIntegrationPrefs('email', {
                      frequency: e.target.value as DigestFrequency,
                    })
                  }
                  className={`${fieldClass} w-32`}
                >
                  <option value="DIARIO">Diário</option>
                  <option value="SEMANAL">Semanal</option>
                  <option value="MENSAL">Mensal</option>
                </select>
              }
            />
            <PrefRow
              label="Resumos"
              control={
                <Switch
                  checked={integrationsDraft.email.sendSummaries}
                  label="Resumos"
                  onCheckedChange={(v) => updateIntegrationPrefs('email', { sendSummaries: v })}
                />
              }
            />
            <PrefRow
              label="Alertas de contas e metas"
              control={
                <Switch
                  checked={integrationsDraft.email.sendAlerts}
                  label="Alertas"
                  onCheckedChange={(v) => updateIntegrationPrefs('email', { sendAlerts: v })}
                />
              }
            />
            <PrefRow
              label="Lembretes e recados"
              control={
                <Switch
                  checked={integrationsDraft.email.sendReminders}
                  label="Lembretes e recados"
                  onCheckedChange={(v) => updateIntegrationPrefs('email', { sendReminders: v })}
                />
              }
            />
          </>
        );
      case 'reminders':
        return (
          <>
            <PrefRow
              label="Canal preferido"
              control={
                <select
                  aria-label="Canal"
                  value={integrationsDraft.reminders.channel}
                  onChange={(e) =>
                    updateIntegrationPrefs('reminders', {
                      channel: e.target.value as ReminderChannel,
                    })
                  }
                  className={`${fieldClass} w-44`}
                >
                  <option value="Tarefas do provedor">Tarefas do provedor</option>
                  <option value="E-mail">E-mail</option>
                  <option value="Push / Navegador">Push / Navegador</option>
                </select>
              }
            />
            <PrefRow
              label="Resumo da manhã"
              control={
                <input
                  type="time"
                  aria-label="Resumo da manhã"
                  value={integrationsDraft.reminders.morningDigestTime}
                  onChange={(e) =>
                    updateIntegrationPrefs('reminders', { morningDigestTime: e.target.value })
                  }
                  className={`${fieldClass} w-28 tabular-nums`}
                />
              }
            />
            <PrefRow
              label="Check-in da noite"
              control={
                <input
                  type="time"
                  aria-label="Check-in da noite"
                  value={integrationsDraft.reminders.eveningCheckInTime}
                  onChange={(e) =>
                    updateIntegrationPrefs('reminders', { eveningCheckInTime: e.target.value })
                  }
                  className={`${fieldClass} w-28 tabular-nums`}
                />
              }
            />
            <PrefRow
              label="Incluir contas a vencer"
              control={
                <Switch
                  checked={integrationsDraft.reminders.includeBillsDue}
                  label="Contas a vencer"
                  onCheckedChange={(v) =>
                    updateIntegrationPrefs('reminders', { includeBillsDue: v })
                  }
                />
              }
            />
          </>
        );
      case 'ai':
        return (
          <PrefRow
            label="Modelo preferido"
            hint="Usado quando o modo BYOK / OAuth estiver ativo"
            control={
              <select
                aria-label="Modelo de IA"
                value={integrationsDraft.ai.model}
                onChange={(e) => updateIntegrationPrefs('ai', { model: e.target.value })}
                className={`${fieldClass} w-56 font-mono`}
              >
                {[...new Set([integrationsDraft.ai.model, ...AI_MODELS])].map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            }
          />
        );
    }
  };

  const renderProductivityCard = (def: IntegrationDef) => {
    const c = connections[def.id];
    const brandId = resolveProductivityBrand(def.id, authSession.provider, c.providerId);
    const status = STATUS_STYLES[c.status];
    const StatusIcon = status.icon;
    const usable = isUsable(c, def.id);
    const missing = getMissingScopes(c);
    const isLinked = c.status === 'connected' || c.status === 'partial';
    const hasAutoRenewal = Boolean(isLinked && c.hasRefreshToken);
    const expired = isHydrated && !hasAutoRenewal && isConnectionExpired(c);
    const copy = getProviderDisplayCopy(def, authSession.provider, isCloudSession);
    const isBusy = busyId === def.id || busyId === 'all' || busyId === 'reconnect-all';

    return (
      <Card key={def.id} className="flex flex-col">
        <CardHeader
          icon={<IntegrationBrandLogo brand={brandId} className="h-9 w-9 border-0 bg-transparent shadow-none" />}
          title={copy.title}
          description={copy.description}
          actions={
            expired ? (
              <Badge tone="amber">
                <AlertTriangle />
                Expirado
              </Badge>
            ) : (
              <Badge tone={status.tone}>
                <StatusIcon className={c.status === 'awaiting_callback' ? 'animate-spin' : undefined} />
                {CONNECTION_STATUS_LABELS[c.status]}
              </Badge>
            )
          }
        />
        <CardContent className="flex flex-1 flex-col gap-4">
          {isLinked && c.providerId && (
            <div className="space-y-2 rounded-xl bg-[var(--bg-elevated)] p-3">
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <ProviderMark id={c.providerId} size="md" />
                  <p className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--text-primary)]">
                    {c.accountEmail || OAUTH_PROVIDERS[c.providerId].name}
                  </p>
                </div>
                {c.simulated ? (
                  <Badge tone="violet" className="shrink-0">
                    <FlaskConical />
                    Simulado
                  </Badge>
                ) : (
                  <Badge tone="emerald" className="shrink-0">
                    <ShieldCheck />
                    Cifrado
                  </Badge>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--text-muted)] tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                  {c.connectedAt
                    ? `Conectado em ${formatDateTimeBR(c.connectedAt, accountProfile.timezone)}`
                    : 'Conectado'}
                </span>
                {hasAutoRenewal ? (
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                    · <RefreshCw className="h-3 w-3 shrink-0" aria-hidden="true" />
                    Renovação automática ativa
                  </span>
                ) : c.expiresAt ? (
                  <span
                    className={
                      expired ? 'font-medium text-amber-700 dark:text-amber-300' : undefined
                    }
                  >
                    · {expired ? 'Expirou em' : 'Expira em'}{' '}
                    {formatDateTimeBR(c.expiresAt, accountProfile.timezone)}
                  </span>
                ) : null}
              </div>
            </div>
          )}

          {expired && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/8 p-3 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p className="flex-1">
                O token de acesso expirou. Renove o consentimento ou revogue o vínculo.
              </p>
            </div>
          )}

          {isLinked && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
                Permissões
              </p>
              <div className="flex flex-wrap gap-1.5">
                {def.scopes
                  .filter((s) => c.requestedScopes.includes(s.id) || c.grantedScopes.includes(s.id))
                  .map((s) => {
                    const ok = c.grantedScopes.includes(s.id);
                    return (
                      <Badge
                        key={s.id}
                        tone={ok ? (s.access === 'write' ? 'amber' : 'cyan') : 'neutral'}
                        className={ok ? undefined : 'line-through opacity-70'}
                      >
                        {s.access === 'write' ? <PenLine /> : <Eye />}
                        {s.label}
                      </Badge>
                    );
                  })}
              </div>
            </div>
          )}

          {c.status === 'partial' && missing.length > 0 && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/8 p-3 text-xs text-[var(--text-secondary)]">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                aria-hidden="true"
              />
              <p className="flex-1">
                {usable
                  ? 'Funciona com recursos limitados.'
                  : 'Uma permissão obrigatória foi negada — a integração não funciona até ser concedida.'}{' '}
                Faltam {missing.length} {missing.length === 1 ? 'permissão' : 'permissões'}.
              </p>
            </div>
          )}

          {c.status === 'error' && c.errorMessage && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/8 p-3 text-xs text-rose-700 dark:text-rose-300">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>{c.errorMessage}</p>
            </div>
          )}

          {feedback?.id === def.id && (
            <p
              role={feedback.isError ? 'alert' : 'status'}
              className={
                feedback.isError
                  ? 'text-xs font-medium text-rose-600 dark:text-rose-400'
                  : 'text-xs font-medium text-cyan-700 dark:text-cyan-300'
              }
            >
              {feedback.message}
            </p>
          )}

          {usable && (
            <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] pt-1">
              {renderPrefs(def.id)}
            </div>
          )}

          {c.status === 'disconnected' && (
            <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
              {def.scopes.map((s) => (
                <li key={s.id} className="flex items-center gap-2">
                  {s.access === 'write' ? (
                    <PenLine className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                  ) : (
                    <Eye className="h-3.5 w-3.5 text-cyan-500" aria-hidden="true" />
                  )}
                  {s.label}
                  {s.required && (
                    <span className="text-[10px] text-[var(--text-muted)]">(obrigatória)</span>
                  )}
                </li>
              ))}
            </ul>
          )}

          <div className="mt-auto flex flex-col gap-2 pt-1 sm:flex-row sm:flex-wrap">
            {(c.status === 'disconnected' || c.status === 'error') && (
              <Button
                variant="primary"
                disabled={isBusy}
                className="w-full justify-center sm:w-auto"
                onClick={() => setDialogFor(def.id)}
                icon={
                  c.status === 'error' ? (
                    <RefreshCw className="h-4 w-4" />
                  ) : (
                    <PlugZap className="h-4 w-4" />
                  )
                }
              >
                {c.status === 'error' ? 'Tentar novamente' : `Conectar ${copy.title}`}
              </Button>
            )}
            {c.status === 'awaiting_callback' && (
              <>
                <Button
                  variant="primary"
                  disabled={isBusy}
                  className="w-full justify-center sm:w-auto"
                  onClick={() => setDialogFor(def.id)}
                  icon={<ShieldPlus className="h-4 w-4" />}
                >
                  Retomar autorização
                </Button>
                <Button
                  variant="outline"
                  disabled={isBusy}
                  className="w-full justify-center sm:w-auto"
                  onClick={() => setIntegrationConnection(def.id, disconnect())}
                >
                  Cancelar
                </Button>
              </>
            )}
            {isLinked && (
              <>
                <Button
                  variant={expired ? 'primary' : 'secondary'}
                  disabled={isBusy}
                  className="w-full justify-center sm:w-auto"
                  onClick={() => setDialogFor(def.id)}
                  icon={
                    expired ? (
                      <RefreshCw className="h-4 w-4" />
                    ) : (
                      <ShieldPlus className="h-4 w-4" />
                    )
                  }
                >
                  {expired
                    ? 'Renovar acesso'
                    : c.status === 'partial'
                      ? 'Conceder permissões'
                      : 'Gerenciar permissões'}
                </Button>
                <Button
                  variant="danger"
                  disabled={isBusy}
                  className="w-full justify-center sm:w-auto"
                  onClick={() => void handleDisconnectOne(def.id, copy.title)}
                  icon={
                    isBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Unplug className="h-4 w-4" />
                    )
                  }
                >
                  Revogar / Desconectar
                </Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>
    );
  };

  const activeDialogDef = dialogFor ? INTEGRATIONS.find((i) => i.id === dialogFor) : null;
  const activeDialogCopy = activeDialogDef
    ? getProviderDisplayCopy(activeDialogDef, authSession.provider, isCloudSession)
    : null;

  return (
    <section className="space-y-6 animate-fade-in">
      <Card>
        <CardHeader
          icon={<PlugZap />}
          title={
            <span className="flex flex-wrap items-center gap-2">
              Integrações
              {isCloudSession ? (
                <Badge tone="emerald">
                  <ShieldCheck />
                  OAuth 2.0 · AES-256-GCM
                </Badge>
              ) : (
                <Badge tone="violet">
                  <FlaskConical />
                  Simulação OAuth local
                </Badge>
              )}
              {loadingCloud && (
                <Badge tone="neutral">
                  <Loader2 className="animate-spin" />
                  Sincronizando…
                </Badge>
              )}
            </span>
          }
          description={
            isCloudSession
              ? 'Autorização incremental via OAuth 2.0 + PKCE. Tokens de acesso e renovação são cifrados com AES-256-GCM no PostgreSQL (Neon) e jamais são expostos ao navegador.'
              : 'Modo local/demo: simulação de consentimento OAuth no navegador sem armazenamento de tokens. Entre com Google ou Microsoft 365 para ativar conexões reais.'
          }
          actions={
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-center sm:w-auto"
              onClick={() => void handleDisconnectAll()}
              disabled={busyId !== null || connectedCount === 0}
              icon={<Unplug className="h-4 w-4" />}
            >
              Desconectar todas
            </Button>
          }
        />
      </Card>

      {callbackConnected && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {callbackConnected === 'all'
              ? 'Google Calendar, Gmail e Google Tasks reconectados em lote com renovação automática cifrada no servidor.'
              : 'Integração concluída com sucesso e tokens armazenados de forma criptografada no servidor.'}
          </span>
        </div>
      )}

      {callbackError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-300"
        >
          <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {callbackIntegration ? `[${callbackIntegration}] ` : ''}
            {CALLBACK_ERRORS[callbackError] ?? 'Não foi possível concluir a conexão OAuth.'}
          </span>
        </div>
      )}

      {feedback?.id === 'global' && (
        <p role="status" className="text-xs font-medium text-cyan-700 dark:text-cyan-300">
          {feedback.message}
        </p>
      )}

      {/* Seção 1: Integrações de Produtividade */}
      <div className="space-y-3">
        <div className="flex flex-col gap-2.5 px-1 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Produtividade ·{' '}
              {isCloudSession && authSession.provider === 'google'
                ? 'Google Workspace'
                : isCloudSession && authSession.provider === 'microsoft'
                  ? 'Microsoft 365'
                  : 'Calendário, E-mail e Tarefas'}
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              Escopos mínimos por padrão · revogação imediata
            </p>
          </div>
          {(!isCloudSession || authSession.provider !== 'microsoft') && (
            <Button
              variant="secondary"
              size="sm"
              className="w-full justify-center sm:w-auto"
              disabled={busyId !== null}
              onClick={handleReconnectAllGoogle}
              icon={
                busyId === 'reconnect-all' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                )
              }
            >
              Reconectar todas (Google)
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2 min-[1600px]:grid-cols-3">
          {productivityDefs.map(renderProductivityCard)}
        </div>
      </div>

      {/* Seção 2: Ecossistema & Automações */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Ecossistema &amp; Automações
          </h2>
          <span className="text-[11px] text-[var(--text-muted)]">
            Conectores planejados para fluxo pessoal e Business
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {(
            [
              {
                id: 'notion',
                brand: 'notion' as IntegrationBrandId,
                name: 'Notion',
                description:
                  'Sincronize metas, projetos, notas semanais e relatórios financeiros com suas bases no Notion.',
              },
              {
                id: 'slack',
                brand: 'slack' as IntegrationBrandId,
                name: 'Slack',
                description:
                  'Receba alertas de vencimentos, aprovações de reembolso e resumo semanal direto no canal da equipe.',
              },
              {
                id: 'sheets',
                brand: 'google_sheets' as IntegrationBrandId,
                name: 'Google Sheets / Excel',
                description:
                  'Exportação contínua e planilhas vivas sincronizadas para análises personalizadas e contabilidade.',
              },
              {
                id: 'zapier',
                brand: 'zapier' as IntegrationBrandId,
                name: 'Zapier / Webhooks',
                description:
                  'Dispare automações em 5.000+ apps sempre que um lançamento, meta ou convite for criado no LiFin OS.',
              },
            ] as const
          ).map((item) => (
            <Card key={item.id} className="min-w-0 p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <IntegrationBrandLogo brand={item.brand} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {item.name}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">Conector nativo</p>
                  </div>
                </div>
                <Badge tone="neutral" className="shrink-0 whitespace-nowrap">
                  Em breve
                </Badge>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                {item.description}
              </p>
            </Card>
          ))}
        </div>
      </div>

      <OAuthConnectDialog
        integrationId={dialogFor}
        forcedProvider={activeDialogCopy?.forcedProvider}
        displayTitle={activeDialogCopy?.title}
        liveConnection={isCloudSession && dialogFor ? connections[dialogFor] : undefined}
        onClose={() => setDialogFor(null)}
        onResult={(id, message) => setFeedback({ id, message })}
      />
    </section>
  );
}
