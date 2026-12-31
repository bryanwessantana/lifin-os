import { getCurrentMonthKey } from '@/lib/dateUtils';
import { buildJsonBackup, type LifeOsJsonBackup } from '@/lib/jsonBackup';
import type { HydratedLifeOsState } from '@/lib/server/bootstrapMapper';
import {
  getNamespacedKey,
  loadAccountProfile,
  loadDashboardConfig,
  loadFinanceData,
  loadPerformancePrefs,
  loadRoutineData,
} from '@/lib/storage';
import type { AuthProviderId } from '@/types/settings';

export interface ServerSessionResponse {
  authenticated: boolean;
  authProvider?: AuthProviderId;
  expiresAt?: string;
  user?: {
    id: string;
    email: string;
    displayName: string;
    avatarInitials: string;
    avatarUrl: string | null;
    isPrivateRelayEmail: boolean;
  };
}

export interface BootstrapApiResponse {
  user: NonNullable<ServerSessionResponse['user']>;
  authProvider: AuthProviderId;
  expiresAt: string;
  hydrated: HydratedLifeOsState;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuidString(id: string): boolean {
  return UUID_RE.test(id);
}

/** Gera UUID v4 compatível com colunas `uuid` do PostgreSQL. */
export function makeCloudUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export async function fetchServerSession(): Promise<ServerSessionResponse> {
  try {
    const res = await fetch('/api/auth/session', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (!res.ok) return { authenticated: false };
    return (await res.json()) as ServerSessionResponse;
  } catch {
    return { authenticated: false };
  }
}

export async function fetchBootstrapSnapshot(): Promise<BootstrapApiResponse> {
  const res = await fetch('/api/data/bootstrap', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
  });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new Error(errBody?.message || `Falha ao carregar dados da conta (${res.status}).`);
  }
  return (await res.json()) as BootstrapApiResponse;
}

export async function syncApiRequest<T = unknown>(
  url: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  body?: unknown,
): Promise<T> {
  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const errBody = (await res.json().catch(() => null)) as { message?: string; error?: string } | null;
    throw new Error(errBody?.message || errBody?.error || `Erro HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export interface DetectedLocalMigrationData {
  namespace: string;
  label: string;
  backup: LifeOsJsonBackup;
  counts: {
    monthsWithData: number;
    transactions: number;
    goals: number;
    habits: number;
    weeklyTasks: number;
    blocks: number;
  };
}

/**
 * Inspeciona o `localStorage` em busca de dados locais (demo ou namespace de e-mail)
 * elegíveis para migração via `POST /api/migration/import-backup`.
 */
export function inspectLocalDataForMigration(
  userEmail?: string,
): DetectedLocalMigrationData | null {
  if (typeof window === 'undefined') return null;

  const candidates: Array<{ ns: string; label: string }> = [];
  if (userEmail) {
    const emailNs = userEmail.trim().toLowerCase().replace(/[^a-z0-9@._-]/g, '_');
    if (emailNs && emailNs !== 'demo') {
      candidates.push({ ns: emailNs, label: `Dados locais (${userEmail})` });
    }
  }
  candidates.push({ ns: 'demo', label: 'Modo Local / Demo' });

  for (const { ns, label } of candidates) {
    try {
      const hasAnyKey =
        window.localStorage.getItem(getNamespacedKey('finance', ns)) !== null ||
        window.localStorage.getItem(getNamespacedKey('routine', ns)) !== null;
      if (!hasAnyKey) continue;

      const profile = loadAccountProfile(ns);
      const tz = profile.timezone || 'America/Sao_Paulo';
      const year = Number(getCurrentMonthKey(tz).split('-')[0]) || 2026;
      const financeData = loadFinanceData(ns, year);
      const routineData = loadRoutineData(ns);
      const performancePrefs = loadPerformancePrefs(ns);
      const dashboardConfig = loadDashboardConfig(ns);

      let monthsWithData = 0;
      let txCount = 0;
      for (const rec of Object.values(financeData.months)) {
        const count = rec.incomes.length + rec.expenses.length;
        if (count > 0) {
          monthsWithData += 1;
          txCount += count;
        }
      }

      const totalItems =
        txCount +
        financeData.goals.length +
        routineData.dailyTasks.length +
        routineData.weeklyTasks.length +
        routineData.blocks.length +
        (routineData.datedMilestones?.length ?? 0);

      if (totalItems === 0) continue;

      return {
        namespace: ns,
        label,
        backup: buildJsonBackup({
          financeData,
          routineData,
          performancePrefs,
          dashboardConfig,
          accountProfile: profile,
        }),
        counts: {
          monthsWithData,
          transactions: txCount,
          goals: financeData.goals.length,
          habits: routineData.dailyTasks.length,
          weeklyTasks: routineData.weeklyTasks.length,
          blocks: routineData.blocks.length,
        },
      };
    } catch {
      continue;
    }
  }

  return null;
}
