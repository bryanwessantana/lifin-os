import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildEnterpriseContactEmail,
  validateEnterpriseContactInput,
} from './enterpriseContact';
import { validatePreferencesPatch } from './server/dataValidation';

describe('Enterprise contact & onboarding preferences', () => {
  it('validates enterprise contact payload and rejects invalid inputs', () => {
    const ok = validateEnterpriseContactInput({
      name: 'Maria Oliveira',
      email: 'MARIA@EMPRESA.COM.BR',
      company: 'Horizonte Tech LTDA',
      estimatedSeats: '26 a 50 assentos',
      message: 'Precisamos de 40 assentos com centros de custo por projeto.',
      planInterest: 'Enterprise',
    });
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.data.email, 'maria@empresa.com.br');
      assert.equal(ok.data.company, 'Horizonte Tech LTDA');
    }

    const badEmail = validateEnterpriseContactInput({
      name: 'Maria',
      email: 'invalido',
      company: 'Horizonte',
      estimatedSeats: '30',
      message: 'Mensagem com mais de dez caracteres.',
    });
    assert.equal(badEmail.ok, false);

    const shortMsg = validateEnterpriseContactInput({
      name: 'Maria',
      email: 'maria@empresa.com.br',
      company: 'Horizonte',
      estimatedSeats: '30',
      message: 'Oi',
    });
    assert.equal(shortMsg.ok, false);
  });

  it('escapes HTML safely when building enterprise notification email', () => {
    const mail = buildEnterpriseContactEmail({
      name: 'João <script>alert(1)</script>',
      email: 'joao@empresa.com.br',
      company: 'A & B Ltda',
      estimatedSeats: '51 a 100 assentos',
      message: 'Queremos <b>SSO</b> e onboarding.',
      planInterest: 'Enterprise',
    });
    assert.ok(mail.subject.includes('A & B Ltda'));
    assert.ok(!mail.html.includes('<script>'));
    assert.ok(mail.html.includes('&lt;script&gt;'));
    assert.ok(mail.html.includes('A &amp; B Ltda'));
  });

  it('accepts onboardingDismissed flag in PATCH /api/data/preferences validation', () => {
    const res = validatePreferencesPatch({ onboardingDismissed: true });
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.data.extraMeta?.rules?.onboardingDismissed, true);
    }
  });
});
