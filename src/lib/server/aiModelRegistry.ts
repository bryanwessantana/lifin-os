import {
  getAiProviderAdapter,
  type AiModelInfo,
  type AiProvider,
} from '@/lib/server/aiProviders';

export const MODEL_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas

export interface ProviderModelCacheEntry {
  provider: AiProvider;
  models: AiModelInfo[];
  rankedModelIds: string[];
  activeModel: string;
  rankedVisionModelIds: string[];
  activeVisionModel: string | null;
  updatedAt: string;
  expiresAtMs: number;
}

export interface ResolvedModelResult {
  model: string;
  source: 'override' | 'cache' | 'fetched' | 'fallback';
  cacheUpdatedAt: string | null;
  availableModels: string[];
}

// Preserva o cache entre reloads em dev (Next.js HMR)
const globalCacheContainer = globalThis as typeof globalThis & {
  __lifinAiModelCache?: Map<AiProvider, ProviderModelCacheEntry>;
};

const modelCache: Map<AiProvider, ProviderModelCacheEntry> =
  globalCacheContainer.__lifinAiModelCache ??
  (globalCacheContainer.__lifinAiModelCache = new Map<AiProvider, ProviderModelCacheEntry>());

/**
 * Padrões de modelos que NÃO são modelos de chat/texto geral
 * (áudio, transcrição, TTS, embeddings, moderação/guard, imagem/vídeo).
 */
const NON_CHAT_MODEL_PATTERNS: readonly RegExp[] = [
  /whisper/i,
  /\btts\b/i,
  /-tts\b/i,
  /speech/i,
  /audio/i,
  /transcrib/i,
  /playai/i,
  /orpheus/i,
  /embed/i,
  /rerank/i,
  /moderation/i,
  /guard/i,
  /shield/i,
  /safeguard/i,
  /imagen/i,
  /\bveo\b/i,
  /dall-?e/i,
  /stable-diffusion/i,
  /\bflux\b/i,
  /midjourney/i,
  /sora/i,
  /lyria/i,
  /music/i,
  /-image\b/i,
  /image-gen/i,
  /\baqa\b/i,
  /bison/i,
  /gecko/i,
  /robotics/i,
  /computer-use/i,
  /deep-research/i,
  /-live\b/i,
];

/**
 * Verifica se o modelo retornado pela API oficial é um modelo ativo de texto/chat.
 */
export function isActiveChatModel(model: AiModelInfo): boolean {
  if (model.active === false) return false;
  const id = model.id.trim();
  if (!id) return false;

  if (NON_CHAT_MODEL_PATTERNS.some((pattern) => pattern.test(id))) {
    return false;
  }

  if (model.provider === 'gemini') {
    // Gemini precisa suportar `generateContent` e ser da família gemini
    if (!/^gemini/i.test(id)) return false;
    if (
      Array.isArray(model.supportedMethods) &&
      model.supportedMethods.length > 0 &&
      !model.supportedMethods.includes('generateContent')
    ) {
      return false;
    }
  }

  if (model.provider === 'anthropic') {
    if (!/^claude/i.test(id)) return false;
  }

  if (Array.isArray(model.modalities) && model.modalities.length > 0) {
    if (!model.modalities.some((m) => m.toLowerCase() === 'text')) {
      return false;
    }
  }

  return true;
}

export function filterActiveChatModels(models: AiModelInfo[]): AiModelInfo[] {
  const seen = new Set<string>();
  const out: AiModelInfo[] = [];
  for (const model of models) {
    if (!isActiveChatModel(model)) continue;
    if (seen.has(model.id)) continue;
    seen.add(model.id);
    out.push(model);
  }
  return out;
}

/**
 * Pontuação heurística por provedor para priorizar o melhor modelo ativo
 * equilibrando confiabilidade em JSON, qualidade e latência.
 */
