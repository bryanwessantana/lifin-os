import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildIntegrationAuthorizeUrl,
  mapIntegrationScopesToProvider,
  mapProviderScopesToGrantedIds,
  serializeIntegrationConnection,
} from './server/integrationsHelper';

describe('Integrações OAuth 2.0 (Google / Microsoft) e Serialização Segura', () => {
  it('mapeia escopos mínimos e opcionais do Google para calendar, email e reminders', () => {
    const calMin = mapIntegrationScopesToProvider('calendar', 'google', []);
    assert.deepEqual(calMin.requestedScopeIds, ['calendar.read']);
    assert.ok(calMin.providerScopes.includes('https://www.googleapis.com/auth/calendar.readonly'));
    assert.ok(!calMin.providerScopes.includes('https://www.googleapis.com/auth/calendar.events'));

    const calFull = mapIntegrationScopesToProvider('calendar', 'google', ['calendar.write']);
    assert.deepEqual(calFull.requestedScopeIds, ['calendar.read', 'calendar.write']);
    assert.ok(calFull.providerScopes.includes('https://www.googleapis.com/auth/calendar.events'));

    const emailMin = mapIntegrationScopesToProvider('email', 'google', []);
    assert.deepEqual(emailMin.requestedScopeIds, ['email.send']);
    assert.ok(emailMin.providerScopes.includes('https://www.googleapis.com/auth/gmail.send'));
    assert.ok(!emailMin.providerScopes.includes('https://www.googleapis.com/auth/gmail.readonly'));

    const tasksFull = mapIntegrationScopesToProvider('reminders', 'google', ['tasks.write']);
    assert.deepEqual(tasksFull.requestedScopeIds, ['tasks.read', 'tasks.write']);
    assert.ok(tasksFull.providerScopes.includes('https://www.googleapis.com/auth/tasks.readonly'));
    assert.ok(tasksFull.providerScopes.includes('https://www.googleapis.com/auth/tasks'));
  });

  it('monta URL incremental do Google com access_type=offline, prompt=consent e PKCE S256', () => {
    const { providerScopes } = mapIntegrationScopesToProvider('calendar', 'google', ['calendar.write']);
    const url = new URL(
      buildIntegrationAuthorizeUrl({
        integrationId: 'calendar',
        providerId: 'google',
        clientId: 'google-cid',
        redirectUri: 'http://localhost:3000/api/oauth/callback/google',
        state: 'state-xyz',
        codeChallenge: 'challenge-123',
        providerScopes,
        loginHint: 'user@gmail.com',
      }),
    );

    assert.equal(url.host, 'accounts.google.com');
    assert.equal(url.searchParams.get('access_type'), 'offline');
    assert.equal(url.searchParams.get('prompt'), 'consent');
    assert.equal(url.searchParams.get('include_granted_scopes'), 'true');
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
    assert.equal(url.searchParams.get('login_hint'), 'user@gmail.com');
  });

  it('detecta concessão total e parcial de escopos no retorno do provedor', () => {
    const partial = mapProviderScopesToGrantedIds(
      'email',
      'google',
      ['openid', 'email', 'https://www.googleapis.com/auth/gmail.send'],
      ['email.send', 'email.read'],
    );
    assert.equal(partial.status, 'partial');
    assert.deepEqual(partial.grantedScopeIds, ['email.send']);

    const full = mapProviderScopesToGrantedIds(
      'reminders',
      'google',
      ['https://www.googleapis.com/auth/tasks'],
      ['tasks.read', 'tasks.write'],
    );
    assert.equal(full.status, 'connected');
    assert.deepEqual(full.grantedScopeIds, ['tasks.read', 'tasks.write']);
  });

  it('serializa resposta de GET /api/integrations sem vazar nenhum token ou metadado de cifra', () => {
    const dto = serializeIntegrationConnection({
      integrationId: 'calendar',
      providerId: 'google',
      status: 'connected',
      accountEmail: 'santt@gmail.com',
      requestedScopes: ['calendar.read', 'calendar.write'],
      grantedScopes: ['calendar.read', 'calendar.write'],
      connectedAt: new Date('2026-12-27T18:00:00Z'),
      expiresAt: new Date('2026-12-27T19:00:00Z'),
      lastError: null,
      accessTokenEnc: 'SUPER_SECRET_CIPHERTEXT',
      refreshTokenEnc: 'v1:iv:tag:SUPER_SECRET_REFRESH',
      encryptionIv: 'iv-123',
      encryptionAuthTag: 'tag-456',
      encryptionKeyVersion: 1,
    });

    const serialized = JSON.stringify(dto);
    assert.equal(dto.integrationId, 'calendar');
    assert.equal(dto.providerId, 'google');
    assert.equal(dto.status, 'connected');
    assert.equal(dto.accountEmail, 'santt@gmail.com');
    assert.equal(dto.connectedAt, '2026-12-27T18:00:00.000Z');
    assert.equal(dto.expiresAt, '2026-12-27T19:00:00.000Z');

    assert.doesNotMatch(serialized, /SUPER_SECRET/);
    assert.equal('accessTokenEnc' in dto, false);
    assert.equal('refreshTokenEnc' in dto, false);
    assert.equal('encryptionIv' in dto, false);
    assert.equal('encryptionAuthTag' in dto, false);
    assert.equal('encryptionKeyVersion' in dto, false);

    // Status 'revoked' no banco é exposto como 'disconnected' para a UI
    const revokedDto = serializeIntegrationConnection({
      integrationId: 'email',
      providerId: 'google',
      status: 'revoked',
      accountEmail: 'santt@gmail.com',
      requestedScopes: [],
      grantedScopes: [],
      connectedAt: null,
      expiresAt: null,
      lastError: null,
    });
    assert.equal(revokedDto.status, 'disconnected');
  });
});
