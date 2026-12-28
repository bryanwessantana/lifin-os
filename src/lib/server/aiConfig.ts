import { parseAssistantActions } from '@/lib/assistantActions';
import {
  getCachedModelSnapshot,
  invalidateModelCache,
  resolveActiveModel,
} from '@/lib/server/aiModelRegistry';
import {
  AiProviderError,
  detectProviderFromApiKey,
  getAiProviderAdapter,
  isAiProvider,
  type AiProvider,
  type VerifyKeyResult,
} from '@/lib/server/aiProviders';

export type { AiProvider };
export type AiConfigMode = 'managed' | 'byok';

export const DEFAULT_GROQ_MODEL = 'llama-3.3-70b-versatile';
export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
export const DEFAULT_ANTHROPIC_MODEL = 'claude-sonnet-4-5';
export const DEFAULT_OPENROUTER_MODEL = 'openrouter/auto';

export interface SafeAiConfigDto {
  mode: AiConfigMode;
  provider: AiProvider;
  /** Modelo salvo na preferência (ou 'auto' quando descoberta automática estiver ativa). */
  model: string;
  /** Modelo efetivamente ativo agora (resolvido via descoberta/cache 24h ou sobrescrita manual). */
  activeModel: string;
  /** 'auto' = descoberta diária automática; 'manual' = sobrescrita pelo usuário. */
  modelSelectionMode: 'auto' | 'manual';
  /** Timestamp ISO da última atualização do cache de 24h para o provedor ativo. */
  modelCacheUpdatedAt: string | null;
  status: 'connected' | 'disconnected';
  keyMask: string | null;
  managedConfigured: boolean;
  managedProvider: AiProvider | null;
  managedDefaultModel: string;
  updatedAt: string | null;
}

export interface StoredAiPref {
  mode?: AiConfigMode;
  provider?: AiProvider;
  /** String vazia ou 'auto' significa descoberta automática; outro valor é override manual. */
  model?: string;
  keyMask?: string | null;
}

export interface ManagedServerAiConfig {
  provider: AiProvider;
  apiKey: string;
  defaultModelOverride: string | null;
}

export type ValidateAiConfigResult =
  | {
      ok: true;
      data:
        | {
            mode: 'managed';
            provider: AiProvider;
            model: string;
            modelOverride: string | null;
          }
        | {
            mode: 'byok';
            provider: AiProvider;
            model: string;
            modelOverride: string | null;
            apiKey: string;
            testConnection: boolean;
          };
    }
  | { ok: false; error: string };

/**
 * Mascara uma chave de API preservando apenas prefixo curto + últimos 4 caracteres
 * (ex.: `gsk_••••1234`, `AIza••••5678`, `sk-ant-••••4321`, `sk-or-••••9876`).
 * Nunca retorna a chave completa.
 */
export function maskApiKey(rawKey: string): string {
  const key = rawKey.trim();
  if (key.length <= 8) return '••••';

  const last4 = key.slice(-4);
  if (key.startsWith('sk-ant-')) {
    return `sk-ant-••••${last4}`;
  }
  if (key.startsWith('sk-or-')) {
    return `sk-or-••••${last4}`;
  }
  if (key.startsWith('gsk_')) {
    return `gsk_••••${last4}`;
  }
  if (key.startsWith('AIza')) {
    return `AIza••••${last4}`;
  }
  const prefix = key.slice(0, 4);
  return `${prefix}••••${last4}`;
}

/**
 * Resolve qual provedor e chave estão configurados no servidor para o modo gerenciado.
 * Permite trocar de provedor no servidor trocando apenas a API Key no `.env`.
 */
