import type { DashboardConfig } from '@/types/dashboard';
import type { FinanceYearData, MonthKey, MonthlyFinanceRecord } from '@/types/finance';
import type { PerformancePreferences } from '@/types/performance';
import type { RoutineWeekData } from '@/types/routine';
import type { AccountProfile } from '@/types/settings';

export const JSON_BACKUP_SCHEMA_VERSION = 1;
export const MAX_BACKUP_JSON_BYTES = 10 * 1024 * 1024; // 10 MB

export interface LifeOsJsonBackup {
  schemaVersion: number;
  app: 'lifin-os';
  exportedAt: string;
  data: {
    financeData: FinanceYearData;
    routineData: RoutineWeekData;
    performancePrefs?: PerformancePreferences;
    dashboardConfig?: DashboardConfig;
    accountProfile?: Partial<AccountProfile>;
  };
}

export type ParseBackupResult =
  | { ok: true; backup: LifeOsJsonBackup; summary: { monthsCount: number; goalsCount: number; habitsCount: number; weeklyTasksCount: number } }
  | { ok: false; error: string };

export function buildJsonBackup(payload: {
  financeData: FinanceYearData;
  routineData: RoutineWeekData;
  performancePrefs?: PerformancePreferences;
  dashboardConfig?: DashboardConfig;
  accountProfile?: Partial<AccountProfile>;
}): LifeOsJsonBackup {
  return {
    schemaVersion: JSON_BACKUP_SCHEMA_VERSION,
    app: 'lifin-os',
    exportedAt: new Date().toISOString(),
    data: {
      financeData: payload.financeData,
      routineData: payload.routineData,
      performancePrefs: payload.performancePrefs,
      dashboardConfig: payload.dashboardConfig,
      accountProfile: payload.accountProfile,
    },
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Valida esquema e integridade básica de um arquivo de backup `.json`.
 */
export function parseJsonBackup(rawText: string): ParseBackupResult {
  if (!rawText || typeof rawText !== 'string') {
    return { ok: false, error: 'Arquivo vazio ou ilegível.' };
  }
  if (rawText.length > MAX_BACKUP_JSON_BYTES) {
    return { ok: false, error: 'O arquivo de backup excede o limite de 10 MB.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'JSON inválido. Verifique se o arquivo não está corrompido.' };
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, error: 'Estrutura de backup inválida.' };
  }

  if (parsed.app !== 'lifin-os') {
    return { ok: false, error: 'Este arquivo não pertence ao formato de backup do LiFin OS.' };
  }

  if (
    typeof parsed.schemaVersion !== 'number' ||
    parsed.schemaVersion < 1 ||
    parsed.schemaVersion > JSON_BACKUP_SCHEMA_VERSION
  ) {
    return {
      ok: false,
      error: `Versão de esquema não suportada (${String(parsed.schemaVersion)}).`,
    };
  }

  const data = parsed.data;
  if (!isPlainObject(data)) {
    return { ok: false, error: 'Campo "data" ausente no backup.' };
  }

  const finance = data.financeData;
  const routine = data.routineData;
  if (
    !isPlainObject(finance) ||
    !isPlainObject(finance.months) ||
    !Array.isArray(finance.goals)
  ) {
    return { ok: false, error: 'Dados financeiros inválidos ou ausentes no backup.' };
  }

  if (
    !isPlainObject(routine) ||
    !Array.isArray(routine.weeklyTasks) ||
    !Array.isArray(routine.dailyTasks) ||
    !Array.isArray(routine.blocks)
  ) {
    return { ok: false, error: 'Dados de rotina inválidos ou ausentes no backup.' };
  }

  const typed = parsed as unknown as LifeOsJsonBackup;
  return {
    ok: true,
    backup: typed,
    summary: {
      monthsCount: Object.keys(typed.data.financeData.months).length,
      goalsCount: typed.data.financeData.goals.length,
      habitsCount: typed.data.routineData.dailyTasks.length,
      weeklyTasksCount: typed.data.routineData.weeklyTasks.length,
    },
  };
}

/**
 * Mescla dados de backup com o estado atual sem apagar lançamentos ou semanas existentes.
 */
export function mergeBackupData(
  current: { financeData: FinanceYearData; routineData: RoutineWeekData },
  backup: LifeOsJsonBackup,
): { financeData: FinanceYearData; routineData: RoutineWeekData } {
  const mergedMonths: Record<string, MonthlyFinanceRecord> = {
    ...current.financeData.months,
  };
  for (const [mKey, bRec] of Object.entries(backup.data.financeData.months)) {
    const existing = mergedMonths[mKey];
    if (!existing) {
      mergedMonths[mKey] = bRec;
      continue;
    }
    const existingIncIds = new Set(existing.incomes.map((i) => i.id));
    const existingExpIds = new Set(existing.expenses.map((e) => e.id));
    mergedMonths[mKey] = {
      ...existing,
      incomes: [
        ...existing.incomes,
        ...bRec.incomes.filter((i) => !existingIncIds.has(i.id)),
      ],
      expenses: [
        ...existing.expenses,
        ...bRec.expenses.filter((e) => !existingExpIds.has(e.id)),
      ],
    };
  }

  const existingGoalIds = new Set(current.financeData.goals.map((g) => g.id));
  const financeData: FinanceYearData = {
    ...current.financeData,
    months: mergedMonths as Record<MonthKey, MonthlyFinanceRecord>,
    goals: [
      ...current.financeData.goals,
      ...backup.data.financeData.goals.filter((g) => !existingGoalIds.has(g.id)),
    ],
  };

  const existingTaskIds = new Set(current.routineData.weeklyTasks.map((t) => t.id));
  const existingHabitIds = new Set(current.routineData.dailyTasks.map((h) => h.id));
  const existingBlockIds = new Set(current.routineData.blocks.map((b) => b.id));
  const existingMilestoneIds = new Set(
    (current.routineData.datedMilestones ?? []).map((m) => m.id),
  );

  const routineData: RoutineWeekData = {
    ...current.routineData,
    weeklyTasks: [
      ...current.routineData.weeklyTasks,
      ...backup.data.routineData.weeklyTasks.filter((t) => !existingTaskIds.has(t.id)),
    ],
    dailyTasks: [
      ...current.routineData.dailyTasks,
      ...backup.data.routineData.dailyTasks.filter((h) => !existingHabitIds.has(h.id)),
    ],
    blocks: [
      ...current.routineData.blocks,
      ...backup.data.routineData.blocks.filter((b) => !existingBlockIds.has(b.id)),
    ],
    datedMilestones: [
      ...(current.routineData.datedMilestones ?? []),
      ...(backup.data.routineData.datedMilestones ?? []).filter(
        (m) => !existingMilestoneIds.has(m.id),
      ),
    ],
    weekHistory: {
      ...(backup.data.routineData.weekHistory ?? {}),
      ...(current.routineData.weekHistory ?? {}),
    },
  };

  return { financeData, routineData };
}
