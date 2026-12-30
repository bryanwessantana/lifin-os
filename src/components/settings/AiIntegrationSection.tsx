'use client';

import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  ExternalLink,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import { formatDateTimeBR } from '@/lib/format';
import type { AiConfigMode, AiProvider, SafeAiConfigDto } from '@/lib/server/aiConfig';

const PROVIDER_META: Record<
  AiProvider,
  {
    label: string;
    optionLabel: string;
    prefixHint: string;
    placeholder: string;
    defaultModelHint: string;
    keysUrl: string;
  }
> = {
  groq: {
    label: 'Groq',
    optionLabel: 'Groq (ultrarrápido · Llama / Qwen)',
    prefixHint: 'gsk_...',
    placeholder: 'gsk_••••••••••••••••••••••••',
    defaultModelHint: 'llama-3.3-70b-versatile',
    keysUrl: 'https://console.groq.com/keys',
  },
  gemini: {
    label: 'Google Gemini',
    optionLabel: 'Google Gemini (Gemini 2.5 Flash / Pro)',
    prefixHint: 'AIza...',
    placeholder: 'AIzaSy••••••••••••••••••••••',
    defaultModelHint: 'gemini-2.5-flash',
    keysUrl: 'https://aistudio.google.com/apikey',
  },
  anthropic: {
    label: 'Claude (Anthropic)',
    optionLabel: 'Claude · Anthropic (Sonnet / Haiku)',
    prefixHint: 'sk-ant-...',
    placeholder: 'sk-ant-api03-•••••••••••••••',
    defaultModelHint: 'claude-sonnet-4-5',
    keysUrl: 'https://console.anthropic.com/settings/keys',
  },
  openrouter: {
    label: 'OpenRouter',
    optionLabel: 'OpenRouter (multi-modelos)',
    prefixHint: 'sk-or-...',
    placeholder: 'sk-or-v1-••••••••••••••••••••',
    defaultModelHint: 'openrouter/auto',
    keysUrl: 'https://openrouter.ai/keys',
  },
};

function detectProviderClient(rawKey: string): AiProvider | null {
  const key = rawKey.trim();
  if (key.startsWith('gsk_')) return 'groq';
  if (key.startsWith('AIza')) return 'gemini';
  if (key.startsWith('sk-ant-')) return 'anthropic';
  if (key.startsWith('sk-or-')) return 'openrouter';
  return null;
}

function notifyIntegrationsChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('lifin:integrations-updated'));
  }
}

