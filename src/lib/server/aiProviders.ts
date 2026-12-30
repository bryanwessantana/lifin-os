import type { AiProviderId } from '@/types/settings';

export type AiProvider = AiProviderId;

export const AI_PROVIDERS: readonly AiProvider[] = [
  'groq',
  'gemini',
  'anthropic',
  'openrouter',
] as const;

/**
 * Ordem oficial de fallback entre provedores quando a requisição inclui imagem
 * e o provedor ativo (ex.: Groq) não possui modelo de visão disponível.
 */
export const VISION_FALLBACK_PROVIDER_ORDER: readonly AiProvider[] = [
  'gemini',
  'openrouter',
  'anthropic',
] as const;

export interface VisionFallbackProviderCandidate {
  provider: AiProvider;
  apiKey: string;
  source: 'byok' | 'env';
}

export interface AiModelInfo {
  id: string;
  provider: AiProvider;
  displayName?: string;
  ownedBy?: string;
  active?: boolean;
  createdAt?: number;
  contextWindow?: number;
  supportedMethods?: string[];
  modalities?: string[];
}

export interface ChatImageInput {
  base64: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
}

export interface ChatJsonParams {
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  image?: ChatImageInput;
  temperature?: number;
  fetchImpl?: typeof fetch;
}

export interface ChatJsonResult {
  content: string;
  modelUsed: string;
}

export type VerifyKeyResult = { ok: true } | { ok: false; error: string };

export interface AiProviderAdapter {
  readonly id: AiProvider;
  readonly label: string;
  readonly keyPrefixHint: string;
  readonly keyPlaceholder: string;
  readonly fallbackModel: string;
  readonly staticFallbackModels: readonly string[];
  readonly staticVisionFallbackModels: readonly string[];
  validateKeyFormat(apiKey: string): string | null;
  listModels(apiKey: string, fetchImpl?: typeof fetch): Promise<AiModelInfo[]>;
  verifyKey(apiKey: string, fetchImpl?: typeof fetch): Promise<VerifyKeyResult>;
  chatJson(params: ChatJsonParams): Promise<ChatJsonResult>;
}

const MODEL_NOT_FOUND_PATTERN =
  /model_not_found|model_decommissioned|decommissioned|deprecated|not_found_error|no longer supported|does not exist|invalid model|unknown model|not found for api version|is not supported for generatecontent|no endpoints found|not a valid model/i;

const VISION_UNSUPPORTED_PATTERN =
  /does not support image|images? (?:are|is) not supported|vision.*not supported|multimodal.*not supported|image_url.*not supported|unsupported.*image|content.*must be a string|cannot process image|no endpoints found that support image input/i;

export class AiProviderError extends Error {
  readonly status: number;
  readonly provider: AiProvider;
  readonly code: string;
  readonly isModelNotFound: boolean;
  readonly isVisionUnsupported: boolean;
  readonly isAuthError: boolean;
  readonly rawBody?: string;

  constructor(params: {
    provider: AiProvider;
    status: number;
    message: string;
    code?: string;
    isModelNotFound?: boolean;
    isVisionUnsupported?: boolean;
    rawBody?: string;
  }) {
    super(params.message);
    this.name = 'AiProviderError';
    this.provider = params.provider;
    this.status = params.status;
    this.code = params.code ?? `http_${params.status}`;
    this.isAuthError = params.status === 401 || params.status === 403;
    this.isModelNotFound =
      params.isModelNotFound ??
      isModelDecommissionedSignal(params.status, params.code, params.message, params.rawBody);
    this.isVisionUnsupported =
      params.isVisionUnsupported ??
      isVisionUnsupportedSignal(params.status, params.code, params.message, params.rawBody);
    this.rawBody = params.rawBody;
  }
}

export function isVisionUnsupportedSignal(
  status: number,
  code?: string,
  message?: string,
  rawBody?: string,
): boolean {
  if (status !== 400 && status !== 404 && status !== 422) return false;
  const combined = `${code ?? ''} ${message ?? ''} ${rawBody ?? ''}`;
  return VISION_UNSUPPORTED_PATTERN.test(combined);
}

