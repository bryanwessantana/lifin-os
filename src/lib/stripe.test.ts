import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildLoginUrlWithPlanIntent,
  buildSettingsPlanCheckoutPath,
  hasActiveSubscriptionRecord,
  parsePlanCheckoutIntentFromParams,
  parsePlanCheckoutIntentFromPath,
} from './planCheckoutIntent';
import {
  buildStripeCheckoutLineItems,
  extractStripeSubscriptionSync,
  isStripeConfigured,
  mapStripeSubscriptionStatus,
  resolveConfiguredPlanPriceId,
  validateStripeCheckoutInput,
} from './server/stripe';

describe('Integração Stripe (stripe.ts)', () => {
  it('detecta configuração da STRIPE_SECRET_KEY com segurança', () => {
    assert.equal(isStripeConfigured(undefined), false);
    assert.equal(isStripeConfigured('   '), false);
    assert.equal(isStripeConfigured('sk_test_123'), true);
  });

  it('valida payload de checkout (planos prontos, alias complete e personalizado com dependências)', () => {
    const fullAlias = validateStripeCheckoutInput({
      planId: 'complete',
      billingCycle: 'annual',
      includeAiAddon: true,
    });
    assert.equal(fullAlias.ok, true);
    if (fullAlias.ok) {
      assert.equal(fullAlias.data.planTier, 'full');
      assert.equal(fullAlias.data.billingCycle, 'annual');
      assert.equal(fullAlias.data.includeAiAddon, true);
    }

    const customWithDep = validateStripeCheckoutInput({
      planId: 'custom',
      billingCycle: 'monthly',
      includeAiAddon: false,
      customFeatures: ['goals'],
    });
    assert.equal(customWithDep.ok, true);
    if (customWithDep.ok) {
      assert.deepEqual(customWithDep.data.customFeatures, ['finance', 'goals']);
    }

    const emptyCustom = validateStripeCheckoutInput({
      planId: 'custom',
      billingCycle: 'monthly',
      customFeatures: [],
    });
    assert.equal(emptyCustom.ok, false);

    const invalidPlan = validateStripeCheckoutInput({
      planId: 'enterprise',
      billingCycle: 'monthly',
    });
    assert.equal(invalidPlan.ok, false);
  });

  it('gera line_items dinâmicos em BRL ou usa STRIPE_PRICE_* quando configurado', () => {
    // Dinâmico: Apenas Finanças anual (R$ 239,04 = 23904 centavos) + Add-on IA anual (R$ 143,04 = 14304)
    const dynamicItems = buildStripeCheckoutLineItems(
      {
        planTier: 'finance',
        billingCycle: 'annual',
        includeAiAddon: true,
        customFeatures: [],
      },
      {},
    );
    assert.equal(dynamicItems.length, 2);
    assert.equal(dynamicItems[0].price_data?.currency, 'brl');
    assert.equal(dynamicItems[0].price_data?.unit_amount, 23904);
    assert.equal(dynamicItems[0].price_data?.recurring?.interval, 'year');
    assert.equal(dynamicItems[1].price_data?.unit_amount, 14304);

    // Com Price IDs de env
    const envItems = buildStripeCheckoutLineItems(
      {
        planTier: 'full',
        billingCycle: 'monthly',
        includeAiAddon: true,
        customFeatures: [],
      },
      {
        STRIPE_PRICE_FULL_MONTHLY: 'price_full_m',
        STRIPE_PRICE_AI_ADDON_MONTHLY: 'price_ai_m',
      },
    );
    assert.equal(envItems.length, 2);
    assert.equal(envItems[0].price, 'price_full_m');
    assert.equal(envItems[1].price, 'price_ai_m');

    // Personalizado: finance (14.90) + goals (5.90) = 20.80 (2080 centavos)
    const customItems = buildStripeCheckoutLineItems(
      {
        planTier: 'custom',
        billingCycle: 'monthly',
        includeAiAddon: false,
        customFeatures: ['finance', 'goals'],
      },
      {},
    );
    assert.equal(customItems.length, 1);
    assert.equal(customItems[0].price_data?.unit_amount, 2080);
  });

  it('normaliza eventos de assinatura Stripe (status, trialEndsAt, períodos e metadados)', () => {
    assert.equal(mapStripeSubscriptionStatus('trialing'), 'trialing');
    assert.equal(mapStripeSubscriptionStatus('active'), 'active');
    assert.equal(mapStripeSubscriptionStatus('past_due'), 'past_due');
    assert.equal(mapStripeSubscriptionStatus('unpaid'), 'past_due');
    assert.equal(mapStripeSubscriptionStatus('canceled'), 'canceled');
    assert.equal(mapStripeSubscriptionStatus('incomplete_expired'), 'incomplete');

    const synced = extractStripeSubscriptionSync(
      {
        id: 'sub_test_123',
        customer: 'cus_test_456',
        status: 'trialing',
        trial_end: 1799900000,
        cancel_at_period_end: false,
        metadata: {
          userId: '11111111-1111-4111-8111-111111111111',
          planTier: 'full',
          billingCycle: 'monthly',
          includeAiAddon: 'true',
          customFeatures: '',
        },
        items: {
          data: [
            {
              current_period_start: 1798690400,
              current_period_end: 1799900000,
              price: { unit_amount: 2990, recurring: { interval: 'month' } },
            },
            {
              price: { unit_amount: 1490, recurring: { interval: 'month' } },
            },
          ],
        },
      },
      null,
    );

    assert.equal(synced.userId, '11111111-1111-4111-8111-111111111111');
    assert.equal(synced.providerCustomerId, 'cus_test_456');
    assert.equal(synced.providerSubscriptionId, 'sub_test_123');
    assert.equal(synced.planTier, 'full');
    assert.equal(synced.billingCycle, 'monthly');
    assert.equal(synced.aiCopilotEnabled, true);
    assert.equal(synced.status, 'trialing');
    assert.equal(synced.priceBrl, '44.80');
    assert.equal(synced.trialEndsAt?.getTime(), 1799900000 * 1000);
    assert.equal(synced.currentPeriodEnd?.getTime(), 1799900000 * 1000);
  });

  it('preserva plano e ciclo em /login e /settings/plan?checkout=1 e distingue assinatura ativa de trial inicial', () => {
    assert.equal(
      buildLoginUrlWithPlanIntent({ planTier: 'routine', billingCycle: 'monthly' }),
      '/login?plan=rotina&billing=monthly',
    );
    assert.equal(
      buildLoginUrlWithPlanIntent({ planTier: 'finance', billingCycle: 'annual' }),
      '/login?plan=financas&billing=annual',
    );
    assert.equal(
      buildLoginUrlWithPlanIntent({ planTier: 'full', billingCycle: 'monthly' }),
      '/login?plan=completo&billing=monthly',
    );

    const parsedParams = parsePlanCheckoutIntentFromParams(
      new URLSearchParams('plan=completo&billing=annual&ai=1'),
    );
    assert.deepEqual(parsedParams, {
      planTier: 'full',
      billingCycle: 'annual',
      includeAiAddon: true,
    });

    const settingsPath = buildSettingsPlanCheckoutPath(parsedParams!);
    assert.equal(settingsPath, '/settings/plan?plan=completo&billing=annual&ai=1&checkout=1');
    assert.deepEqual(parsePlanCheckoutIntentFromPath(settingsPath), parsedParams);

    // Aceita slugs PT-BR também no validador de POST /api/stripe/checkout
    const ptPayload = validateStripeCheckoutInput({
      planId: 'financas',
      billingCycle: 'monthly',
    });
    assert.equal(ptPayload.ok, true);
    if (ptPayload.ok) {
      assert.equal(ptPayload.data.planTier, 'finance');
    }

    // Compatibilidade com nomes STRIPE_PRICE_* do .env.example
    assert.equal(
      resolveConfiguredPlanPriceId('routine', 'monthly', {
        STRIPE_PRICE_ROUTINE_MONTHLY: 'price_r_m',
      }),
      'price_r_m',
    );
    assert.equal(
      resolveConfiguredPlanPriceId('finance', 'annual', {
        STRIPE_PRICE_FINANCE_ANNUAL: 'price_f_a',
      }),
      'price_f_a',
    );
    assert.equal(
      resolveConfiguredPlanPriceId('full', 'monthly', {
        STRIPE_PRICE_FULL_MONTHLY: 'price_full_m',
      }),
      'price_full_m',
    );

    // Registro inicial padrão de conta nova NÃO bloqueia redirecionamento para Stripe Checkout
    assert.equal(
      hasActiveSubscriptionRecord({
        status: 'trialing',
        source: 'trial',
        providerSubscriptionId: null,
      }),
      false,
    );
    // Assinatura Stripe ativa/trialing real ou Beta ativa redireciona para /home
    assert.equal(
      hasActiveSubscriptionRecord({
        status: 'trialing',
        source: 'stripe',
        providerSubscriptionId: 'sub_123',
      }),
      true,
    );
    assert.equal(
      hasActiveSubscriptionRecord({
        status: 'active',
        source: 'beta_code',
        providerSubscriptionId: null,
      }),
      true,
    );
  });
});