function scoreModel(provider: AiProvider, model: AiModelInfo): number {
  const id = model.id.toLowerCase();
  let score = 0;

  if (provider === 'groq') {
    if (id === 'llama-3.3-70b-versatile') score += 1000;
    else if (id.includes('llama-3.3-70b')) score += 920;
    else if (id.includes('llama-4-scout')) score += 880;
    else if (id.includes('gpt-oss-120b')) score += 840;
    else if (id.includes('qwen3-32b') || id.includes('qwen-qwq')) score += 800;
    else if (id.includes('kimi-k2')) score += 780;
    else if (id.includes('deepseek-r1-distill-llama-70b')) score += 760;
    else if (id.includes('llama-4-maverick')) score += 720;
    else if (id.includes('llama-3.1-8b-instant')) score += 700;
    else if (id.includes('gpt-oss-20b')) score += 680;
    else if (id.includes('llama')) score += 600;
    else if (id.includes('qwen') || id.includes('gemma')) score += 550;
    else score += 300;

    if (id.includes('preview') || id.includes('exp')) score -= 35;
    if (id.includes('compound')) score -= 120;
  } else if (provider === 'gemini') {
    if (id === 'gemini-2.5-flash') score += 1000;
    else if (/^gemini-3(\.\d+)?-flash/.test(id)) score += 980;
    else if (/^gemini-2\.5-flash/.test(id) && !id.includes('lite')) score += 930;
    else if (id === 'gemini-2.5-pro') score += 910;
    else if (/^gemini-3(\.\d+)?-pro/.test(id)) score += 900;
    else if (/^gemini-2\.5-pro/.test(id)) score += 870;
    else if (id === 'gemini-2.0-flash') score += 820;
    else if (/^gemini-2\.0-flash/.test(id) && !id.includes('lite')) score += 790;
    else if (id.includes('flash-lite')) score += 720;
    else if (id.includes('flash')) score += 680;
    else if (id.includes('pro')) score += 640;
    else score += 400;

    if (id.includes('preview') || id.includes('exp')) score -= 45;
    if (id.includes('thinking')) score -= 40;
    if (id.includes('1.0') || id.includes('1.5')) score -= 200;
  } else if (provider === 'anthropic') {
    if (/claude-sonnet-4-5|claude-4-5-sonnet/.test(id)) score += 1000;
    else if (/claude-sonnet-4(?!-5)|claude-4-sonnet/.test(id)) score += 950;
    else if (/claude-3-7-sonnet/.test(id)) score += 900;
    else if (/claude-3-5-sonnet/.test(id)) score += 860;
    else if (/claude-haiku-4-5|claude-4-5-haiku/.test(id)) score += 820;
    else if (/claude-3-5-haiku/.test(id)) score += 780;
    else if (/claude-opus-4/.test(id)) score += 740;
    else if (id.includes('sonnet')) score += 700;
    else if (id.includes('haiku')) score += 620;
    else if (id.includes('opus')) score += 580;
    else score += 400;

    // Prefere versões mais recentes pelo sufixo YYYYMMDD quando empatar na família
    const dateMatch = id.match(/(20\d{6})/);
    if (dateMatch) {
      score += Number(dateMatch[1]) / 1_000_000;
    }
  } else if (provider === 'openrouter') {
    if (id === 'openrouter/auto') score += 1000;
    else if (id === 'google/gemini-2.5-flash') score += 960;
    else if (id === 'anthropic/claude-sonnet-4-5' || id === 'anthropic/claude-sonnet-4') score += 940;
    else if (id === 'openai/gpt-4o-mini' || id === 'openai/gpt-4.1-mini') score += 910;
    else if (id === 'meta-llama/llama-3.3-70b-instruct') score += 890;
    else if (id === 'anthropic/claude-3.5-sonnet') score += 860;
    else if (id.includes('gemini-2.5-flash')) score += 820;
    else if (id.includes('llama-3.3-70b')) score += 800;
    else if (id.includes('claude-sonnet') || id.includes('gpt-4o')) score += 760;
    else if (id.includes('deepseek-chat')) score += 720;
    else score += 350;

    if (id.endsWith(':free')) score -= 60;
    if (id.includes(':beta') || id.includes(':extended')) score -= 25;
  }

  return score;
}

