import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  SIGNED_OUT_SESSION,
  beginSignIn,
  buildSignInUrl,
  completeSignIn,
  getIntegrationGrants,
  sanitizeAuthSession,
} from './authProviders';
import { formatDateTimeBR } from './format';
import { DEFAULT_AUTH_SESSION } from '../types/settings';

describe('Login OAuth (sem senha própria)', () => {
  it('monta URL do Google com identidade obrigatória, PKCE e escopos escolhidos', () => {
    const url = new URL(
      buildSignInUrl('google', ['calendar'], { clientId: 'cid', redirectUri: 'http://x/cb', state: 's1', codeChallenge: 'cc' }),
    );
    const scope = url.searchParams.get('scope') ?? '';
    assert.match(scope, /^openid email profile /);
    assert.match(scope, /calendar\.events/);
    assert.doesNotMatch(scope, /gmail\.send/);
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  });

  it('Apple usa form_post, sem PKCE, apenas nome e e-mail', () => {
    const url = new URL(
      buildSignInUrl('apple', ['calendar'], { clientId: 'svc', redirectUri: 'http://x/cb', state: 's', codeChallenge: 'ignored', nonce: 'n' }),
    );
    assert.equal(url.host, 'appleid.apple.com');
    assert.equal(url.searchParams.get('response_mode'), 'form_post');
    assert.equal(url.searchParams.get('scope'), 'name email');
    assert.equal(url.searchParams.get('code_challenge'), null);
  });

  it('registra login pendente e conclui com state válido', () => {
    const pending = beginSignIn(SIGNED_OUT_SESSION, 'microsoft', ['email.send', 'inexistente'], 'st', new Date('2026-12-03T10:00:00Z'));
    assert.deepEqual(pending.pending?.requestedScopes, ['identity', 'email.send']);
    assert.equal(pending.isAuthenticated, false);

    const result = completeSignIn(pending, { state: 'st', email: ' Ana@Outlook.com ', grantedScopeIds: ['identity', 'email.send'] });
    assert.equal(result.ok, true);
    assert.equal(result.session.mode, 'oauth');
    assert.equal(result.session.provider, 'microsoft');
    assert.equal(result.session.email, 'ana@outlook.com');
    assert.equal(result.session.pending, undefined);
    assert.deepEqual(getIntegrationGrants('microsoft', result.session.grantedScopes ?? []), [
      { id: 'email', scopes: ['email.send'] },
    ]);
  });

  it('rejeita state diferente, negação e falta da identidade', () => {
    const pending = beginSignIn(SIGNED_OUT_SESSION, 'google', [], 'ok');
    assert.equal(completeSignIn(pending, { state: 'x', email: 'a@b.co', grantedScopeIds: ['identity'] }).ok, false);
    assert.equal(completeSignIn(pending, { state: 'ok', error: 'access_denied' }).ok, false);
    assert.equal(completeSignIn(pending, { state: 'ok', email: 'a@b.co', grantedScopeIds: [] }).ok, false);
    assert.equal(completeSignIn(pending, { state: 'ok', email: 'invalido', grantedScopeIds: ['identity'] }).ok, false);
  });

  it('descarta sessões do antigo login por e-mail/senha', () => {
    assert.equal(sanitizeAuthSession({ mode: 'email', email: 'a@b.co', isAuthenticated: true }).isAuthenticated, false);
    assert.equal(sanitizeAuthSession({ mode: 'oauth', email: 'a@b.co' }).mode, 'signed_out');
    assert.equal(sanitizeAuthSession(null), DEFAULT_AUTH_SESSION);
    const demo = sanitizeAuthSession({ mode: 'demo', email: 'demo@lifin.local', isAuthenticated: false });
    assert.equal(demo.isAuthenticated, true);
  });
});

describe('Formatação determinística (hidratação)', () => {
  it('formata data/hora com fuso fixo, independente do fuso do processo', () => {
    assert.equal(formatDateTimeBR('2026-12-03T13:05:00Z', 'America/Sao_Paulo'), '03/12/26, 10:05');
    assert.equal(formatDateTimeBR('2026-12-03T13:05:00Z', 'UTC'), '03/12/26, 13:05');
    assert.equal(formatDateTimeBR('lixo'), '—');
  });
});