export function resolveManagedServerConfig(
  env: Record<string, string | undefined> = process.env,
): ManagedServerAiConfig | null {
  const globalModelOverride = env.AI_DEFAULT_MODEL?.trim() || null;

  const byProvider: Record<AiProvider, { apiKey?: string; modelOverride: string | null }> = {
    groq: {
      apiKey: env.GROQ_API_KEY?.trim(),
      modelOverride: env.GROQ_DEFAULT_MODEL?.trim() || globalModelOverride,
    },
    gemini: {
      apiKey: env.GEMINI_API_KEY?.trim() || env.GOOGLE_AI_API_KEY?.trim(),
      modelOverride: env.GEMINI_DEFAULT_MODEL?.trim() || globalModelOverride,
    },
    anthropic: {
      apiKey: env.ANTHROPIC_API_KEY?.trim(),
      modelOverride: env.ANTHROPIC_DEFAULT_MODEL?.trim() || globalModelOverride,
    },
    openrouter: {
      apiKey: env.OPENROUTER_API_KEY?.trim(),
      modelOverride: env.OPENROUTER_DEFAULT_MODEL?.trim() || globalModelOverride,
    },
  };

  // 1. Se AI_PROVIDER estiver explicitamente definido e tiver chave, respeita
  const explicit = env.AI_PROVIDER?.trim().toLowerCase();
  if (isAiProvider(explicit) && byProvider[explicit].apiKey) {
    return {
      provider: explicit,
      apiKey: byProvider[explicit].apiKey!,
      defaultModelOverride: byProvider[explicit].modelOverride,
    };
  }

  // 2. Caso contrário, escolhe o primeiro provedor com chave configurada
  for (const prov of ['groq', 'gemini', 'anthropic', 'openrouter'] as const) {
    const candidate = byProvider[prov];
    if (candidate.apiKey) {
      return {
        provider: prov,
        apiKey: candidate.apiKey,
        defaultModelOverride: candidate.modelOverride,
      };
    }
  }

  // 3. Fallback: chave única genérica `AI_API_KEY` com detecção automática pelo prefixo
  const genericKey = env.AI_API_KEY?.trim();
  if (genericKey) {
    const detected = detectProviderFromApiKey(genericKey) ?? (isAiProvider(explicit) ? explicit : null);
    if (detected) {
      return {
        provider: detected,
        apiKey: genericKey,
        defaultModelOverride: globalModelOverride,
      };
    }
  }

  return null;
}

export function getManagedDefaultModel(
  env: Record<string, string | undefined> = process.env,
): string {
  const managed = resolveManagedServerConfig(env);
  if (managed) {
    if (managed.defaultModelOverride) return managed.defaultModelOverride;
    return getCachedModelSnapshot(managed.provider).activeModel;
  }
  return env.GROQ_DEFAULT_MODEL?.trim() || DEFAULT_GROQ_MODEL;
}

export function isManagedAiConfigured(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return resolveManagedServerConfig(env) !== null;
}

/** @deprecated Use `isManagedAiConfigured()` (suporta Groq, Gemini, Anthropic e OpenRouter). */
export function isManagedGroqConfigured(): boolean {
  return isManagedAiConfigured();
}

function normalizeModelOverride(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().slice(0, 120);
  if (!trimmed || trimmed.toLowerCase() === 'auto') return null;
  return trimmed;
}

/**
 * Valida o payload de `POST /api/integrations/ai`.
 */
export function validateAiConfigPost(body: unknown): ValidateAiConfigResult {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Payload inválido.' };
  }
  const record = body as Record<string, unknown>;
  const mode = record.mode;
  if (mode !== 'managed' && mode !== 'byok') {
    return { ok: false, error: 'Campo "mode" deve ser "managed" ou "byok".' };
  }

  const managedCfg = resolveManagedServerConfig();

  if (mode === 'managed') {
    const provider: AiProvider = managedCfg?.provider ?? 'groq';
    const modelOverride = normalizeModelOverride(record.model);
    const model = modelOverride ?? getManagedDefaultModel();
    return {
      ok: true,
      data: {
        mode: 'managed',
        provider,
        model,
        modelOverride,
      },
    };
  }

  if (typeof record.apiKey !== 'string' || !record.apiKey.trim()) {
    return { ok: false, error: 'Informe a chave de API do provedor.' };
  }
  const apiKey = record.apiKey.trim();
  if (apiKey.length < 16 || apiKey.length > 256 || /\s/.test(apiKey)) {
    return {
      ok: false,
      error: 'Formato de chave de API inválido (mínimo 16 caracteres, sem espaços).',
    };
  }

  let provider: AiProvider | null = null;
  if (record.provider === undefined || record.provider === null || record.provider === 'auto') {
    provider = detectProviderFromApiKey(apiKey) ?? 'groq';
  } else if (isAiProvider(record.provider)) {
    provider = record.provider;
  } else {
    return {
      ok: false,
      error: 'Provedor inválido. Use "groq", "gemini", "anthropic" ou "openrouter".',
    };
  }

  const adapter = getAiProviderAdapter(provider);
  const formatError = adapter.validateKeyFormat(apiKey);
  if (formatError) {
    return { ok: false, error: formatError };
  }

  const modelOverride = normalizeModelOverride(record.model);
  const model = modelOverride ?? adapter.fallbackModel;

  return {
    ok: true,
    data: {
      mode: 'byok',
      provider,
      model,
      modelOverride,
      apiKey,
      testConnection: record.testConnection !== false,
    },
  };
}