/**
 * Filtra e ordena os modelos ativos de texto/chat do mais recomendado para o menos recomendado.
 */
export function rankChatModels(provider: AiProvider, models: AiModelInfo[]): AiModelInfo[] {
  const filtered = filterActiveChatModels(models);
  return [...filtered].sort((a, b) => {
    const diff = scoreModel(provider, b) - scoreModel(provider, a);
    if (diff !== 0) return diff;
    const createdDiff = (b.createdAt ?? 0) - (a.createdAt ?? 0);
    if (createdDiff !== 0) return createdDiff;
    return a.id.localeCompare(b.id);
  });
}

export function getModelCacheEntry(
  provider: AiProvider,
  nowMs: number = Date.now(),
): ProviderModelCacheEntry | null {
  const raw = modelCache.get(provider);
  if (!raw) return null;
  if (nowMs >= raw.expiresAtMs) {
    modelCache.delete(provider);
    return null;
  }
  const models = Array.isArray(raw.models) ? raw.models : [];
  const rankedModelIds = Array.isArray(raw.rankedModelIds) ? raw.rankedModelIds : [];
  const rankedVisionModelIds = Array.isArray(raw.rankedVisionModelIds)
    ? raw.rankedVisionModelIds
    : rankVisionModels(provider, models).map((m) => m.id);
  const activeVisionModel =
    typeof raw.activeVisionModel === 'string'
      ? raw.activeVisionModel
      : (rankedVisionModelIds[0] ?? null);

  return {
    ...raw,
    models,
    rankedModelIds,
    rankedVisionModelIds,
    activeVisionModel,
  };
}

export function invalidateModelCache(provider?: AiProvider): void {
  if (provider) {
    modelCache.delete(provider);
  } else {
    modelCache.clear();
  }
}

/**
 * Promove o modelo de fallback que respondeu com sucesso e remove/rebaixa o
 * modelo que falhou no cache de 24h para manter `/api/integrations/ai` sincronizado.
 */
export function promoteFallbackModelInCache(
  provider: AiProvider,
  failedModel: string,
  workingModel: string,
  nowMs: number = Date.now(),
): void {
  const cleanWorking = workingModel.trim();
  const cleanFailed = failedModel.trim();
  if (!cleanWorking) return;

  const existing = getModelCacheEntry(provider, nowMs);
  if (existing) {
    const remainingIds = existing.rankedModelIds.filter(
      (id) => id !== cleanFailed && id !== cleanWorking,
    );
    const remainingModels = existing.models.filter(
      (m) => m.id !== cleanFailed && m.id !== cleanWorking,
    );
    const workingInfo =
      existing.models.find((m) => m.id === cleanWorking) ?? {
        id: cleanWorking,
        provider,
        active: true,
      };
    modelCache.set(provider, {
      ...existing,
      activeModel: cleanWorking,
      rankedModelIds: [cleanWorking, ...remainingIds],
      models: [workingInfo, ...remainingModels],
      updatedAt: new Date(nowMs).toISOString(),
    });
    return;
  }

  modelCache.set(provider, {
    provider,
    models: [{ id: cleanWorking, provider, active: true }],
    rankedModelIds: [cleanWorking],
    activeModel: cleanWorking,
    rankedVisionModelIds: isVisionCapableModelId(provider, cleanWorking) ? [cleanWorking] : [],
    activeVisionModel: isVisionCapableModelId(provider, cleanWorking) ? cleanWorking : null,
    updatedAt: new Date(nowMs).toISOString(),
    expiresAtMs: nowMs + MODEL_CACHE_TTL_MS,
  });
}

