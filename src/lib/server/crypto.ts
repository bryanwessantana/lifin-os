import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/**
 * Helper server-only de criptografia autenticada (AES-256-GCM) com envelope versionado
 * para proteger tokens OAuth armazenados em `integration_connections`.
 *
 * Formato serializado: `v<keyVersion>:<iv_b64url>:<authTag_b64url>:<ciphertext_b64url>`
 */

const ALGORITHM = 'aes-256-gcm';
const KEY_BYTES = 32; // 256 bits
const IV_BYTES = 12; // 96 bits (recomendação NIST para GCM)
const AUTH_TAG_BYTES = 16; // 128 bits

export interface EncryptedSecretEnvelope {
  version: number;
  iv: string;
  authTag: string;
  ciphertext: string;
}

export interface EncryptSecretOptions {
  /** Chave explícita (32 bytes em Buffer, hex de 64 chars ou base64). Se omitida, usa `TOKEN_ENCRYPTION_KEY`. */
  key?: string | Buffer;
  /** Versão da chave gravada no envelope. Se omitida, usa `TOKEN_ENCRYPTION_KEY_VERSION` (padrão 1). */
  keyVersion?: number;
  /** Additional Authenticated Data opcional (ex.: `${userId}:${integrationId}`) para vincular contexto. */
  aad?: string;
}

export interface DecryptSecretOptions {
  /** Chave explícita única ou mapa de chaves por versão (para rotação sem downtime). */
  key?: string | Buffer;
  keysByVersion?: Record<number, string | Buffer>;
  /** Deve corresponder exatamente ao `aad` usado na criptografia. */
  aad?: string;
}

function assertServerRuntime(): void {
  if (typeof window !== 'undefined') {
    throw new Error('src/lib/server/crypto.ts só pode ser executado no servidor.');
  }
}

/**
 * Decodifica e valida uma chave AES-256 (32 bytes) a partir de Buffer, hex (64 chars) ou base64/base64url.
 */
export function parseEncryptionKey(rawKey: string | Buffer | undefined): Buffer {
  if (!rawKey) {
    throw new Error(
      'Chave de criptografia ausente. Configure TOKEN_ENCRYPTION_KEY (32 bytes em hex ou base64) no servidor.',
    );
  }

  let buf: Buffer;
  if (Buffer.isBuffer(rawKey)) {
    buf = rawKey;
  } else {
    const trimmed = rawKey.trim();
    if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
      buf = Buffer.from(trimmed, 'hex');
    } else {
      buf = Buffer.from(trimmed, 'base64');
    }
  }

  if (buf.length !== KEY_BYTES) {
    throw new Error(
      `TOKEN_ENCRYPTION_KEY inválida: esperados ${KEY_BYTES} bytes (256 bits), recebidos ${buf.length}.`,
    );
  }

  return buf;
}

function resolveKeyVersion(explicit?: number): number {
  const raw = explicit ?? Number(process.env.TOKEN_ENCRYPTION_KEY_VERSION ?? 1);
  if (!Number.isInteger(raw) || raw < 1 || raw > 32767) {
    throw new Error('Versão da chave de criptografia inválida (use inteiro >= 1).');
  }
  return raw;
}

function buildAad(version: number, aad?: string): Buffer {
  return Buffer.from(aad ? `lifin-os:v${version}:${aad}` : `lifin-os:v${version}`, 'utf8');
}

function resolveDecryptKey(version: number, options?: DecryptSecretOptions): Buffer {
  if (options?.keysByVersion && options.keysByVersion[version] !== undefined) {
    return parseEncryptionKey(options.keysByVersion[version]);
  }
  if (options?.key !== undefined) {
    return parseEncryptionKey(options.key);
  }
  const envVersion = resolveKeyVersion();
  if (version !== envVersion) {
    throw new Error(
      `Chave não encontrada para a versão v${version} do envelope (versão ativa: v${envVersion}).`,
    );
  }
  return parseEncryptionKey(process.env.TOKEN_ENCRYPTION_KEY);
}

/** Criptografa um segredo retornando o envelope estruturado (útil para colunas separadas no banco). */
export function encryptSecretEnvelope(
  plaintext: string,
  options?: EncryptSecretOptions,
): EncryptedSecretEnvelope {
  assertServerRuntime();
  if (typeof plaintext !== 'string') {
    throw new Error('O conteúdo a criptografar deve ser uma string.');
  }

  const version = resolveKeyVersion(options?.keyVersion);
  const key = parseEncryptionKey(options?.key ?? process.env.TOKEN_ENCRYPTION_KEY);
  const iv = randomBytes(IV_BYTES);

  const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_BYTES });
  cipher.setAAD(buildAad(version, options?.aad));

  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    version,
    iv: iv.toString('base64url'),
    authTag: authTag.toString('base64url'),
    ciphertext: encrypted.toString('base64url'),
  };
}

/** Descriptografa e autentica um envelope estruturado (falha se houver qualquer adulteração). */
export function decryptSecretEnvelope(
  envelope: EncryptedSecretEnvelope,
  options?: DecryptSecretOptions,
): string {
  assertServerRuntime();
  if (
    !envelope ||
    !Number.isInteger(envelope.version) ||
    envelope.version < 1 ||
    typeof envelope.iv !== 'string' ||
    typeof envelope.authTag !== 'string' ||
    typeof envelope.ciphertext !== 'string'
  ) {
    throw new Error('Envelope criptografado inválido.');
  }

  const key = resolveDecryptKey(envelope.version, options);
  const iv = Buffer.from(envelope.iv, 'base64url');
  const authTag = Buffer.from(envelope.authTag, 'base64url');
  const ciphertext = Buffer.from(envelope.ciphertext, 'base64url');

  if (iv.length !== IV_BYTES || authTag.length !== AUTH_TAG_BYTES) {
    throw new Error('Parâmetros IV/AuthTag do envelope inválidos.');
  }

  try {
    const decipher = createDecipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_BYTES });
    decipher.setAAD(buildAad(envelope.version, options?.aad));
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    throw new Error('Falha ao autenticar ou descriptografar o segredo (payload adulterado ou chave incorreta).');
  }
}

/**
 * Serializa o envelope criptografado em string versionada:
 * `v<version>:<iv>:<authTag>:<ciphertext>`
 */
export function encryptSecret(plaintext: string, options?: EncryptSecretOptions): string {
  const env = encryptSecretEnvelope(plaintext, options);
  return `v${env.version}:${env.iv}:${env.authTag}:${env.ciphertext}`;
}

/**
 * Valida o formato versionado, autentica a tag GCM e retorna o texto plano original.
 */
export function decryptSecret(payload: string, options?: DecryptSecretOptions): string {
  assertServerRuntime();
  if (typeof payload !== 'string') {
    throw new Error('Payload criptografado inválido.');
  }
  const parts = payload.split(':');
  if (parts.length !== 4 || !/^v\d+$/.test(parts[0])) {
    throw new Error('Formato de envelope criptografado inválido.');
  }

  const version = Number(parts[0].slice(1));
  return decryptSecretEnvelope(
    {
      version,
      iv: parts[1],
      authTag: parts[2],
      ciphertext: parts[3],
    },
    options,
  );
}
