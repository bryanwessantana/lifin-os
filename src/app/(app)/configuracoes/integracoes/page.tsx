'use client';

import {
  AlertTriangle,
  BellRing,
  Bot,
  CalendarDays,
  CheckCircle2,
  CircleDashed,
  Clock,
  Eye,
  FlaskConical,
  Loader2,
  type LucideIcon,
  Mail,
  PenLine,
  PlugZap,
  RefreshCw,
  ShieldPlus,
  Unplug,
  XCircle,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { OAuthConnectDialog, ProviderMark } from '@/components/settings/OAuthConnectDialog';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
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
  isUsable,
  type IntegrationDef,
} from '@/lib/oauth';
import type {
  ConnectionStatus,
  DigestFrequency,
  IntegrationId,
  ReminderChannel,
} from '@/types/settings';

const INTEGRATION_ICONS: Record<IntegrationId, LucideIcon> = {
  calendar: CalendarDays,
  email: Mail,
  reminders: BellRing,
  ai: Bot,
};

const STATUS_STYLES: Record<ConnectionStatus, { tone: BadgeTone; icon: LucideIcon }> = {
  disconnected: { tone: 'neutral', icon: CircleDashed },
  awaiting_callback: { tone: 'violet', icon: Loader2 },
  partial: { tone: 'amber', icon: AlertTriangle },
  connected: { tone: 'emerald', icon: CheckCircle2 },
  error: { tone: 'rose', icon: XCircle },
};

const AI_MODELS = ['openrouter/auto', 'meta-llama/llama-3.3-70b-instruct', 'google/gemini-2.5-flash'];