/**
 * Serializa a resposta de `GET / POST / DELETE /api/integrations/ai`
 * usando whitelist estrita (garante que nenhuma chave ou segredo vaze).
 */
export function serializeAiConfigResponse(input: {
  mode: AiConfigMode;
  provider: AiProvider;
  model: string;
  activeModel?: string;
  modelSelectionMode?: 'auto' | 'manual';
  modelCacheUpdatedAt?: Date | string | null;
  hasByokConnection: boolean;
  keyMask?: string | null;
  managedConfigured?: boolean;
  managedProvider?: AiProvider | null;
  managedDefaultModel?: string;
  updatedAt?: Date | string | null;
  // Campos sensíveis deliberadamente ignorados caso um objeto de banco seja passado:
  apiKey?: string;
  accessTokenEnc?: string | null;
  refreshTokenEnc?: string | null;
  encryptionIv?: string | null;
  encryptionAuthTag?: string | null;
}): SafeAiConfigDto {
  const managedServer = resolveManagedServerConfig();
  const managedConfigured = input.managedConfigured ?? managedServer !== null;
  const managedProvider =
    input.managedProvider !== undefined ? input.managedProvider : (managedServer?.provider ?? null);
  const managedDefaultModel = input.managedDefaultModel ?? getManagedDefaultModel();
  const status: 'connected' | 'disconnected' =
    input.mode === 'byok'
      ? input.hasByokConnection
        ? 'connected'
        : 'disconnected'
      : managedConfigured
        ? 'connected'
        : 'disconnected';

  const updatedAt =
    input.updatedAt instanceof Date
      ? input.updatedAt.toISOString()
      : typeof input.updatedAt === 'string'
        ? input.updatedAt
        : null;

  const modelCacheUpdatedAt =
    input.modelCacheUpdatedAt instanceof Date
      ? input.modelCacheUpdatedAt.toISOString()
      : typeof input.modelCacheUpdatedAt === 'string'
        ? input.modelCacheUpdatedAt
        : null;

  const activeModel = input.activeModel?.trim() || input.model;
  const modelSelectionMode: 'auto' | 'manual' =
    input.modelSelectionMode ??
    (!input.model || input.model.toLowerCase() === 'auto' ? 'auto' : 'manual');

  return {
    mode: input.mode,
    provider: input.provider,
    model: input.model,
    activeModel,
    modelSelectionMode,
    modelCacheUpdatedAt,
    status,
    keyMask: input.mode === 'byok' && input.hasByokConnection ? (input.keyMask ?? '••••') : null,
    managedConfigured,
    managedProvider,
    managedDefaultModel,
    updatedAt,
  };
}

/**
 * Valida a chave de API diretamente no provedor escolhido sem consumir tokens de chat.
 */
