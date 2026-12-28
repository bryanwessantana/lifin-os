import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  DEFAULT_ANTHROPIC_MODEL,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_GROQ_MODEL,
  DEFAULT_OPENROUTER_MODEL,
  maskApiKey,
  requestAiSuggestions,
  resolveManagedServerConfig,
  serializeAiConfigResponse,
  validateAiConfigPost,
} from './server/aiConfig';
import {
  MODEL_CACHE_TTL_MS,
  filterActiveChatModels,
  getModelCacheEntry,
  invalidateModelCache,
  rankChatModels,
  resolveActiveModel,
} from './server/aiModelRegistry';
import {
  AI_PROVIDERS,
  detectProviderFromApiKey,
  getAiProviderAdapter,
  getAllAiProviderAdapters,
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
});