export function isModelDecommissionedSignal(
  status: number,
  code?: string,
  message?: string,
  rawBody?: string,
): boolean {
  if (status === 404 || status === 410) return true;
  if (status !== 400 && status !== 422) return false;
  const combined = `${code ?? ''} ${message ?? ''} ${rawBody ?? ''}`;
  return MODEL_NOT_FOUND_PATTERN.test(combined);
}

export function isAiProvider(value: unknown): value is AiProvider {
  return (
    value === 'groq' ||
    value === 'gemini' ||
    value === 'anthropic' ||
    value === 'openrouter'
  );
}

/**
 * Detecta automaticamente o provedor pelo prefixo padrão da API Key.
 */
export function detectProviderFromApiKey(rawKey: string): AiProvider | null {
  const key = rawKey.trim();
  if (key.startsWith('gsk_')) return 'groq';
  if (key.startsWith('AIza')) return 'gemini';
  if (key.startsWith('sk-ant-')) return 'anthropic';
  if (key.startsWith('sk-or-')) return 'openrouter';
  return null;
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function readErrorDetails(res: Response): Promise<{
  code?: string;
  message?: string;
  rawBody: string;
}> {
  const rawBody = await res.text().catch(() => '');
  if (!rawBody) return { rawBody: '' };
  try {
    const parsed = JSON.parse(rawBody) as {
      error?: { code?: string; type?: string; message?: string; status?: string } | string;
      message?: string;
    };
    if (typeof parsed.error === 'string') {
      return { message: parsed.error, rawBody };
    }
    const errObj = parsed.error;
    return {
      code: errObj?.code ?? errObj?.type ?? errObj?.status,
      message: errObj?.message ?? parsed.message,
      rawBody,
    };
  } catch {
    return { message: rawBody.slice(0, 240), rawBody };
  }
}

function makeProviderError(
  provider: AiProvider,
  label: string,
  res: Response,
  details: { code?: string; message?: string; rawBody: string },
): AiProviderError {
  const msg = details.message
    ? `${label} (${res.status}): ${details.message}`
    : `${label} respondeu HTTP ${res.status}.`;
  return new AiProviderError({
    provider,
    status: res.status,
    code: details.code,
    message: msg,
    rawBody: details.rawBody,
  });
}

async function verifyViaHttp(params: {
  label: string;
  url: string;
  headers: Record<string, string>;
  fetchImpl: typeof fetch;
}): Promise<VerifyKeyResult> {
  try {
    const res = await fetchWithTimeout(
      params.fetchImpl,
      params.url,
      { method: 'GET', headers: params.headers },
      10_000,
    );
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          error: `Chave rejeitada por ${params.label} (${res.status}). Verifique se está ativa.`,
        };
      }
      return {
        ok: false,
        error: `${params.label} retornou erro ${res.status} ao validar a chave.`,
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: `Não foi possível contatar ${params.label} para testar a chave.`,
    };
  }
}

/* -------------------------------------------------------------------------- */
/* Groq Adapter                                                               */
/* -------------------------------------------------------------------------- */