const fieldClass =
  'h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none disabled:opacity-50';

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
  const { integrationsDraft, setIntegrationConnection, updateIntegrationPrefs, resetIntegrations, accountProfile } = useLifeOs();
  const [dialogFor, setDialogFor] = useState<IntegrationId | null>(null);
  const [feedback, setFeedback] = useState<{ id: IntegrationId; message: string } | null>(null);

  const connections = integrationsDraft.connections;
  const connectedCount = Object.values(connections).filter((c) => c.status === 'connected' || c.status === 'partial').length;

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
              control={<Switch checked={canWrite && integrationsDraft.calendar.syncScheduleBlocks} disabled={!canWrite} label="Publicar blocos" onCheckedChange={(v) => updateIntegrationPrefs('calendar', { syncScheduleBlocks: v })} />}
            />
            <PrefRow
              label="Criar eventos de vencimento de contas"
              hint={canWrite ? undefined : 'Requer permissão de escrita'}
              control={<Switch checked={canWrite && integrationsDraft.calendar.syncBillsDue} disabled={!canWrite} label="Eventos de vencimento" onCheckedChange={(v) => updateIntegrationPrefs('calendar', { syncBillsDue: v })} />}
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
                <select aria-label="Frequência do resumo" value={integrationsDraft.email.frequency} onChange={(e) => updateIntegrationPrefs('email', { frequency: e.target.value as DigestFrequency })} className={`${fieldClass} w-32`}>
                  <option value="DIARIO">Diário</option>
                  <option value="SEMANAL">Semanal</option>
                  <option value="MENSAL">Mensal</option>
                </select>
              }
            />
            <PrefRow label="Resumos" control={<Switch checked={integrationsDraft.email.sendSummaries} label="Resumos" onCheckedChange={(v) => updateIntegrationPrefs('email', { sendSummaries: v })} />} />
            <PrefRow label="Alertas de contas e metas" control={<Switch checked={integrationsDraft.email.sendAlerts} label="Alertas" onCheckedChange={(v) => updateIntegrationPrefs('email', { sendAlerts: v })} />} />
            <PrefRow label="Lembretes e recados" control={<Switch checked={integrationsDraft.email.sendReminders} label="Lembretes e recados" onCheckedChange={(v) => updateIntegrationPrefs('email', { sendReminders: v })} />} />
          </>
        );
      case 'reminders':
        return (
          <>
            <PrefRow
              label="Canal preferido"
              control={
                <select aria-label="Canal" value={integrationsDraft.reminders.channel} onChange={(e) => updateIntegrationPrefs('reminders', { channel: e.target.value as ReminderChannel })} className={`${fieldClass} w-44`}>
                  <option value="Tarefas do provedor">Tarefas do provedor</option>
                  <option value="E-mail">E-mail</option>
                  <option value="Push / Navegador">Push / Navegador</option>
                </select>
              }
            />
            <PrefRow label="Resumo da manhã" control={<input type="time" aria-label="Resumo da manhã" value={integrationsDraft.reminders.morningDigestTime} onChange={(e) => updateIntegrationPrefs('reminders', { morningDigestTime: e.target.value })} className={`${fieldClass} w-28 tabular-nums`} />} />
            <PrefRow label="Check-in da noite" control={<input type="time" aria-label="Check-in da noite" value={integrationsDraft.reminders.eveningCheckInTime} onChange={(e) => updateIntegrationPrefs('reminders', { eveningCheckInTime: e.target.value })} className={`${fieldClass} w-28 tabular-nums`} />} />
            <PrefRow label="Incluir contas a vencer" control={<Switch checked={integrationsDraft.reminders.includeBillsDue} label="Contas a vencer" onCheckedChange={(v) => updateIntegrationPrefs('reminders', { includeBillsDue: v })} />} />
          </>
        );
      case 'ai':
        return (
          <PrefRow
            label="Modelo"
            hint="Roteado pela sua conta conectada"
            control={
              <select aria-label="Modelo de IA" value={integrationsDraft.ai.model} onChange={(e) => updateIntegrationPrefs('ai', { model: e.target.value })} className={`${fieldClass} w-56 font-mono`}>
                {[...new Set([integrationsDraft.ai.model, ...AI_MODELS])].map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            }
          />
        );
    }
  };

  const renderCard = (def: IntegrationDef) => {
    const c = connections[def.id];
    const Icon = INTEGRATION_ICONS[def.id];
    const status = STATUS_STYLES[c.status];
    const StatusIcon = status.icon;
    const usable = isUsable(c, def.id);
    const missing = getMissingScopes(c);
    const isLinked = c.status === 'connected' || c.status === 'partial';

    return (
      <Card key={def.id} className="flex flex-col">
        <CardHeader
          icon={<Icon />}
          title={def.title}
          description={def.description}
          actions={
            <Badge tone={status.tone}>
              <StatusIcon className={c.status === 'awaiting_callback' ? 'animate-spin' : undefined} />
              {CONNECTION_STATUS_LABELS[c.status]}
            </Badge>
          }
        />
        <CardContent className="flex flex-1 flex-col gap-4">
          {isLinked && c.providerId && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl bg-[var(--bg-elevated)] p-3">
              <ProviderMark id={c.providerId} size="md" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[var(--text-primary)]">{c.accountEmail || OAUTH_PROVIDERS[c.providerId].name}</p>
                <p className="flex items-center gap-1 text-[11px] text-[var(--text-muted)] tabular-nums">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {c.connectedAt ? `Conectado em ${formatDateTimeBR(c.connectedAt, accountProfile.timezone)}` : 'Conectado'}
                </p>
              </div>
              {c.simulated && (
                <Badge tone="violet">
                  <FlaskConical />
                  Simulado
                </Badge>
              )}
            </div>
          )}

          {isLinked && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">Permissões</p>
              <div className="flex flex-wrap gap-1.5">
                {def.scopes
                  .filter((s) => c.requestedScopes.includes(s.id))
                  .map((s) => {
                    const ok = c.grantedScopes.includes(s.id);
                    return (
                      <Badge key={s.id} tone={ok ? (s.access === 'write' ? 'amber' : 'cyan') : 'neutral'} className={ok ? undefined : 'line-through opacity-70'}>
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
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <p className="flex-1">
                {usable ? 'Funciona com recursos limitados.' : 'Uma permissão obrigatória foi negada — a integração não funciona até ser concedida.'}{' '}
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
            <p role="status" className="text-xs font-medium text-cyan-700 dark:text-cyan-300">{feedback.message}</p>
          )}

          {usable && <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] pt-1">{renderPrefs(def.id)}</div>}

          {c.status === 'disconnected' && (
            <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
              {def.scopes.map((s) => (
                <li key={s.id} className="flex items-center gap-2">
                  {s.access === 'write' ? <PenLine className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5 text-cyan-500" aria-hidden="true" />}
                  {s.label}
                  {s.required && <span className="text-[10px] text-[var(--text-muted)]">(obrigatória)</span>}
                </li>
              ))}
            </ul>
          )}

          <div className="mt-auto flex flex-wrap gap-2 pt-1">
            {(c.status === 'disconnected' || c.status === 'error') && (
              <Button variant="primary" onClick={() => setDialogFor(def.id)} icon={c.status === 'error' ? <RefreshCw className="h-4 w-4" /> : <PlugZap className="h-4 w-4" />}>
                {c.status === 'error' ? 'Tentar novamente' : 'Conectar via OAuth'}
              </Button>
            )}
            {c.status === 'awaiting_callback' && (
              <>
                <Button variant="primary" onClick={() => setDialogFor(def.id)} icon={<ShieldPlus className="h-4 w-4" />}>
                  Retomar autorização
                </Button>
                <Button variant="outline" onClick={() => setIntegrationConnection(def.id, disconnect())}>
                  Cancelar
                </Button>
              </>
            )}
            {isLinked && (
              <>
                <Button variant="secondary" onClick={() => setDialogFor(def.id)} icon={<ShieldPlus className="h-4 w-4" />}>
                  {c.status === 'partial' ? 'Conceder permissões' : 'Gerenciar permissões'}
                </Button>
                <Button
                  variant="danger"
                  onClick={() => {
                    setIntegrationConnection(def.id, disconnect());
                    setFeedback({ id: def.id, message: `${def.title} desconectado.` });
                  }}
                  icon={<Unplug className="h-4 w-4" />}
                >
                  Desconectar
                </Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <section className="space-y-5 animate-fade-in">
      <Card>
        <CardHeader
          icon={<PlugZap />}
          title={
            <span className="flex flex-wrap items-center gap-2">
              Integrações
              <Badge tone="violet">
                <FlaskConical />
                Simulação OAuth local
              </Badge>
            </span>
          }
          description="Conecte via OAuth com permissões explícitas — sem colar chave de API. Até o backend de callback entrar no ar, a autorização é simulada no navegador e nenhum token é armazenado."
          actions={
            <Button variant="outline" size="sm" onClick={resetIntegrations} disabled={connectedCount === 0 && Object.values(connections).every((c) => c.status === 'disconnected')} icon={<Unplug className="h-4 w-4" />}>
              Desconectar todas
            </Button>
          }
        />
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 min-[1800px]:grid-cols-4">{INTEGRATIONS.map(renderCard)}</div>

      <OAuthConnectDialog
        integrationId={dialogFor}
        onClose={() => setDialogFor(null)}
        onResult={(id, message) => setFeedback({ id, message })}
      />
    </section>
  );
}
