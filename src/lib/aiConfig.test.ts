import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  DEFAULT_ANTHROPIC_MODEL,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_GROQ_MODEL,
  DEFAULT_OPENROUTER_MODEL,
  executeVisionChatWithFallback,
  maskApiKey,
  requestAiSuggestions,
  resolveManagedServerConfig,
  resolveVisionCapabilityStatus,
  serializeAiConfigResponse,
  validateAiConfigPost,
} from './server/aiConfig';
import {
  MODEL_CACHE_TTL_MS,
  filterActiveChatModels,
  getModelCacheEntry,
  invalidateModelCache,
  promoteFallbackVisionModelInCache,
  rankChatModels,
  resolveActiveModel,
  resolveVisionModel,
} from './server/aiModelRegistry';
import {
  AI_PROVIDERS,
  detectProviderFromApiKey,
  getAiProviderAdapter,
  getAllAiProviderAdapters,
  resolveVisionFallbackProviders,
  type AiModelInfo,
} from './server/aiProviders';

describe('Configuração da IA (agnóstica de provedor e BYOK AES-256-GCM)', () => {
  beforeEach(() => {
    invalidateModelCache();
  });

  it('mascara chaves de API de todos os provedores preservando apenas prefixo curto e últimos 4 caracteres', () => {
    assert.equal(maskApiKey('gsk_abc1234567890xyz1234'), 'gsk_••••1234');
    assert.equal(maskApiKey('AIzaSyAbc1234567890xyz5678'), 'AIza••••5678');
    assert.equal(maskApiKey('sk-ant-api03-abcdef12345678904321'), 'sk-ant-••••4321');
    assert.equal(maskApiKey('sk-or-v1-abc1234567890xyz9876'), 'sk-or-••••9876');
    assert.equal(maskApiKey('customkey_abcdef5678'), 'cust••••5678');
    assert.equal(maskApiKey('short'), '••••');
  });

  it('detecta provedor automaticamente pelo prefixo da API key e resolve config gerenciada apenas pela chave', () => {
    assert.equal(detectProviderFromApiKey('gsk_1234567890abcdef'), 'groq');
    assert.equal(detectProviderFromApiKey('AIzaSy1234567890abcdef'), 'gemini');
    assert.equal(detectProviderFromApiKey('sk-ant-api03-1234567890'), 'anthropic');
    assert.equal(detectProviderFromApiKey('sk-or-v1-1234567890'), 'openrouter');
    assert.equal(detectProviderFromApiKey('unknown_key_1234'), null);

    const onlyGemini = resolveManagedServerConfig({ GEMINI_API_KEY: 'AIzaSyTestKey1234567890' });
    assert.equal(onlyGemini?.provider, 'gemini');

    const onlyAnthropic = resolveManagedServerConfig({
      ANTHROPIC_API_KEY: 'sk-ant-api03-TestKey123456',
    });
    assert.equal(onlyAnthropic?.provider, 'anthropic');

    const genericKey = resolveManagedServerConfig({
      AI_API_KEY: 'sk-or-v1-GenericOpenRouterKey1234',
    });
    assert.equal(genericKey?.provider, 'openrouter');

    const explicitOverride = resolveManagedServerConfig({
      AI_PROVIDER: 'anthropic',
      GROQ_API_KEY: 'gsk_1234567890abcdef',
      ANTHROPIC_API_KEY: 'sk-ant-api03-TestKey123456',
    });
    assert.equal(explicitOverride?.provider, 'anthropic');
  });

  it('valida payload de POST /api/integrations/ai para Groq, Gemini, Anthropic e OpenRouter', () => {
    const managed = validateAiConfigPost({ mode: 'managed' });
    assert.equal(managed.ok, true);
    if (managed.ok && managed.data.mode === 'managed') {
      assert.equal(managed.data.modelOverride, null);
    }

    const byokGroq = validateAiConfigPost({
      mode: 'byok',
      provider: 'groq',
      apiKey: 'gsk_validKeyExample1234567890',
    });
    assert.equal(byokGroq.ok, true);
    if (byokGroq.ok && byokGroq.data.mode === 'byok') {
      assert.equal(byokGroq.data.provider, 'groq');
      assert.equal(byokGroq.data.model, DEFAULT_GROQ_MODEL);
      assert.equal(byokGroq.data.modelOverride, null);
      assert.equal(byokGroq.data.testConnection, true);
    }

    const byokGemini = validateAiConfigPost({
      mode: 'byok',
      provider: 'gemini',
      apiKey: 'AIzaSyValidKeyExample1234567890',
    });
    assert.equal(byokGemini.ok, true);
    if (byokGemini.ok && byokGemini.data.mode === 'byok') {
      assert.equal(byokGemini.data.provider, 'gemini');
      assert.equal(byokGemini.data.model, DEFAULT_GEMINI_MODEL);
    }

    const byokAnthropic = validateAiConfigPost({
      mode: 'byok',
      provider: 'anthropic',
      apiKey: 'sk-ant-api03-ValidKeyExample1234567890',
    });
    assert.equal(byokAnthropic.ok, true);
    if (byokAnthropic.ok && byokAnthropic.data.mode === 'byok') {
      assert.equal(byokAnthropic.data.provider, 'anthropic');
      assert.equal(byokAnthropic.data.model, DEFAULT_ANTHROPIC_MODEL);
    }

    const byokOr = validateAiConfigPost({
      mode: 'byok',
      provider: 'openrouter',
      apiKey: 'sk-or-v1-validKeyExample1234567890',
      model: 'google/gemini-2.5-flash',
    });
    assert.equal(byokOr.ok, true);
    if (byokOr.ok && byokOr.data.mode === 'byok') {
      assert.equal(byokOr.data.model, 'google/gemini-2.5-flash');
      assert.equal(byokOr.data.modelOverride, 'google/gemini-2.5-flash');
    }

    const byokOrDefault = validateAiConfigPost({
      mode: 'byok',
      provider: 'openrouter',
      apiKey: 'sk-or-v1-validKeyExample1234567890',
    });
    assert.equal(byokOrDefault.ok, true);
    if (byokOrDefault.ok && byokOrDefault.data.mode === 'byok') {
      assert.equal(byokOrDefault.data.model, DEFAULT_OPENROUTER_MODEL);
    }

    // Rejeições esperadas
    assert.equal(validateAiConfigPost({ mode: 'invalid' }).ok, false);
    assert.equal(validateAiConfigPost({ mode: 'byok', provider: 'groq', apiKey: '' }).ok, false);
    assert.equal(
      validateAiConfigPost({ mode: 'byok', provider: 'groq', apiKey: 'sk-or-wrongprefix123456' }).ok,
      false,
    );
    assert.equal(
      validateAiConfigPost({ mode: 'byok', provider: 'gemini', apiKey: 'gsk_wrongprefix123456' }).ok,
      false,
    );
    assert.equal(
      validateAiConfigPost({ mode: 'byok', provider: 'anthropic', apiKey: 'AIzaWrongPrefix123456' }).ok,
      false,
    );
    assert.equal(
      validateAiConfigPost({ mode: 'byok', provider: 'openrouter', apiKey: 'gsk_wrongprefix123456' })
        .ok,
      false,
    );
    assert.equal(
      validateAiConfigPost({ mode: 'byok', provider: 'groq', apiKey: 'gsk_with space 123456' }).ok,
      false,
    );
  });

  it('garante que GET /api/integrations/ai nunca vaze chave em texto puro e exponha activeModel e modelCacheUpdatedAt', () => {
    const rawSecret = 'gsk_SUPER_SECRET_RAW_KEY_9999';
    const dto = serializeAiConfigResponse({
      mode: 'byok',
      provider: 'groq',
      model: 'auto',
      activeModel: 'llama-3.3-70b-versatile',
      modelSelectionMode: 'auto',
      modelCacheUpdatedAt: new Date('2026-12-27T20:30:00Z'),
      hasByokConnection: true,
      keyMask: maskApiKey(rawSecret),
      managedConfigured: true,
      managedProvider: 'groq',
      updatedAt: new Date('2026-12-27T21:00:00Z'),
      // Mesmo se passados acidentalmente, nunca podem aparecer no DTO final
      apiKey: rawSecret,
      accessTokenEnc: 'ENCRYPTED_CIPHERTEXT_BLOB',
      refreshTokenEnc: 'ENCRYPTED_REFRESH_BLOB',
      encryptionIv: 'IV_12345',
      encryptionAuthTag: 'TAG_67890',
    });

    const json = JSON.stringify(dto);
    assert.equal(dto.mode, 'byok');
    assert.equal(dto.status, 'connected');
    assert.equal(dto.keyMask, 'gsk_••••9999');
    assert.equal(dto.activeModel, 'llama-3.3-70b-versatile');
    assert.equal(dto.modelSelectionMode, 'auto');
    assert.equal(dto.modelCacheUpdatedAt, '2026-12-27T20:30:00.000Z');
    assert.doesNotMatch(json, /SUPER_SECRET_RAW_KEY/);
    assert.doesNotMatch(json, /ENCRYPTED_CIPHERTEXT_BLOB/);
    assert.doesNotMatch(json, /IV_12345/);
    assert.doesNotMatch(json, /TAG_67890/);
    assert.equal('apiKey' in dto, false);
    assert.equal('accessTokenEnc' in dto, false);
    assert.equal('encryptionIv' in dto, false);
    assert.equal('encryptionAuthTag' in dto, false);

    // Em modo gerenciado, keyMask é sempre null e status reflete managedConfigured
    const managedOffline = serializeAiConfigResponse({
      mode: 'managed',
      provider: 'groq',
      model: 'auto',
      activeModel: DEFAULT_GROQ_MODEL,
      hasByokConnection: false,
      managedConfigured: false,
      managedProvider: null,
    });
    assert.equal(managedOffline.status, 'disconnected');
    assert.equal(managedOffline.keyMask, null);
  });
});