const groqAdapter: AiProviderAdapter = {
  id: 'groq',
  label: 'Groq',
  keyPrefixHint: 'gsk_...',
  keyPlaceholder: 'gsk_••••••••••••••••••••••••',
  fallbackModel: 'llama-3.3-70b-versatile',
  staticFallbackModels: [
    'llama-3.3-70b-versatile',
    'llama-3.1-8b-instant',
    'qwen/qwen3-32b',
  ],
  staticVisionFallbackModels: [
    'meta-llama/llama-4-scout-17b-16e-instruct',
  ],

  validateKeyFormat(apiKey: string): string | null {
    if (!apiKey.startsWith('gsk_')) {
      return 'Chaves da Groq começam com o prefixo "gsk_". Verifique o provedor ou a chave.';
    }
    return null;
  },

  async listModels(apiKey: string, fetchImpl: typeof fetch = fetch): Promise<AiModelInfo[]> {
    const res = await fetchWithTimeout(
      fetchImpl,
      'https://api.groq.com/openai/v1/models',
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: 'application/json',
        },
      },
      10_000,
    );
    if (!res.ok) {
      throw makeProviderError('groq', this.label, res, await readErrorDetails(res));
    }
    const payload = (await res.json()) as {
      data?: Array<{
        id?: string;
        owned_by?: string;
        active?: boolean;
        created?: number;
        context_window?: number;
      }>;
    };
    return (payload.data ?? [])
      .filter((m): m is { id: string } & typeof m => typeof m.id === 'string' && m.id.length > 0)
      .map((m) => ({
        id: m.id,
        provider: 'groq',
        ownedBy: m.owned_by,
        active: m.active,
        createdAt: m.created,
        contextWindow: m.context_window,
      }));
  },

  async verifyKey(apiKey: string, fetchImpl: typeof fetch = fetch): Promise<VerifyKeyResult> {
    return verifyViaHttp({
      label: this.label,
      url: 'https://api.groq.com/openai/v1/models',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
      },
      fetchImpl,
    });
  },

  async chatJson(params: ChatJsonParams): Promise<ChatJsonResult> {
    const fetchImpl = params.fetchImpl ?? fetch;
    const userContent = params.image
      ? [
          { type: 'text', text: params.userPrompt },
          {
            type: 'image_url',
            image_url: {
              url: `data:${params.image.mimeType};base64,${params.image.base64}`,
            },
          },
        ]
      : params.userPrompt;

    const res = await fetchWithTimeout(
      fetchImpl,
      'https://api.groq.com/openai/v1/chat/completions',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${params.apiKey}`,
        },
        body: JSON.stringify({
          model: params.model,
          temperature: params.temperature ?? 0.2,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: params.systemPrompt },
            { role: 'user', content: userContent },
          ],
        }),
      },
      25_000,
    );
    if (!res.ok) {
      throw makeProviderError('groq', this.label, res, await readErrorDetails(res));
    }
    const data = (await res.json()) as {
      model?: string;
      choices?: Array<{ message?: { content?: string | null } }>;
    };
    return {
      content: data.choices?.[0]?.message?.content ?? '',
      modelUsed: data.model ?? params.model,
    };
  },
};

/* -------------------------------------------------------------------------- */
/* Google Gemini Adapter                                                      */
/* -------------------------------------------------------------------------- */

const geminiAdapter: AiProviderAdapter = {
  id: 'gemini',
  label: 'Google Gemini',
  keyPrefixHint: 'AIza...',
  keyPlaceholder: 'AIzaSy••••••••••••••••••••••',
  fallbackModel: 'gemini-2.5-flash',
  staticFallbackModels: [
    'gemini-2.5-flash',
    'gemini-2.5-pro',
    'gemini-2.0-flash',
  ],
  staticVisionFallbackModels: [
    'gemini-2.5-flash',
    'gemini-2.5-pro',
    'gemini-2.0-flash',
  ],

  validateKeyFormat(apiKey: string): string | null {
    if (!apiKey.startsWith('AIza')) {
      return 'Chaves do Google Gemini começam com "AIza". Verifique o provedor ou a chave.';
    }
    return null;
  },

  async listModels(apiKey: string, fetchImpl: typeof fetch = fetch): Promise<AiModelInfo[]> {
    const res = await fetchWithTimeout(
      fetchImpl,
      'https://generativelanguage.googleapis.com/v1beta/models?pageSize=100',
      {
        method: 'GET',
        headers: {
          'x-goog-api-key': apiKey,
          Accept: 'application/json',
        },
      },
      10_000,
    );
    if (!res.ok) {
      throw makeProviderError('gemini', this.label, res, await readErrorDetails(res));
    }
    const payload = (await res.json()) as {
      models?: Array<{
        name?: string;
        displayName?: string;
        inputTokenLimit?: number;
        supportedGenerationMethods?: string[];
      }>;
    };
    return (payload.models ?? [])
      .filter((m): m is { name: string } & typeof m => typeof m.name === 'string' && m.name.length > 0)
      .map((m) => ({
        id: m.name.replace(/^models\//, ''),
        provider: 'gemini',
        displayName: m.displayName,
        contextWindow: m.inputTokenLimit,
        supportedMethods: m.supportedGenerationMethods,
        active: true,
      }));
  },

  async verifyKey(apiKey: string, fetchImpl: typeof fetch = fetch): Promise<VerifyKeyResult> {
    return verifyViaHttp({
      label: this.label,
      url: 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1',
      headers: {
        'x-goog-api-key': apiKey,
        Accept: 'application/json',
      },
      fetchImpl,
    });
  },

  async chatJson(params: ChatJsonParams): Promise<ChatJsonResult> {
    const fetchImpl = params.fetchImpl ?? fetch;
    const normalizedModel = params.model.replace(/^models\//, '');
    const res = await fetchWithTimeout(
      fetchImpl,
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(normalizedModel)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': params.apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: params.systemPrompt }],
          },
          contents: [
            {
              role: 'user',
              parts: params.image
                ? [
                    { text: params.userPrompt },
                    {
                      inlineData: {
                        mimeType: params.image.mimeType,
                        data: params.image.base64,
                      },
                    },
                  ]
                : [{ text: params.userPrompt }],
            },
          ],
          generationConfig: {
            temperature: params.temperature ?? 0.2,
            responseMimeType: 'application/json',
          },
        }),
      },
      25_000,
    );
    if (!res.ok) {
      throw makeProviderError('gemini', this.label, res, await readErrorDetails(res));
    }
    const data = (await res.json()) as {
      modelVersion?: string;
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const parts = data.candidates?.[0]?.content?.parts ?? [];
    const content = parts.map((p) => p.text ?? '').join('');
    return {
      content,
      modelUsed: data.modelVersion ?? normalizedModel,
    };
  },
};

/* -------------------------------------------------------------------------- */
/* Anthropic (Claude) Adapter                                                 */
/* -------------------------------------------------------------------------- */

const ANTHROPIC_VERSION = '2023-06-01';

const anthropicAdapter: AiProviderAdapter = {
  id: 'anthropic',
  label: 'Claude (Anthropic)',
  keyPrefixHint: 'sk-ant-...',
  keyPlaceholder: 'sk-ant-api03-•••••••••••••••',
  fallbackModel: 'claude-sonnet-4-5',
  staticFallbackModels: [
    'claude-sonnet-4-5',
    'claude-sonnet-4-20250514',
    'claude-3-5-haiku-20241022',
  ],
  staticVisionFallbackModels: [
    'claude-sonnet-4-5',
    'claude-sonnet-4-20250514',
    'claude-3-5-haiku-20241022',
  ],

  validateKeyFormat(apiKey: string): string | null {
    if (!apiKey.startsWith('sk-ant-')) {
      return 'Chaves da Anthropic (Claude) começam com "sk-ant-". Verifique o provedor ou a chave.';
    }
    return null;
  },

  async listModels(apiKey: string, fetchImpl: typeof fetch = fetch): Promise<AiModelInfo[]> {
    const res = await fetchWithTimeout(
      fetchImpl,
      'https://api.anthropic.com/v1/models?limit=100',
      {
        method: 'GET',
        headers: {
          'x-api-key': apiKey,
          'anthropic-version': ANTHROPIC_VERSION,
          Accept: 'application/json',
        },
      },
      10_000,
    );
    if (!res.ok) {
      throw makeProviderError('anthropic', this.label, res, await readErrorDetails(res));
    }
    const payload = (await res.json()) as {
      data?: Array<{
        id?: string;
        display_name?: string;
        created_at?: string;
      }>;
    };
    return (payload.data ?? [])
      .filter((m): m is { id: string } & typeof m => typeof m.id === 'string' && m.id.length > 0)
      .map((m) => ({
        id: m.id,
        provider: 'anthropic',
        displayName: m.display_name,
        createdAt: m.created_at ? Date.parse(m.created_at) : undefined,
        active: true,
      }));
  },

  async verifyKey(apiKey: string, fetchImpl: typeof fetch = fetch): Promise<VerifyKeyResult> {
    return verifyViaHttp({
      label: this.label,
      url: 'https://api.anthropic.com/v1/models?limit=1',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': ANTHROPIC_VERSION,
        Accept: 'application/json',
      },
      fetchImpl,
    });
  },

  async chatJson(params: ChatJsonParams): Promise<ChatJsonResult> {
    const fetchImpl = params.fetchImpl ?? fetch;
    const res = await fetchWithTimeout(
      fetchImpl,
      'https://api.anthropic.com/v1/messages',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': params.apiKey,
          'anthropic-version': ANTHROPIC_VERSION,
        },
        body: JSON.stringify({
          model: params.model,
          max_tokens: 2048,
          temperature: params.temperature ?? 0.2,
          system: params.systemPrompt,
          messages: [
            {
              role: 'user',
              content: params.image
                ? [
                    {
                      type: 'image',
                      source: {
                        type: 'base64',
                        media_type: params.image.mimeType,
                        data: params.image.base64,
                      },
                    },
                    { type: 'text', text: params.userPrompt },
                  ]
                : params.userPrompt,
            },
          ],
        }),
      },
      25_000,
    );
    if (!res.ok) {
      throw makeProviderError('anthropic', this.label, res, await readErrorDetails(res));
    }
    const data = (await res.json()) as {
      model?: string;
      content?: Array<{ type?: string; text?: string }>;
    };
    const content = (data.content ?? [])
      .filter((b) => b.type === 'text' && typeof b.text === 'string')
      .map((b) => b.text ?? '')
      .join('');
    return {
      content,
      modelUsed: data.model ?? params.model,
    };
  },
};

/* -------------------------------------------------------------------------- */
/* OpenRouter Adapter                                                         */
/* -------------------------------------------------------------------------- */

const openRouterAdapter: AiProviderAdapter = {
  id: 'openrouter',
  label: 'OpenRouter',
  keyPrefixHint: 'sk-or-...',
  keyPlaceholder: 'sk-or-v1-••••••••••••••••••••',
  fallbackModel: 'openrouter/auto',
  staticFallbackModels: [
    'openrouter/auto',
    'google/gemini-2.5-flash',
    'meta-llama/llama-3.3-70b-instruct',
  ],
  staticVisionFallbackModels: [
    'google/gemini-2.5-flash',
    'openai/gpt-4o-mini',
    'anthropic/claude-sonnet-4-5',
  ],

  validateKeyFormat(apiKey: string): string | null {
    if (!apiKey.startsWith('sk-or-')) {
      return 'Chaves do OpenRouter começam com "sk-or-". Verifique o provedor ou a chave.';
    }
    return null;
  },

  async listModels(apiKey: string, fetchImpl: typeof fetch = fetch): Promise<AiModelInfo[]> {
    const res = await fetchWithTimeout(
      fetchImpl,
      'https://openrouter.ai/api/v1/models',
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: 'application/json',
        },
      },
      10_000,
    );
    if (!res.ok) {
      throw makeProviderError('openrouter', this.label, res, await readErrorDetails(res));
    }
    const payload = (await res.json()) as {
      data?: Array<{
        id?: string;
        name?: string;
        created?: number;
        context_length?: number;
        architecture?: {
          modality?: string;
          output_modalities?: string[];
        };
      }>;
    };
    return (payload.data ?? [])
      .filter((m): m is { id: string } & typeof m => typeof m.id === 'string' && m.id.length > 0)
      .map((m) => ({
        id: m.id,
        provider: 'openrouter',
        displayName: m.name,
        createdAt: m.created,
        contextWindow: m.context_length,
        modalities: m.architecture?.output_modalities,
        active: true,
      }));
  },

  async verifyKey(apiKey: string, fetchImpl: typeof fetch = fetch): Promise<VerifyKeyResult> {
    return verifyViaHttp({
      label: this.label,
      url: 'https://openrouter.ai/api/v1/auth/key',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
      },
      fetchImpl,
    });
  },

  async chatJson(params: ChatJsonParams): Promise<ChatJsonResult> {
    const fetchImpl = params.fetchImpl ?? fetch;
    const userContent = params.image
      ? [
          { type: 'text', text: params.userPrompt },
          {
            type: 'image_url',
            image_url: {
              url: `data:${params.image.mimeType};base64,${params.image.base64}`,
            },
          },
        ]
      : params.userPrompt;

    const res = await fetchWithTimeout(
      fetchImpl,
      'https://openrouter.ai/api/v1/chat/completions',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${params.apiKey}`,
          'HTTP-Referer': process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
          'X-Title': 'LiFin OS',
        },
        body: JSON.stringify({
          model: params.model,
          temperature: params.temperature ?? 0.2,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: params.systemPrompt },
            { role: 'user', content: userContent },
          ],
        }),
      },
      25_000,
    );
    if (!res.ok) {
      throw makeProviderError('openrouter', this.label, res, await readErrorDetails(res));
    }
    const data = (await res.json()) as {
      model?: string;
      choices?: Array<{ message?: { content?: string | null } }>;
    };
    return {
      content: data.choices?.[0]?.message?.content ?? '',
      modelUsed: data.model ?? params.model,
    };
  },
};

