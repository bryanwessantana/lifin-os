import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getRouteTitleLocalized, normalizeLanguage, t } from './i18n';
import { validatePreferencesPatch } from './server/dataValidation';

describe('Idioma do sistema (PT-BR / EN) e Preferências estendidas', () => {
  it('traduz labels principais entre pt-BR e en com fallback seguro', () => {
    assert.equal(normalizeLanguage('en'), 'en');
    assert.equal(normalizeLanguage('pt-BR'), 'pt-BR');
    assert.equal(normalizeLanguage('fr'), 'pt-BR');

    assert.equal(t('pt-BR', 'nav.overview'), 'Visão Geral');
    assert.equal(t('en', 'nav.overview'), 'Overview');
    assert.equal(t('pt-BR', 'settings.tab.data'), 'Dados & Backup');
    assert.equal(t('en', 'settings.tab.data'), 'Data & Backup');
    assert.equal(t('en', 'settings.tab.ai'), 'AI & Automations');

    assert.deepEqual(getRouteTitleLocalized('/settings/ai', 'en'), {
      title: 'AI & Automations',
      section: 'Settings',
    });
    assert.deepEqual(getRouteTitleLocalized('/settings/data', 'pt-BR'), {
      title: 'Dados & Backup',
      section: 'Configurações',
    });
  });

  it('valida language e novas regras financeiras em PATCH /api/data/preferences', () => {
    const okLang = validatePreferencesPatch({ language: 'en' });
    assert.equal(okLang.ok, true);
    if (okLang.ok) {
      assert.equal(okLang.data.extraMeta?.language, 'en');
    }

    const okRules = validatePreferencesPatch({
      savingsRateTargetPercent: 25,
      variableSpendingCap: 1500,
      budgetRulePreset: '60-20-20',
      budgetNeedsPercent: 60,
      budgetWantsPercent: 20,
      budgetGoalsPercent: 20,
      dueAlertDays: 5,
      billingCycleDay: 5,
    });
    assert.equal(okRules.ok, true);
    if (okRules.ok) {
      assert.equal(okRules.data.extraMeta?.rules?.dueAlertDays, 5);
      assert.equal(okRules.data.extraMeta?.rules?.billingCycleDay, 5);
      assert.equal(okRules.data.extraMeta?.rules?.budgetRulePreset, '60-20-20');
    }

    assert.equal(validatePreferencesPatch({ language: 'es' }).ok, false);
    assert.equal(validatePreferencesPatch({ dueAlertDays: 99 }).ok, false);
    assert.equal(validatePreferencesPatch({ billingCycleDay: 32 }).ok, false);
  });
});
