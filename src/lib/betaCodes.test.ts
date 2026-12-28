import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  mapBetaPlanIdToTier,
  normalizeBetaCode,
  validateBetaInviteCode,
  type BetaInviteCodeRecord,
} from './betaCodes';
import { isLocalDemoAllowed } from './demoMode';

function makeCode(overrides: Partial<BetaInviteCodeRecord> = {}): BetaInviteCodeRecord {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    code: 'LIFIN-BETA-2026',
    planId: 'complete',
    includesAiAddon: true,
    maxUses: 5,
    usedCount: 1,
    expiresAt: '2027-01-01T00:00:00.000Z',
    isActive: true,
    ...overrides,
  };
}

describe('Códigos de convite / acesso Beta (betaCodes.ts)', () => {
  const now = new Date('2026-12-28T00:00:00.000Z');

  it('normaliza códigos de forma case-insensitive e rejeita formatos inválidos', () => {
    assert.equal(normalizeBetaCode('  lifin-beta-2026  '), 'LIFIN-BETA-2026');
    assert.equal(normalizeBetaCode('beta_vip_01'), 'BETA_VIP_01');
    assert.equal(normalizeBetaCode(''), null);
    assert.equal(normalizeBetaCode('ab'), null);
    assert.equal(normalizeBetaCode('BETA 2026'), null);
    assert.equal(normalizeBetaCode('BETA@2026'), null);
    assert.equal(normalizeBetaCode(null), null);
  });

  it('aceita código válido e mapeia planId "complete" para planTier "full" + IA', () => {
    const res = validateBetaInviteCode(makeCode(), now);
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.normalizedCode, 'LIFIN-BETA-2026');
      assert.equal(res.planTier, 'full');
      assert.equal(res.includesAiAddon, true);
    }

    // Sem data de expiração e com código em minúsculas no banco
    const noExpiry = validateBetaInviteCode(
      makeCode({ code: '  beta-founder  ', expiresAt: null, planId: 'finance', includesAiAddon: false }),
      now,
    );
    assert.equal(noExpiry.ok, true);
    if (noExpiry.ok) {
      assert.equal(noExpiry.normalizedCode, 'BETA-FOUNDER');
      assert.equal(noExpiry.planTier, 'finance');
      assert.equal(noExpiry.includesAiAddon, false);
    }

    assert.equal(mapBetaPlanIdToTier('complete'), 'full');
    assert.equal(mapBetaPlanIdToTier('routine'), 'routine');
  });

  it('rejeita código inexistente (404), inativo (409), expirado (409) e esgotado (409)', () => {
    const missing = validateBetaInviteCode(null, now);
    assert.equal(missing.ok, false);
    if (!missing.ok) {
      assert.equal(missing.status, 404);
      assert.equal(missing.error, 'code_not_found');
    }

    const inactive = validateBetaInviteCode(makeCode({ isActive: false }), now);
    assert.equal(inactive.ok, false);
    if (!inactive.ok) {
      assert.equal(inactive.status, 409);
      assert.equal(inactive.error, 'code_inactive');
    }

    const expired = validateBetaInviteCode(
      makeCode({ expiresAt: '2026-12-27T23:59:59.000Z' }),
      now,
    );
    assert.equal(expired.ok, false);
    if (!expired.ok) {
      assert.equal(expired.status, 409);
      assert.equal(expired.error, 'code_expired');
    }

    const exhausted = validateBetaInviteCode(
      makeCode({ maxUses: 3, usedCount: 3 }),
      now,
    );
    assert.equal(exhausted.ok, false);
    if (!exhausted.ok) {
      assert.equal(exhausted.status, 409);
      assert.equal(exhausted.error, 'code_exhausted');
    }
  });
});

describe('Bloqueio do Modo Local / Demo (demoMode.ts)', () => {
  it('bloqueia o modo local/demo por padrão quando NEXT_PUBLIC_ALLOW_LOCAL_DEMO está ausente', () => {
    assert.equal(isLocalDemoAllowed(undefined), false);
    assert.equal(isLocalDemoAllowed(''), false);
    assert.equal(isLocalDemoAllowed('false'), false);
    assert.equal(isLocalDemoAllowed('FALSE'), false);
  });

  it('permite o modo local/demo apenas quando NEXT_PUBLIC_ALLOW_LOCAL_DEMO="true"', () => {
    assert.equal(isLocalDemoAllowed('true'), true);
    assert.equal(isLocalDemoAllowed(' TRUE '), true);
  });
});