export async function verifyAiProviderKey(
  provider: AiProvider,
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<VerifyKeyResult> {
  return getAiProviderAdapter(provider).verifyKey(apiKey, fetchImpl);
}

const SYSTEM_PROMPT = `Você é o Copiloto do LiFin OS (finanças pessoais e rotina semanal em pt-BR).
Responda EXCLUSIVAMENTE com um objeto JSON válido no formato:
{
  "proposals": [
    {
      "title": "Resumo curto da ação em português",
      "rationale": "Explicação concisa baseada nos dados",
      "impact": "alto" | "medio" | "baixo",
      "action": { ... }
    }
  ]
}
Regras obrigatórias:
1. Só gere ações cujo "type" esteja listado em context.allowedActionTypes.
2. Formatos aceitos para "action":
   - { "type": "transaction.add", "kind": "EXPENSE"|"INCOME", "monthKey": "YYYY-MM", "description": "...", "category": "...", "amount": 100, "date": "YYYY-MM-DD", "paymentMethod": "Pix"|"Débito"|"Crédito"|"Boleto"|"VR"|"VT"|"Cofrinho", "status": "PAGO"|"PENDENTE", "isPlanned": false, "isFixed": false }
   - { "type": "goal.contribute", "goalId": "<id existente>", "monthKey": "YYYY-MM", "movementType": "APORTE"|"RESGATE", "amount": 100, "description": "...", "paymentMethod": "Cofrinho"|"Pix" }
   - { "type": "goal.adjust", "goalId": "<id existente>", "targetAmount": 10000, "deadlineMonth": "YYYY-MM" }
   - { "type": "month.plan", "target": "YYYY-MM", "mode": "copy-recurring"|"blank"|"template", "templateId": "<opcional>" }
   - { "type": "task.add", "title": "...", "category": "ESTUDOS"|"TREINO_SAUDE"|"ESPIRITUAL"|"PLANEJAMENTO"|"ROTINA_CASA"|"TRABALHO"|"LAZER_SOCIAL", "targetCount": 1, "priority": "ALTA"|"MEDIA"|"BAIXA" }
   - { "type": "task.complete", "taskId": "<id existente>" }
   - { "type": "habit.add", "title": "...", "category": "TREINO_SAUDE", "targetDaysPerWeek": 5 }
   - { "type": "habit.check", "habitId": "<id existente>", "day": "SEG"|"TER"|"QUA"|"QUI"|"SEX"|"SAB"|"DOM" }
   - { "type": "performanceGoal.update", "goalId": "<id existente>", "currentValue": 10, "status": "EM_ANDAMENTO"|"CONCLUIDA"|"ATRASADA"|"PLANEJADA" }
3. Nunca invente IDs para goalId, taskId ou habitId; use apenas IDs presentes em context.
4. Retorne no máximo 5 propostas objetivas.`;

function extractJsonContent(raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    // Alguns modelos (ex.: Claude) podem envolver JSON em cercas ```json ... ```
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      return JSON.parse(fenced[1].trim());
    }
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error('invalid_json_content');
  }
}

export async function requestAiSuggestions(params: {
  provider: AiProvider;
  apiKey: string;
  /** Opcional: sobrescrita manual. Se omitido ou 'auto', usa descoberta automática + cache 24h. */
  model?: string | null;
  prompt: string | null;
  context: Record<string, unknown>;
  fetchImpl?: typeof fetch;
}): Promise<{
  proposals: ReturnType<typeof parseAssistantActions>['proposals'];
  rejected: number;
  modelUsed: string;
  fallbackUsed: boolean;
}> {
  const adapter = getAiProviderAdapter(params.provider);
  const fetchImpl = params.fetchImpl ?? fetch;
  const userPrompt = params.prompt?.trim()
    ? `Pedido do usuário: ${params.prompt.trim()}\n\nContexto atual:\n${JSON.stringify(params.context)}`
    : `Analise o contexto atual e sugira ações úteis de finanças e/ou rotina:\n${JSON.stringify(params.context)}`;

  const resolved = await resolveActiveModel({
    provider: params.provider,
    apiKey: params.apiKey,
    preferredModel: params.model,
    fetchImpl,
  });

  let chosenModel = resolved.model;
  let fallbackUsed = false;
  let chatResult;

  try {
    chatResult = await adapter.chatJson({
      apiKey: params.apiKey,
      model: chosenModel,
      systemPrompt: SYSTEM_PROMPT,
      userPrompt,
      temperature: 0.2,
      fetchImpl,
    });
  } catch (err) {
    if (err instanceof AiProviderError && err.isModelNotFound) {
      // Invalida cache do provedor, busca lista atualizada na hora e tenta o próximo modelo válido
      invalidateModelCache(params.provider);
      const nextResolved = await resolveActiveModel({
        provider: params.provider,
        apiKey: params.apiKey,
        preferredModel: null,
        forceRefresh: true,
        excludeModels: [chosenModel],
        fetchImpl,
      });

      if (nextResolved.model === chosenModel) {
        throw err;
      }

      chosenModel = nextResolved.model;
      fallbackUsed = true;
      chatResult = await adapter.chatJson({
        apiKey: params.apiKey,
        model: chosenModel,
        systemPrompt: SYSTEM_PROMPT,
        userPrompt,
        temperature: 0.2,
        fetchImpl,
      });
    } else {
      throw err;
    }
  }

  if (!chatResult.content) {
    return { proposals: [], rejected: 0, modelUsed: chatResult.modelUsed, fallbackUsed };
  }

  let parsedJson: unknown;
  try {
    parsedJson = extractJsonContent(chatResult.content);
  } catch {
    return { proposals: [], rejected: 1, modelUsed: chatResult.modelUsed, fallbackUsed };
  }

  const parsed = parseAssistantActions(parsedJson);
  return {
    ...parsed,
    modelUsed: chatResult.modelUsed,
    fallbackUsed,
  };
}