/**
 * Promove o modelo de visão que respondeu com sucesso e remove o modelo
 * indisponível/descontinuado do cache de visão de 24h.
 */
export function promoteFallbackVisionModelInCache(
  provider: AiProvider,
  failedModel: string,
  workingModel: string,
  nowMs: number = Date.now(),
): void {
  const cleanWorking = workingModel.trim();
  const cleanFailed = failedModel.trim();
  if (!cleanWorking) return;

  const existing = getModelCacheEntry(provider, nowMs);
  if (existing) {
    const existingVisionIds = Array.isArray(existing.rankedVisionModelIds)
      ? existing.rankedVisionModelIds
      : [];
    const remainingVisionIds = existingVisionIds.filter(
      (id) => id !== cleanFailed && id !== cleanWorking,
    );
    modelCache.set(provider, {
      ...existing,
      activeVisionModel: cleanWorking,
      rankedVisionModelIds: [cleanWorking, ...remainingVisionIds],
      updatedAt: new Date(nowMs).toISOString(),
    });
    return;
  }

  const adapter = getAiProviderAdapter(provider);
  modelCache.set(provider, {
    provider,
    models: [{ id: cleanWorking, provider, active: true }],
    rankedModelIds: [...adapter.staticFallbackModels],
    activeModel: adapter.fallbackModel,
    rankedVisionModelIds: [cleanWorking],
    activeVisionModel: cleanWorking,
    updatedAt: new Date(nowMs).toISOString(),
    expiresAtMs: nowMs + MODEL_CACHE_TTL_MS,
  });
}

export function getCachedModelSnapshot(
  provider: AiProvider,
  nowMs: number = Date.now(),
): {
  activeModel: string;
  cacheUpdatedAt: string | null;
  availableModels: string[];
  fromCache: boolean;
} {
  const entry = getModelCacheEntry(provider, nowMs);
  if (entry) {
    return {
      activeModel: entry.activeModel,
      cacheUpdatedAt: entry.updatedAt,
      availableModels: [...entry.rankedModelIds],
      fromCache: true,
    };
  }
  const adapter = getAiProviderAdapter(provider);
  return {
    activeModel: adapter.fallbackModel,
    cacheUpdatedAt: null,
    availableModels: [...adapter.staticFallbackModels],
    fromCache: false,
  };
}

function pickFirstAvailable(candidates: readonly string[], excluded: Set<string>): string | null {
  for (const id of candidates) {
    if (!excluded.has(id)) return id;
  }
  return null;
}

/**
 * Atualiza a lista oficial de modelos no provedor e armazena em cache por 24 horas.
 */
