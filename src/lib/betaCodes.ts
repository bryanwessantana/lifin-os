import type { PlanTier } from './plans';

const BETA_CODE_RE = /^[A-Z0-9_-]{3,64}$/;

export interface BetaInviteCodeRecord {
  id: string;
  code: string;
  planId: string;
  includesAiAddon: boolean;
  maxUses: number;
  usedCount: number;
  expiresAt: Date | string | null;
  isActive: boolean;
}

export type BetaCodeErrorCode =
  | 'invalid_code'
  | 'code_not_found'
  | 'code_inactive'
  | 'code_expired'
  | 'code_exhausted';

export type BetaCodeValidationResult =
  | {
      ok: true;
      normalizedCode: string;
      planTier: PlanTier;
      includesAiAddon: boolean;
    }
  | {
      ok: false;
      status: 400 | 404 | 409;
      error: BetaCodeErrorCode;
      message: string;
    };

/** Normaliza o código digitado (`trim().toUpperCase()`) e valida o formato permitido. */
export function normalizeBetaCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim().toUpperCase();
  if (!BETA_CODE_RE.test(normalized)) return null;
  return normalized;
}

/** Mapeia `plan_id` salvo em `beta_invite_codes` (ex.: `'complete'`) para o enum `PlanTier`. */
export function mapBetaPlanIdToTier(planId: string): PlanTier {
  const clean = planId.trim().toLowerCase();
  if (clean === 'complete' || clean === 'completo' || clean === 'full') return 'full';
  if (clean === 'finance' || clean === 'financas') return 'finance';
  if (clean === 'routine' || clean === 'rotina') return 'routine';
  if (clean === 'custom' || clean === 'personalizado') return 'custom';
  return 'full';
}

/** Valida se um registro de `beta_invite_codes` pode ser resgatado no instante `now`. */
export function validateBetaInviteCode(
  record: BetaInviteCodeRecord | null | undefined,
  now: Date = new Date(),
): BetaCodeValidationResult {
  if (!record) {
    return {
      ok: false,
      status: 404,
      error: 'code_not_found',
      message: 'Código de convite não encontrado. Verifique se digitou corretamente.',
    };
  }

  const normalizedCode = normalizeBetaCode(record.code);
  if (!normalizedCode) {
    return {
      ok: false,
      status: 400,
      error: 'invalid_code',
      message: 'Formato de código de convite inválido.',
    };
  }

  if (!record.isActive) {
    return {
      ok: false,
      status: 409,
      error: 'code_inactive',
      message: 'Este código de convite está inativo.',
    };
  }

  if (record.expiresAt !== null && record.expiresAt !== undefined) {
    const expDate = record.expiresAt instanceof Date ? record.expiresAt : new Date(record.expiresAt);
    if (!Number.isNaN(expDate.getTime()) && expDate.getTime() <= now.getTime()) {
      return {
        ok: false,
        status: 409,
        error: 'code_expired',
        message: 'Este código de convite expirou.',
      };
    }
  }

  if (record.maxUses <= 0 || record.usedCount >= record.maxUses) {
    return {
      ok: false,
      status: 409,
      error: 'code_exhausted',
      message: 'Este código de convite já atingiu o limite máximo de usos.',
    };
  }

  return {
    ok: true,
    normalizedCode,
    planTier: mapBetaPlanIdToTier(record.planId),
    includesAiAddon: Boolean(record.includesAiAddon),
  };
}