describe('Adaptadores Agnósticos de Provedores (aiProviders.ts)', () => {
  it('expõe interface unificada (listModels, verifyKey, chatJson) para os 4 provedores', () => {
    const adapters = getAllAiProviderAdapters();
    assert.deepEqual(
      adapters.map((a) => a.id),
      [...AI_PROVIDERS],
    );

    for (const adapter of adapters) {
      assert.equal(typeof adapter.listModels, 'function');
      assert.equal(typeof adapter.verifyKey, 'function');
      assert.equal(typeof adapter.chatJson, 'function');
      assert.equal(typeof adapter.validateKeyFormat, 'function');
      assert.ok(adapter.fallbackModel.length > 0);
      assert.ok(adapter.staticFallbackModels.length >= 2);
    }
  });

  it('normaliza listModels e chatJson corretamente para Gemini e Anthropic', async () => {
    const gemini = getAiProviderAdapter('gemini');
    const fakeGeminiFetch = (async (url: string, init?: RequestInit) => {
      if (String(url).includes(':generateContent')) {
        assert.equal((init?.headers as Record<string, string>)['x-goog-api-key'], 'AIzaSyTest1234567890');
        return new Response(
          JSON.stringify({
            modelVersion: 'gemini-2.5-flash',
            candidates: [{ content: { parts: [{ text: '{"proposals":[]}' }] } }],
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          models: [
            {
              name: 'models/gemini-2.5-flash',
              displayName: 'Gemini 2.5 Flash',
              supportedGenerationMethods: ['generateContent'],
            },
            {
              name: 'models/text-embedding-004',
              supportedGenerationMethods: ['embedContent'],
            },
          ],
        }),
        { status: 200 },
      );
    }) as typeof fetch;

    const geminiModels = await gemini.listModels('AIzaSyTest1234567890', fakeGeminiFetch);
    assert.equal(geminiModels[0].id, 'gemini-2.5-flash');
    const geminiChat = await gemini.chatJson({
      apiKey: 'AIzaSyTest1234567890',
      model: 'gemini-2.5-flash',
      systemPrompt: 'sys',
      userPrompt: 'usr',
      fetchImpl: fakeGeminiFetch,
    });
    assert.equal(geminiChat.content, '{"proposals":[]}');

    const anthropic = getAiProviderAdapter('anthropic');
    const fakeAnthropicFetch = (async (url: string, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string>;
      assert.equal(headers['x-api-key'], 'sk-ant-api03-Test123456');
      assert.equal(headers['anthropic-version'], '2023-06-01');
      if (String(url).includes('/v1/messages')) {
        return new Response(
          JSON.stringify({
            model: 'claude-sonnet-4-5-20250929',
            content: [{ type: 'text', text: '```json\n{"proposals":[]}\n```' }],
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          data: [{ id: 'claude-sonnet-4-5-20250929', display_name: 'Claude Sonnet 4.5' }],
        }),
        { status: 200 },
      );
    }) as typeof fetch;

    const anthropicModels = await anthropic.listModels('sk-ant-api03-Test123456', fakeAnthropicFetch);
    assert.equal(anthropicModels[0].id, 'claude-sonnet-4-5-20250929');
    const anthropicChat = await anthropic.chatJson({
      apiKey: 'sk-ant-api03-Test123456',
      model: 'claude-sonnet-4-5-20250929',
      systemPrompt: 'sys',
      userPrompt: 'usr',
      fetchImpl: fakeAnthropicFetch,
    });
    assert.match(anthropicChat.content, /proposals/);
  });
});

describe('Descoberta Dinâmica de Modelos, Cache 24h e Fallback Automático (aiModelRegistry.ts)', () => {
  beforeEach(() => {
    invalidateModelCache();
  });

  it('filtra modelos não-chat (whisper, tts, embedding, guard, imagem, inativos) e ranqueia o melhor ativo', () => {
    const groqRaw: AiModelInfo[] = [
      { id: 'whisper-large-v3', provider: 'groq', active: true },
      { id: 'whisper-large-v3-turbo', provider: 'groq', active: true },
      { id: 'playai-tts', provider: 'groq', active: true },
      { id: 'meta-llama/llama-guard-4-12b', provider: 'groq', active: true },
      { id: 'meta-llama/llama-prompt-guard-2-86m', provider: 'groq', active: true },
      { id: 'llama-3.1-70b-versatile', provider: 'groq', active: false },
      { id: 'llama-3.1-8b-instant', provider: 'groq', active: true },
      { id: 'llama-3.3-70b-versatile', provider: 'groq', active: true },
      { id: 'qwen/qwen3-32b', provider: 'groq', active: true },
    ];

    const filteredGroq = filterActiveChatModels(groqRaw);
    assert.deepEqual(
      filteredGroq.map((m) => m.id).sort(),
      ['llama-3.1-8b-instant', 'llama-3.3-70b-versatile', 'qwen/qwen3-32b'],
    );

    const rankedGroq = rankChatModels('groq', groqRaw);
    assert.equal(rankedGroq[0].id, 'llama-3.3-70b-versatile');
    assert.equal(rankedGroq[1].id, 'qwen/qwen3-32b');
    assert.equal(rankedGroq[2].id, 'llama-3.1-8b-instant');

    const geminiRaw: AiModelInfo[] = [
      { id: 'text-embedding-004', provider: 'gemini', supportedMethods: ['embedContent'] },
      { id: 'imagen-3.0-generate-002', provider: 'gemini', supportedMethods: ['predict'] },
      { id: 'gemini-2.5-flash-tts', provider: 'gemini', supportedMethods: ['generateContent'] },
      { id: 'gemini-2.0-flash', provider: 'gemini', supportedMethods: ['generateContent'] },
      { id: 'gemini-2.5-pro', provider: 'gemini', supportedMethods: ['generateContent'] },
      { id: 'gemini-2.5-flash', provider: 'gemini', supportedMethods: ['generateContent'] },
    ];

    const rankedGemini = rankChatModels('gemini', geminiRaw);
    assert.equal(rankedGemini[0].id, 'gemini-2.5-flash');
    assert.equal(rankedGemini[1].id, 'gemini-2.5-pro');
    assert.equal(rankedGemini[2].id, 'gemini-2.0-flash');
    assert.equal(rankedGemini.length, 3);

    const anthropicRaw: AiModelInfo[] = [
      { id: 'claude-3-5-haiku-20241022', provider: 'anthropic' },
      { id: 'claude-sonnet-4-20250514', provider: 'anthropic' },
      { id: 'claude-sonnet-4-5-20250929', provider: 'anthropic' },
    ];
    const rankedAnthropic = rankChatModels('anthropic', anthropicRaw);
    assert.equal(rankedAnthropic[0].id, 'claude-sonnet-4-5-20250929');
    assert.equal(rankedAnthropic[1].id, 'claude-sonnet-4-20250514');
  });

  it('mantém cache de 24h por provedor e renova somente após expirar ou invalidar', async () => {
    let listCalls = 0;
    const fakeFetch = (async () => {
      listCalls += 1;
      return new Response(
        JSON.stringify({
          data: [
            { id: 'whisper-large-v3', active: true },
            { id: 'llama-3.3-70b-versatile', active: true },
            { id: 'llama-3.1-8b-instant', active: true },
          ],
        }),
        { status: 200 },
      );
    }) as typeof fetch;

    const t0 = Date.parse('2026-12-27T12:00:00Z');
    const first = await resolveActiveModel({
      provider: 'groq',
      apiKey: 'gsk_cacheTestKey1234567890',
      nowMs: t0,
      fetchImpl: fakeFetch,
    });
    assert.equal(first.model, 'llama-3.3-70b-versatile');
    assert.equal(first.source, 'fetched');
    assert.equal(first.cacheUpdatedAt, '2026-12-27T12:00:00.000Z');
    assert.equal(listCalls, 1);

    // 12 horas depois -> reutiliza cache sem chamar a API
    const second = await resolveActiveModel({
      provider: 'groq',
      apiKey: 'gsk_cacheTestKey1234567890',
      nowMs: t0 + 12 * 60 * 60 * 1000,
      fetchImpl: fakeFetch,
    });
    assert.equal(second.model, 'llama-3.3-70b-versatile');
    assert.equal(second.source, 'cache');
    assert.equal(listCalls, 1);

    // Sobrescrita manual respeitada sem quebrar o cache
    const manual = await resolveActiveModel({
      provider: 'groq',
      apiKey: 'gsk_cacheTestKey1234567890',
      preferredModel: 'qwen/qwen3-32b',
      nowMs: t0 + 12 * 60 * 60 * 1000,
      fetchImpl: fakeFetch,
    });
    assert.equal(manual.model, 'qwen/qwen3-32b');
    assert.equal(manual.source, 'override');
    assert.equal(listCalls, 1);

    // 24 horas depois -> cache expira e consulta novamente
    const after24h = await resolveActiveModel({
      provider: 'groq',
      apiKey: 'gsk_cacheTestKey1234567890',
      nowMs: t0 + MODEL_CACHE_TTL_MS + 1,
      fetchImpl: fakeFetch,
    });
    assert.equal(after24h.source, 'fetched');
    assert.equal(listCalls, 2);
  });

  it('invalida o cache e faz fallback automático em caso de erro model_not_found / decommissioned', async () => {
    let listFetchCount = 0;
    const chatModelsTried: string[] = [];

    const fakeFetch = (async (url: string, init?: RequestInit) => {
      const target = String(url);
      if (target.endsWith('/models')) {
        listFetchCount += 1;
        if (listFetchCount === 1) {
          // Primeira listagem ainda trazia o modelo antigo no topo
          return new Response(
            JSON.stringify({
              data: [
                { id: 'llama-3.3-70b-versatile', active: true },
                { id: 'llama-3.1-8b-instant', active: true },
              ],
            }),
            { status: 200 },
          );
        }
        // Segunda listagem (após invalidação) já traz novo modelo ativo
        return new Response(
          JSON.stringify({
            data: [
              { id: 'qwen/qwen3-32b', active: true },
              { id: 'llama-3.1-8b-instant', active: true },
            ],
          }),
          { status: 200 },
        );
      }

      if (target.endsWith('/chat/completions')) {
        const parsedBody = JSON.parse(String(init?.body)) as { model: string };
        chatModelsTried.push(parsedBody.model);

        if (parsedBody.model === 'llama-3.3-70b-versatile') {
          return new Response(
            JSON.stringify({
              error: {
                code: 'model_decommissioned',
                message: 'The model `llama-3.3-70b-versatile` has been decommissioned.',
              },
            }),
            { status: 400 },
          );
        }

        return new Response(
          JSON.stringify({
            model: parsedBody.model,
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    proposals: [
                      {
                        title: 'Adicionar tarefa de revisão',
                        rationale: 'Sugestão via fallback',
                        impact: 'medio',
                        action: {
                          type: 'task.add',
                          title: 'Revisar orçamento',
                          category: 'PLANEJAMENTO',
                          targetCount: 1,
                          priority: 'ALTA',
                        },
                      },
                    ],
                  }),
                },
              },
            ],
          }),
          { status: 200 },
        );
      }

      return new Response('not found', { status: 404 });
    }) as typeof fetch;

    const result = await requestAiSuggestions({
      provider: 'groq',
      apiKey: 'gsk_fallbackTestKey1234567890',
      model: null,
      prompt: 'Sugira uma tarefa de planejamento',
      context: { allowedActionTypes: ['task.add'] },
      fetchImpl: fakeFetch,
    });

    assert.equal(listFetchCount, 2, 'deve invalidar o cache e rebuscar /models uma segunda vez');
    assert.deepEqual(chatModelsTried, ['llama-3.3-70b-versatile', 'qwen/qwen3-32b']);
    assert.equal(result.fallbackUsed, true);
    assert.equal(result.modelUsed, 'qwen/qwen3-32b');
    assert.equal(result.proposals.length, 1);
    assert.equal(getModelCacheEntry('groq')?.activeModel, 'qwen/qwen3-32b');
  });

  it('descobre dinamicamente modelos de visão da Groq priorizando llama-4-scout, suporta env override e promove fallback no cache', async () => {
    let listCalls = 0;
    const fakeFetch = (async () => {
      listCalls += 1;
      return new Response(
        JSON.stringify({
          data: [
            { id: 'llama-3.3-70b-versatile', active: true },
            { id: 'meta-llama/llama-4-maverick-17b-128e-instruct', active: true },
            { id: 'meta-llama/llama-4-scout-17b-16e-instruct', active: true },
            { id: 'whisper-large-v3-turbo', active: true },
          ],
        }),
        { status: 200 },
      );
    }) as typeof fetch;

    const t0 = Date.parse('2026-12-30T15:00:00Z');
    const resolved = await resolveVisionModel({
      provider: 'groq',
      apiKey: 'gsk_visionTestKey1234567890',
      envVisionModel: '',
      nowMs: t0,
      fetchImpl: fakeFetch,
    });
    assert.equal(resolved.model, 'meta-llama/llama-4-scout-17b-16e-instruct');
    assert.equal(resolved.source, 'fetched');
    assert.equal(listCalls, 1);
    assert.equal(
      getModelCacheEntry('groq', t0)?.activeVisionModel,
      'meta-llama/llama-4-scout-17b-16e-instruct',
    );

    // Override explícito via env (GROQ_VISION_MODEL)
    const fromEnv = await resolveVisionModel({
      provider: 'groq',
      apiKey: 'gsk_visionTestKey1234567890',
      envVisionModel: 'meta-llama/llama-4-scout-custom',
      nowMs: t0 + 1000,
      fetchImpl: fakeFetch,
    });
    assert.equal(fromEnv.model, 'meta-llama/llama-4-scout-custom');
    assert.equal(fromEnv.source, 'override');

    // Simula 404 do modelo principal e promoção do modelo alternativo no cache de 24h
    promoteFallbackVisionModelInCache(
      'groq',
      'meta-llama/llama-4-scout-17b-16e-instruct',
      'qwen/qwen2.5-vl-32b-instruct',
      t0 + 2000,
    );
    const afterPromotion = await resolveVisionModel({
      provider: 'groq',
      apiKey: 'gsk_visionTestKey1234567890',
      envVisionModel: '',
      nowMs: t0 + 3000,
      fetchImpl: fakeFetch,
    });
    assert.equal(afterPromotion.model, 'qwen/qwen2.5-vl-32b-instruct');
    assert.equal(afterPromotion.source, 'cache');
    assert.equal(listCalls, 1, 'deve reaproveitar o novo modelo de visão promovido no cache');
  });

  it('trata com segurança cache legado sem rankedVisionModelIds sem lançar TypeError', async () => {
    const t0 = Date.parse('2026-12-30T18:00:00Z');
    const globalRef = globalThis as typeof globalThis & {
      __lifinAiModelCache?: Map<string, Record<string, unknown>>;
    };
    globalRef.__lifinAiModelCache?.set('groq', {
      provider: 'groq',
      models: [
        { id: 'llama-3.3-70b-versatile', provider: 'groq', active: true },
        { id: 'meta-llama/llama-4-scout-17b-16e-instruct', provider: 'groq', active: true },
      ],
      rankedModelIds: ['llama-3.3-70b-versatile'],
      activeModel: 'llama-3.3-70b-versatile',
      updatedAt: new Date(t0).toISOString(),
      expiresAtMs: t0 + MODEL_CACHE_TTL_MS,
      // rankedVisionModelIds e activeVisionModel propositalmente ausentes (cache legado)
    });

    const normalized = getModelCacheEntry('groq', t0 + 1000);
    assert.ok(normalized);
    assert.deepEqual(normalized.rankedVisionModelIds, [
      'meta-llama/llama-4-scout-17b-16e-instruct',
    ]);

    const resolved = await resolveVisionModel({
      provider: 'groq',
      apiKey: 'gsk_legacyCacheTest123456',
      envVisionModel: '',
      nowMs: t0 + 2000,
    });
    assert.equal(resolved.model, 'meta-llama/llama-4-scout-17b-16e-instruct');
    assert.equal(resolved.source, 'cache');

    // Cache legado vazio (sem modelos de visão) cai no fallback estático sem erro
    globalRef.__lifinAiModelCache?.set('groq', {
      provider: 'groq',
      models: [{ id: 'llama-3.3-70b-versatile', provider: 'groq', active: true }],
      rankedModelIds: ['llama-3.3-70b-versatile'],
      activeModel: 'llama-3.3-70b-versatile',
      updatedAt: new Date(t0).toISOString(),
      expiresAtMs: t0 + MODEL_CACHE_TTL_MS,
    });
    const fallbackResolved = await resolveVisionModel({
      provider: 'groq',
      apiKey: 'gsk_legacyCacheTest123456',
      envVisionModel: '',
      nowMs: t0 + 3000,
    });
    assert.equal(fallbackResolved.model, 'meta-llama/llama-4-scout-17b-16e-instruct');
    assert.equal(fallbackResolved.source, 'fallback');
  });

  it('faz fallback automático entre provedores com visão (Gemini → OpenRouter → Claude) quando a Groq não tem visão', async () => {
    const ordered = resolveVisionFallbackProviders({
      excludeProviders: ['groq'],
      env: {
        GROQ_API_KEY: 'gsk_only_text_123456',
        ANTHROPIC_API_KEY: 'sk-ant-api03-claude123456',
        OPENROUTER_API_KEY: 'sk-or-v1-openrouter123456',
        GEMINI_API_KEY: 'AIzaSyGeminiKey123456',
      },
    });
    assert.deepEqual(
      ordered.map((c) => c.provider),
      ['gemini', 'openrouter', 'anthropic'],
    );

    const calledUrls: string[] = [];
    const fakeFetch = (async (url: string) => {
      const target = String(url);
      calledUrls.push(target);

      // Groq retorna apenas modelos de texto (nenhum de visão)
      if (target.includes('api.groq.com/openai/v1/models')) {
        return new Response(
          JSON.stringify({
            data: [{ id: 'llama-3.3-70b-versatile', active: true }],
          }),
          { status: 200 },
        );
      }

      // Gemini retorna lista e responde à imagem com sucesso
      if (target.includes('generativelanguage.googleapis.com/v1beta/models?')) {
        return new Response(
          JSON.stringify({
            models: [
              {
                name: 'models/gemini-2.5-flash',
                supportedGenerationMethods: ['generateContent'],
              },
            ],
          }),
          { status: 200 },
        );
      }

      if (target.includes(':generateContent')) {
        return new Response(
          JSON.stringify({
            modelVersion: 'gemini-2.5-flash',
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        reply: 'Comprovante lido via Gemini.',
                        actions: [],
                        insights: [],
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 },
        );
      }

      return new Response(JSON.stringify({ error: { message: 'model not found' } }), {
        status: 404,
      });
    }) as typeof fetch;

    const outcome = await executeVisionChatWithFallback({
      primaryProvider: 'groq',
      primaryApiKey: 'gsk_only_text_123456',
      systemPrompt: 'sys',
      userPrompt: 'analise o recibo',
      image: { base64: 'AAAA', mimeType: 'image/jpeg' },
      env: {
        GROQ_API_KEY: 'gsk_only_text_123456',
        GEMINI_API_KEY: 'AIzaSyGeminiKey123456',
      },
      fetchImpl: fakeFetch,
    });

    assert.equal(outcome.ok, true);
    if (outcome.ok) {
      assert.equal(outcome.provider, 'gemini');
      assert.equal(outcome.model, 'gemini-2.5-flash');
      assert.equal(outcome.fallbackUsed, true);
      assert.equal(outcome.fallbackFromProvider, 'groq');
    }
    // Confirma que a Groq manteve seu modelo de texto intacto no cache
    assert.equal(getModelCacheEntry('groq')?.activeModel, 'llama-3.3-70b-versatile');

    // Quando nenhum provedor com visão está configurado e a Groq retorna 404, retorna ok: false limpo
    invalidateModelCache();
    const noVisionFetch = (async (url: string) => {
      if (String(url).includes('/models')) {
        return new Response(
          JSON.stringify({ data: [{ id: 'llama-3.3-70b-versatile', active: true }] }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          error: {
            code: 'model_not_found',
            message: 'The model meta-llama/llama-4-scout-17b-16e-instruct does not exist',
          },
        }),
        { status: 404 },
      );
    }) as typeof fetch;

    const failed = await executeVisionChatWithFallback({
      primaryProvider: 'groq',
      primaryApiKey: 'gsk_only_text_123456',
      systemPrompt: 'sys',
      userPrompt: 'analise o recibo',
      image: { base64: 'AAAA', mimeType: 'image/jpeg' },
      env: { GROQ_API_KEY: 'gsk_only_text_123456' },
      fetchImpl: noVisionFetch,
    });

    assert.equal(failed.ok, false);
    if (!failed.ok) {
      assert.deepEqual(failed.triedProviders, ['groq']);
      assert.match(failed.lastError, /404|does not exist/i);
    }
  });

  it('resolveVisionCapabilityStatus reporta supportsVision com exatidão para Groq, fallbacks e provedores nativos', () => {
    invalidateModelCache();

    // Groq sem modelo de visão no cache e sem chaves de fallback -> false
    const groqOnlyNoVision = resolveVisionCapabilityStatus({
      activeProvider: 'groq',
      activeConfigured: true,
      env: { GROQ_API_KEY: 'gsk_text_only_123456' },
    });
    assert.equal(groqOnlyNoVision.supportsVision, false);
    assert.equal(groqOnlyNoVision.visionProviderLabel, null);

    // Groq sem visão, mas com Gemini configurado no env -> true via Google Gemini
    const groqWithGeminiFallback = resolveVisionCapabilityStatus({
      activeProvider: 'groq',
      activeConfigured: true,
      env: {
        GROQ_API_KEY: 'gsk_text_only_123456',
        GEMINI_API_KEY: 'AIzaSyFallbackVision123456',
      },
    });
    assert.equal(groqWithGeminiFallback.supportsVision, true);
    assert.equal(groqWithGeminiFallback.visionProviderLabel, 'Google Gemini');

    // Provedor ativo Anthropic Claude -> true nativamente
    const claudeActive = resolveVisionCapabilityStatus({
      activeProvider: 'anthropic',
      activeConfigured: true,
      env: {},
    });
    assert.equal(claudeActive.supportsVision, true);
    assert.equal(claudeActive.visionProviderLabel, 'Claude (Anthropic)');
  });
});