export async function refreshProviderModels(params: {
  provider: AiProvider;
  apiKey: string;
  nowMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<ProviderModelCacheEntry | null> {
  const adapter = getAiProviderAdapter(params.provider);
  const nowMs = params.nowMs ?? Date.now();
  const rawModels = await adapter.listModels(params.apiKey, params.fetchImpl);
  const ranked = rankChatModels(params.provider, rawModels);
  if (ranked.length === 0) return null;

  const rankedVision = rankVisionModels(params.provider, ranked);
  const rankedVisionModelIds = rankedVision.map((m) => m.id);

  const entry: ProviderModelCacheEntry = {
    provider: params.provider,
    models: ranked,
    rankedModelIds: ranked.map((m) => m.id),
    activeModel: ranked[0].id,
    rankedVisionModelIds,
    activeVisionModel: rankedVisionModelIds[0] ?? null,
    updatedAt: new Date(nowMs).toISOString(),
    expiresAtMs: nowMs + MODEL_CACHE_TTL_MS,
  };
  modelCache.set(params.provider, entry);
  return entry;
}

/**
 * Resolve o modelo ativo para o provedor:
 * - Respeita sobrescrita manual (`preferredModel`) se informada e não estiver em `excludeModels`.
 * - Caso contrário, consulta cache de 24h ou busca a lista oficial via `listModels`.
 * - Em falha de rede/API na listagem, usa fallback estático do adaptador.
 */
export async function resolveActiveModel(params: {
  provider: AiProvider;
  apiKey?: string | null;
  preferredModel?: string | null;
  forceRefresh?: boolean;
  excludeModels?: string[];
  nowMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<ResolvedModelResult> {
  const adapter = getAiProviderAdapter(params.provider);
  const nowMs = params.nowMs ?? Date.now();
  const excluded = new Set((params.excludeModels ?? []).map((m) => m.trim()).filter(Boolean));
  const cleanedPreferred = params.preferredModel?.trim() ?? '';
  const hasManualOverride =
    cleanedPreferred.length > 0 &&
    cleanedPreferred.toLowerCase() !== 'auto' &&
    !excluded.has(cleanedPreferred);

  let entry = params.forceRefresh ? null : getModelCacheEntry(params.provider, nowMs);
  let freshlyFetched = false;

  if (!entry && params.apiKey?.trim()) {
    try {
      entry = await refreshProviderModels({
        provider: params.provider,
        apiKey: params.apiKey.trim(),
        nowMs,
        fetchImpl: params.fetchImpl,
      });
      freshlyFetched = Boolean(entry);
    } catch {
      // Falha na descoberta dinâmica não derruba o fluxo — cai no fallback estático
      entry = null;
    }
  }

  const availableModels = entry?.rankedModelIds ?? [...adapter.staticFallbackModels];

  if (hasManualOverride) {
    return {
      model: cleanedPreferred,
      source: 'override',
      cacheUpdatedAt: entry?.updatedAt ?? null,
      availableModels,
    };
  }

  if (entry) {
    const picked = pickFirstAvailable(entry.rankedModelIds, excluded);
    if (picked) {
      return {
        model: picked,
        source: freshlyFetched ? 'fetched' : 'cache',
        cacheUpdatedAt: entry.updatedAt,
        availableModels: entry.rankedModelIds,
      };
    }
  }

  const staticPicked =
    pickFirstAvailable(adapter.staticFallbackModels, excluded) ?? adapter.fallbackModel;

  return {
    model: staticPicked,
    source: 'fallback',
    cacheUpdatedAt: entry?.updatedAt ?? null,
    availableModels,
  };
}

function isVisionCapableModelId(provider: AiProvider, modelId: string): boolean {
  const id = modelId.toLowerCase();
  if (provider === 'gemini') return /^gemini/i.test(id);
  if (provider === 'anthropic') return /^claude/i.test(id);
  if (provider === 'groq') {
    return /llama-4-scout|llama-4-maverick|vision|llava|pixtral|qwen.*vl|molmo/i.test(id);
  }
  // OpenRouter
  return /gemini-2|gemini-3|gpt-4o|gpt-4\.1|claude-3|claude-4|claude-sonnet|llama-4-(scout|maverick)|vision|qwen.*vl|pixtral/i.test(
    id,
  );
}

function scoreVisionModel(provider: AiProvider, model: AiModelInfo): number {
  const id = model.id.toLowerCase();
  if (provider === 'groq') {
    // Prioriza explicitamente llama-4-scout sobre modelos legados/descontinuados (ex.: maverick)
    if (id === 'meta-llama/llama-4-scout-17b-16e-instruct') return 1000;
    if (id.includes('llama-4-scout')) return 950;
    if (id.includes('qwen') && id.includes('vl')) return 820;
    if (id.includes('pixtral') || id.includes('llava') || id.includes('vision')) return 700;
    if (id.includes('llama-4-maverick')) return 200;
    return 400;
  }
  return scoreModel(provider, model);
}

export function rankVisionModels(provider: AiProvider, models: AiModelInfo[]): AiModelInfo[] {
  const visionOnly = filterActiveChatModels(models).filter((m) =>
    isVisionCapableModelId(provider, m.id),
  );
  return [...visionOnly].sort((a, b) => {
    const diff = scoreVisionModel(provider, b) - scoreVisionModel(provider, a);
    if (diff !== 0) return diff;
    const createdDiff = (b.createdAt ?? 0) - (a.createdAt ?? 0);
    if (createdDiff !== 0) return createdDiff;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Seleciona um modelo compatível com visão (imagem de compras/comprovantes)
 * para o provedor ativo:
 * - Respeita override explícito (`preferredModel` ou `GROQ_VISION_MODEL` no ambiente) se não excluído.
 * - Consulta o cache de 24h (`rankedVisionModelIds`) ou faz descoberta dinâmica via `/models`.
 * - Fallback seguro para `staticVisionFallbackModels` (ex.: `meta-llama/llama-4-scout-17b-16e-instruct`).
 */
export async function resolveVisionModel(params: {
  provider: AiProvider;
  apiKey?: string | null;
  preferredModel?: string | null;
  envVisionModel?: string | null;
  excludeModels?: string[];
  forceRefresh?: boolean;
  nowMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<ResolvedModelResult> {
  const adapter = getAiProviderAdapter(params.provider);
  const nowMs = params.nowMs ?? Date.now();
  const excluded = new Set((params.excludeModels ?? []).map((m) => m.trim()).filter(Boolean));

  const cleanedPreferred = params.preferredModel?.trim() ?? '';
  if (
    cleanedPreferred &&
    cleanedPreferred.toLowerCase() !== 'auto' &&
    !excluded.has(cleanedPreferred) &&
    isVisionCapableModelId(params.provider, cleanedPreferred)
  ) {
    return {
      model: cleanedPreferred,
      source: 'override',
      cacheUpdatedAt: getModelCacheEntry(params.provider, nowMs)?.updatedAt ?? null,
      availableModels: [...adapter.staticVisionFallbackModels],
    };
  }

  const envConfigured =
    params.envVisionModel !== undefined
      ? params.envVisionModel?.trim() ?? ''
      : params.provider === 'groq'
        ? (process.env.GROQ_VISION_MODEL?.trim() ?? '')
        : '';

  if (envConfigured && !excluded.has(envConfigured)) {
    return {
      model: envConfigured,
      source: 'override',
      cacheUpdatedAt: getModelCacheEntry(params.provider, nowMs)?.updatedAt ?? null,
      availableModels: [envConfigured, ...adapter.staticVisionFallbackModels],
    };
  }

  let entry = params.forceRefresh ? null : getModelCacheEntry(params.provider, nowMs);
  let freshlyFetched = false;

  if (!entry && params.apiKey?.trim()) {
    try {
      entry = await refreshProviderModels({
        provider: params.provider,
        apiKey: params.apiKey.trim(),
        nowMs,
        fetchImpl: params.fetchImpl,
      });
      freshlyFetched = Boolean(entry);
    } catch {
      entry = null;
    }
  }

  if (
    entry &&
    Array.isArray(entry.rankedVisionModelIds) &&
    entry.rankedVisionModelIds.length > 0
  ) {
    const picked = pickFirstAvailable(entry.rankedVisionModelIds, excluded);
    if (picked) {
      return {
        model: picked,
        source: freshlyFetched ? 'fetched' : 'cache',
        cacheUpdatedAt: entry.updatedAt,
        availableModels: [...entry.rankedVisionModelIds],
      };
    }
  }

  const staticPicked = pickFirstAvailable(adapter.staticVisionFallbackModels, excluded);
  if (staticPicked) {
    return {
      model: staticPicked,
      source: 'fallback',
      cacheUpdatedAt: entry?.updatedAt ?? null,
      availableModels: [...adapter.staticVisionFallbackModels],
    };
  }

  return {
    model: adapter.staticVisionFallbackModels[0] ?? adapter.fallbackModel,
    source: 'fallback',
    cacheUpdatedAt: entry?.updatedAt ?? null,
    availableModels: [...adapter.staticVisionFallbackModels],
  };
}