/* -------------------------------------------------------------------------- */
/* Registry of Adapters                                                       */
/* -------------------------------------------------------------------------- */

const ADAPTER_MAP: Record<AiProvider, AiProviderAdapter> = {
  groq: groqAdapter,
  gemini: geminiAdapter,
  anthropic: anthropicAdapter,
  openrouter: openRouterAdapter,
};

export function getAiProviderAdapter(provider: AiProvider): AiProviderAdapter {
  return ADAPTER_MAP[provider];
}

export function getAllAiProviderAdapters(): AiProviderAdapter[] {
  return AI_PROVIDERS.map((id) => ADAPTER_MAP[id]);
}

/**
 * Resolve provedores alternativos com suporte a visão na ordem
 * Google Gemini → OpenRouter → Anthropic Claude, combinando chaves BYOK e variáveis de ambiente.
 * Mantém o provedor primário intacto para texto/Whisper quando não suporta visão.
 */
export function resolveVisionFallbackProviders(params: {
  excludeProviders?: readonly AiProvider[];
  byokCandidates?: ReadonlyArray<{ provider: AiProvider; apiKey: string }>;
  env?: Record<string, string | undefined>;
}): VisionFallbackProviderCandidate[] {
  const excluded = new Set<AiProvider>(params.excludeProviders ?? []);
  const env = params.env ?? process.env;

  const envKeyByProvider: Record<AiProvider, string | undefined> = {
    groq: env.GROQ_API_KEY?.trim() || undefined,
    gemini: env.GEMINI_API_KEY?.trim() || env.GOOGLE_AI_API_KEY?.trim() || undefined,
    openrouter: env.OPENROUTER_API_KEY?.trim() || undefined,
    anthropic: env.ANTHROPIC_API_KEY?.trim() || undefined,
  };

  // Também considera AI_API_KEY genérica caso o prefixo identifique um provedor de visão
  const genericKey = env.AI_API_KEY?.trim();
  if (genericKey) {
    const detected = detectProviderFromApiKey(genericKey);
    if (detected && !envKeyByProvider[detected]) {
      envKeyByProvider[detected] = genericKey;
    }
  }

  const byokMap = new Map<AiProvider, string>();
  for (const item of params.byokCandidates ?? []) {
    const cleaned = item.apiKey?.trim();
    if (cleaned && !byokMap.has(item.provider)) {
      byokMap.set(item.provider, cleaned);
    }
  }

  const results: VisionFallbackProviderCandidate[] = [];
  for (const provider of VISION_FALLBACK_PROVIDER_ORDER) {
    if (excluded.has(provider)) continue;
    const byokKey = byokMap.get(provider);
    if (byokKey) {
      results.push({ provider, apiKey: byokKey, source: 'byok' });
      continue;
    }
    const envKey = envKeyByProvider[provider];
    if (envKey) {
      results.push({ provider, apiKey: envKey, source: 'env' });
    }
  }

  return results;
}
