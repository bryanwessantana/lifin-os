import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { describe, it } from 'node:test';
import {
  decryptSecret,
  decryptSecretEnvelope,
  encryptSecret,
  encryptSecretEnvelope,
  parseEncryptionKey,
} from './server/crypto';

describe('Criptografia server-side (AES-256-GCM)', () => {
  const keyV1Hex = randomBytes(32).toString('hex');
  const keyV2Base64 = randomBytes(32).toString('base64');

  it('executa roundtrip encryptSecret / decryptSecret com IV único por chamada', () => {
    const token = 'ya29.a0AfB_byC-exemplo-oauth-refresh-token-áéíóú-123456';
    const enc1 = encryptSecret(token, { key: keyV1Hex, keyVersion: 1 });
    const enc2 = encryptSecret(token, { key: keyV1Hex, keyVersion: 1 });

    assert.match(enc1, /^v1:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+$/);
    assert.notEqual(enc1, enc2, 'IV aleatório deve produzir envelopes distintos');
    assert.equal(decryptSecret(enc1, { key: keyV1Hex }), token);
    assert.equal(decryptSecret(enc2, { key: keyV1Hex }), token);

    // Suporta também string vazia e chave em base64
    const emptyEnc = encryptSecret('', { key: keyV2Base64, keyVersion: 2 });
    assert.equal(decryptSecret(emptyEnc, { key: keyV2Base64 }), '');
  });

  it('rejeita payload adulterado (ciphertext, authTag, IV, versão, AAD ou chave incorreta)', () => {
    const encrypted = encryptSecret('secret-refresh-token', {
      key: keyV1Hex,
      keyVersion: 1,
      aad: 'user-1:calendar',
    });
    const [ver, iv, tag, cipher] = encrypted.split(':');

    // Adultera 1 byte do ciphertext
    const flippedCipher = `${cipher[0] === 'A' ? 'B' : 'A'}${cipher.slice(1)}`;
    assert.throws(
      () => decryptSecret(`${ver}:${iv}:${tag}:${flippedCipher}`, { key: keyV1Hex, aad: 'user-1:calendar' }),
      /Falha ao autenticar|adulterado/i,
    );

    // Adultera 1 byte do authTag
    const flippedTag = `${tag[0] === 'A' ? 'B' : 'A'}${tag.slice(1)}`;
    assert.throws(
      () => decryptSecret(`${ver}:${iv}:${flippedTag}:${cipher}`, { key: keyV1Hex, aad: 'user-1:calendar' }),
      /Falha ao autenticar|adulterado/i,
    );

    // Adultera versão no prefixo (protegida via AAD)
    assert.throws(
      () => decryptSecret(`v2:${iv}:${tag}:${cipher}`, { key: keyV1Hex, aad: 'user-1:calendar' }),
      /Falha ao autenticar|adulterado/i,
    );

    // AAD diferente (tentativa de reuso em outro usuário/integração)
    assert.throws(
      () => decryptSecret(encrypted, { key: keyV1Hex, aad: 'user-2:calendar' }),
      /Falha ao autenticar|adulterado/i,
    );

    // Chave incorreta
    assert.throws(
      () => decryptSecret(encrypted, { key: keyV2Base64, aad: 'user-1:calendar' }),
      /Falha ao autenticar|adulterado/i,
    );

    // Formato malformado
    assert.throws(
      () => decryptSecret('invalid-payload', { key: keyV1Hex }),
      /Formato de envelope/i,
    );
  });

  it('suporta rotação de chave por versão e envelope estruturado', () => {
    const envV1 = encryptSecretEnvelope('token-antigo', { key: keyV1Hex, keyVersion: 1 });
    const envV2 = encryptSecretEnvelope('token-novo', { key: keyV2Base64, keyVersion: 2 });

    const ring = { 1: keyV1Hex, 2: keyV2Base64 };
    assert.equal(decryptSecretEnvelope(envV1, { keysByVersion: ring }), 'token-antigo');
    assert.equal(decryptSecretEnvelope(envV2, { keysByVersion: ring }), 'token-novo');

    assert.throws(() => parseEncryptionKey('curta'), /32 bytes/);
    assert.throws(() => parseEncryptionKey(undefined), /ausente/);
  });
});