export function AiIntegrationSection() {
  const {
    isHydrated,
    isCloudSession,
    integrationsDraft,
    updateIntegrationPrefs,
    accountProfile,
  } = useLifeOs();

  const [serverConfig, setServerConfig] = useState<SafeAiConfigDto | null>(null);
  const [selectedMode, setSelectedMode] = useState<AiConfigMode>('managed');
  const [provider, setProvider] = useState<AiProvider>('groq');
  const [modelInput, setModelInput] = useState('');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  const loadAiConfig = useCallback(async (): Promise<SafeAiConfigDto | null> => {
    const res = await fetch('/api/integrations/ai', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as { config?: SafeAiConfigDto };
    return payload.config ?? null;
  }, []);

  useEffect(() => {
    if (!isHydrated || !isCloudSession) return;
    let cancelled = false;
    void loadAiConfig().then((cfg) => {
      if (cancelled || !cfg) return;
      setServerConfig(cfg);
      setSelectedMode(cfg.mode);
      setProvider(cfg.provider);
      setModelInput(cfg.modelSelectionMode === 'manual' ? cfg.model : '');
    });
    return () => {
      cancelled = true;
    };
  }, [isCloudSession, isHydrated, loadAiConfig]);

  const loadingCloud = isHydrated && isCloudSession && serverConfig === null;

  const handleActivateManaged = async () => {
    setFeedback(null);
    if (!isCloudSession) {
      updateIntegrationPrefs('ai', { model: PROVIDER_META.groq.defaultModelHint });
      setFeedback({
        type: 'success',
        text: 'Modo gerenciado selecionado localmente. Entre com uma conta Neon para usar a API de IA no servidor.',
      });
      return;
    }

    setIsSaving(true);
    try {
      const res = await fetch('/api/integrations/ai', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'managed',
          model: 'auto',
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        config?: SafeAiConfigDto;
        message?: string;
      } | null;
      if (!res.ok || !data?.config) {
        throw new Error(data?.message || 'Não foi possível ativar o modo gerenciado.');
      }
      setServerConfig(data.config);
      setSelectedMode('managed');
      setProvider(data.config.provider);
      setModelInput('');
      setApiKeyInput('');
      notifyIntegrationsChanged();
      setFeedback({
        type: 'success',
        text: `Modo "Usar IA do LiFin OS" ativado (${PROVIDER_META[data.config.provider].label} · modelo ativo: ${data.config.activeModel}).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao salvar modo gerenciado.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveByok = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!isCloudSession) {
      setFeedback({
        type: 'error',
        text: 'Faça login com Google, Microsoft 365 ou Apple para salvar sua chave BYOK cifrada no servidor.',
      });
      return;
    }

    setIsSaving(true);
    try {
      const res = await fetch('/api/integrations/ai', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'byok',
          provider,
          model: modelInput.trim() || 'auto',
          apiKey: apiKeyInput.trim(),
          testConnection: true,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        config?: SafeAiConfigDto;
        message?: string;
      } | null;
      if (!res.ok || !data?.config) {
        throw new Error(data?.message || 'Falha ao validar e salvar a chave de API.');
      }
      setServerConfig(data.config);
      setSelectedMode('byok');
      setProvider(data.config.provider);
      setApiKeyInput('');
      notifyIntegrationsChanged();
      setFeedback({
        type: 'success',
        text: `Chave ${PROVIDER_META[data.config.provider].label} validada e salva com AES-256-GCM (${data.config.keyMask ?? 'ativa'}) · modelo ativo: ${data.config.activeModel}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Não foi possível validar/salvar a chave.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemoveKey = async () => {
    setFeedback(null);
    if (!isCloudSession) return;

    setIsRemoving(true);
    try {
      const res = await fetch('/api/integrations/ai', {
        method: 'DELETE',
        credentials: 'same-origin',
      });
      const data = (await res.json().catch(() => null)) as {
        config?: SafeAiConfigDto;
        message?: string;
      } | null;
      if (!res.ok || !data?.config) {
        throw new Error(data?.message || 'Erro ao remover a chave BYOK.');
      }
      setServerConfig(data.config);
      setSelectedMode('managed');
      setProvider(data.config.provider);
      setModelInput('');
      setApiKeyInput('');
      notifyIntegrationsChanged();
      setFeedback({
        type: 'success',
        text: 'Chave BYOK removida e revogada no banco. O assistente voltou ao modo gerenciado.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Não foi possível remover a chave.',
      });
    } finally {
      setIsRemoving(false);
    }
  };

  const hasSavedByok = Boolean(
    serverConfig && serverConfig.mode === 'byok' && serverConfig.status === 'connected',
  );
  const managedConfigured = serverConfig?.managedConfigured ?? false;
  const managedProviderLabel = serverConfig?.managedProvider
    ? PROVIDER_META[serverConfig.managedProvider].label
    : 'Groq / Multi-provedor';
  const activeModelDisplay =
    serverConfig?.activeModel ?? serverConfig?.managedDefaultModel ?? PROVIDER_META.groq.defaultModelHint;
  const cacheUpdatedLabel = serverConfig?.modelCacheUpdatedAt
    ? formatDateTimeBR(serverConfig.modelCacheUpdatedAt, accountProfile.timezone)
    : null;
  const currentMeta = PROVIDER_META[provider];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Inteligência Artificial · Copiloto
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {loadingCloud && (
            <Badge tone="neutral">
              <Loader2 className="animate-spin" />
              Carregando…
            </Badge>
          )}
          <Badge tone="violet">
            <Sparkles />
            Prévia obrigatória + Desfazer
          </Badge>
        </div>
      </div>

      <Card>
        <CardHeader
          icon={<Bot />}
          title="Assistente de IA"
          description="Camada agnóstica de provedor (Groq, Gemini, Claude ou OpenRouter) com descoberta automática diária de modelos ativos, fallback em caso de descontinuação e cifragem AES-256-GCM."
          actions={
            serverConfig && (
              <Badge tone={serverConfig.status === 'connected' ? 'emerald' : 'amber'}>
                {serverConfig.mode === 'byok'
                  ? serverConfig.status === 'connected'
                    ? `BYOK ativo (${PROVIDER_META[serverConfig.provider].label})`
                    : 'BYOK desconectado'
                  : serverConfig.managedConfigured
                    ? `Gerenciada ativa (${managedProviderLabel})`
                    : 'Pendente no servidor'}
              </Badge>
            )
          }
        />

        <CardContent className="space-y-4">
          {isCloudSession && serverConfig && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-3.5 py-2.5 text-xs">
              <span className="flex flex-wrap items-center gap-2 text-[var(--text-secondary)]">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-cyan-500" aria-hidden="true" />
                <span>Modelo ativo agora:</span>
                <code className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-primary)]">
                  {activeModelDisplay}
                </code>
                <Badge tone={serverConfig.modelSelectionMode === 'auto' ? 'cyan' : 'neutral'}>
                  {serverConfig.modelSelectionMode === 'auto'
                    ? 'Auto (cache 24h)'
                    : 'Manual'}
                </Badge>
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] tabular-nums">
                <Clock className="h-3 w-3" aria-hidden="true" />
                {cacheUpdatedLabel
                  ? `Cache atualizado em ${cacheUpdatedLabel}`
                  : 'Cache aguardando primeira consulta'}
              </span>
            </div>
          )}

          <div
            role="radiogroup"
            aria-label="Modo do Assistente de IA"
            className="grid gap-3 md:grid-cols-2"
          >
            <button
              type="button"
              role="radio"
              aria-checked={selectedMode === 'managed'}
              onClick={() => {
                setSelectedMode('managed');
                setFeedback(null);
              }}
              className={cn(
                'flex flex-col gap-2 rounded-2xl border p-4 text-left transition-colors',
                selectedMode === 'managed'
                  ? 'border-cyan-500/60 bg-cyan-500/8 ring-1 ring-cyan-500/30'
                  : 'border-[var(--border-subtle)] hover:border-cyan-500/40 hover:bg-[var(--bg-elevated)]',
              )}
            >
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                  <Sparkles className="h-4 w-4 text-violet-500" aria-hidden="true" />
                  Usar IA do LiFin OS
                </span>
                <Badge tone={managedConfigured ? 'emerald' : 'amber'}>
                  {isCloudSession
                    ? managedConfigured
                      ? 'Configurada'
                      : 'Pendente no servidor'
                    : 'Padrão / Plano'}
                </Badge>
              </span>
              <span className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Roteada pelo servidor ({managedProviderLabel}) com descoberta automática diária de modelos e fallback instantâneo se algum modelo for descontinuado.
              </span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={selectedMode === 'byok'}
              onClick={() => {
                setSelectedMode('byok');
                setFeedback(null);
              }}
              className={cn(
                'flex flex-col gap-2 rounded-2xl border p-4 text-left transition-colors',
                selectedMode === 'byok'
                  ? 'border-cyan-500/60 bg-cyan-500/8 ring-1 ring-cyan-500/30'
                  : 'border-[var(--border-subtle)] hover:border-cyan-500/40 hover:bg-[var(--bg-elevated)]',
              )}
            >
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                  <KeyRound className="h-4 w-4 text-cyan-500" aria-hidden="true" />
                  Chave própria (BYOK) / OAuth
                </span>
                <Badge tone={hasSavedByok ? 'emerald' : 'neutral'}>
                  {hasSavedByok && serverConfig?.keyMask
                    ? serverConfig.keyMask
                    : 'Groq · Gemini · Claude · OpenRouter'}
                </Badge>
              </span>
              <span className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Troque entre Groq, Google Gemini, Claude (Anthropic) ou OpenRouter apenas colando sua chave de API. Cifrada com{' '}
                <code className="font-mono text-[11px]">AES-256-GCM</code> no servidor.
              </span>
            </button>
          </div>

          {selectedMode === 'managed' && (
            <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      Status da chave do servidor ({managedProviderLabel})
                    </p>
                    {isCloudSession ? (
                      <Badge tone={managedConfigured ? 'emerald' : 'amber'}>
                        {managedConfigured ? 'Configurada' : 'Pendente no servidor'}
                      </Badge>
                    ) : (
                      <Badge tone="neutral">Modo local (motor determinístico)</Badge>
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {isCloudSession
                      ? managedConfigured
                        ? `Pronta para uso em /api/assistant/suggest usando ${activeModelDisplay}.`
                        : 'Defina GROQ_API_KEY, GEMINI_API_KEY, ANTHROPIC_API_KEY ou OPENROUTER_API_KEY no ambiente (.env.local / Vercel) ou ative o modo BYOK.'
                      : `No modo local/demo o Copiloto usa o motor determinístico (modelo salvo: ${integrationsDraft.ai.model}).`}
                  </p>
                </div>

                <Button
                  variant="primary"
                  size="sm"
                  disabled={isSaving}
                  onClick={() => void handleActivateManaged()}
                  icon={
                    isSaving ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="h-4 w-4" />
                    )
                  }
                >
                  {serverConfig?.mode === 'managed'
                    ? 'Modo gerenciado ativo'
                    : 'Ativar modo gerenciado'}
                </Button>
              </div>
            </div>
          )}

          {selectedMode === 'byok' && (
            <form
              onSubmit={(e) => void handleSaveByok(e)}
              className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-4"
            >
              {hasSavedByok && serverConfig?.keyMask && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs">
                  <span className="flex flex-wrap items-center gap-2 text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Chave ativa ({PROVIDER_META[serverConfig.provider].label}):{' '}
                    <code className="font-mono font-semibold">{serverConfig.keyMask}</code> ·
                    Modelo ativo: <code className="font-mono">{serverConfig.activeModel}</code>
                  </span>
                  <Badge tone="emerald">
                    <ShieldCheck />
                    AES-256-GCM
                  </Badge>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="ai-byok-provider"
                    className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Provedor
                  </label>
                  <Select
                    id="ai-byok-provider"
                    selectSize="sm"
                    value={provider}
                    onChange={(e) => {
                      setProvider(e.target.value as AiProvider);
                    }}
                  >
                    <option value="groq">{PROVIDER_META.groq.optionLabel}</option>
                    <option value="gemini">{PROVIDER_META.gemini.optionLabel}</option>
                    <option value="anthropic">{PROVIDER_META.anthropic.optionLabel}</option>
                    <option value="openrouter">{PROVIDER_META.openrouter.optionLabel}</option>
                  </Select>
                </div>

                <div>
                  <label
                    htmlFor="ai-byok-model"
                    className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Modelo (opcional — vazio = auto 24h)
                  </label>
                  <Input
                    id="ai-byok-model"
                    inputSize="sm"
                    type="text"
                    value={modelInput}
                    onChange={(e) => setModelInput(e.target.value)}
                    placeholder={`Automático (ex.: ${currentMeta.defaultModelHint})`}
                    className="font-mono"
                  />
                </div>

                <div className="sm:col-span-2">
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="ai-byok-key"
                      className="block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Chave de API ({currentMeta.prefixHint}) — detecta provedor automaticamente ao colar
                    </label>
                    <a
                      href={currentMeta.keysUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-700 hover:underline dark:text-cyan-400"
                    >
                      Obter chave em {currentMeta.label}
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </div>
                  <Input
                    id="ai-byok-key"
                    inputSize="sm"
                    type="password"
                    autoComplete="off"
                    required
                    value={apiKeyInput}
                    onChange={(e) => {
                      const nextKey = e.target.value;
                      setApiKeyInput(nextKey);
                      const detected = detectProviderClient(nextKey);
                      if (detected && detected !== provider) {
                        setProvider(detected);
                      }
                    }}
                    placeholder={currentMeta.placeholder}
                    className="font-mono"
                  />
                </div>
              </div>

              {/* Atalhos diretos para criação/gerenciamento de API keys dos 4 provedores */}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="font-medium text-[var(--text-muted)]">
                  Criar / gerenciar chave:
                </span>
                {(['groq', 'gemini', 'anthropic', 'openrouter'] as AiProvider[]).map((id) => {
                  const meta = PROVIDER_META[id];
                  const active = provider === id;
                  return (
                    <a
                      key={id}
                      href={meta.keysUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-medium transition-colors',
                        active
                          ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      {meta.label}
                      <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                    </a>
                  );
                })}
              </div>

              <div className="flex items-start gap-2 rounded-lg bg-[var(--bg-surface)] px-3 py-2 text-[11px] text-[var(--text-secondary)]">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                <p>
                  Sua chave é testada no provedor, cifrada com{' '}
                  <strong className="text-[var(--text-primary)]">AES-256-GCM</strong> (AAD vinculado à sua conta) no PostgreSQL e jamais retorna ao navegador em texto puro. Deixe o campo de modelo em branco para seleção automática diária.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={isSaving || isRemoving || !apiKeyInput.trim()}
                    icon={
                      isSaving ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ShieldCheck className="h-4 w-4" />
                      )
                    }
                  >
                    {isSaving ? 'Testando e salvando…' : 'Salvar e testar'}
                  </Button>

                  {hasSavedByok && (
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      disabled={isSaving || isRemoving}
                      onClick={() => void handleRemoveKey()}
                      icon={
                        isRemoving ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )
                      }
                    >
                      Remover chave
                    </Button>
                  )}
                </div>

                {!isCloudSession && (
                  <span className="text-[11px] text-amber-700 dark:text-amber-300">
                    Requer conta conectada (Neon Sync) para salvar no servidor.
                  </span>
                )}
              </div>
            </form>
          )}

          {feedback && (
            <div
              role={feedback.type === 'error' ? 'alert' : 'status'}
              className={cn(
                'flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium',
                feedback.type === 'error'
                  ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                  : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
              )}
            >
              {feedback.type === 'error' ? (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
