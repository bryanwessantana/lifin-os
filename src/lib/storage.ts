import {
  getCurrentMonthKey,
  getCurrentWeekStartDate,
  isValidIsoDate,
} from './dateUtils';
import {
  createEmptyFinanceYearData,
  createEmptyRoutineWeekData,
} from './emptyState';
import type { ExcelImportSummary } from './excelImporter';
import {
  DEFAULT_DASHBOARD_CONFIG,
  type DashboardConfig,
} from '../types/dashboard';
import type { FinanceYearData, MonthKey } from '../types/finance';
import {
  DEFAULT_PERFORMANCE_PREFS,
  type PerformancePreferences,
} from '../types/performance';
import {
  DEFAULT_PLAN_SUBSCRIPTION,
  sanitizePlanSubscription,
  type PlanSubscription,
} from './plans';
import type { RoutineWeekData } from '../types/routine';
import {
  DEFAULT_ACCOUNT_PROFILE,
  DEFAULT_AUTH_SESSION,
  DEFAULT_INTEGRATIONS_DRAFT,
  type AccountProfile,
  type AuthSession,
  type IntegrationsDraftConfig,
} from '../types/settings';

export const STORAGE_SCHEMA_VERSION = 2;

const AUTH_SESSION_KEY = 'lifin-os:auth:session:v1';

export interface StorageWriteResult {
  ok: boolean;
  error?: string;
}

interface VersionedEnvelope<T> {
  version: number;
  updatedAt: string;
  data: T;
}

export interface PreActionBackup {
  createdAt: string;
  reason: string;
  financeData: FinanceYearData;
  routineData: RoutineWeekData;
}

export interface PersistedUiDates {
  selectedMonthKey: MonthKey;
  weekStartDate: string;
}

export function getNamespaceFromSession(session?: AuthSession | null): string {
  if (session && session.mode === 'oauth' && session.email.trim()) {
    return session.email.trim().toLowerCase().replace(/[^a-z0-9@._-]/g, '_');
  }
  return 'demo';
}

export function readLocalStorageEntries(
  prefixes: string[] = ['lifin-os:'],
): Array<[string, string]> {
  if (typeof window === 'undefined') return [];
  const entries: Array<[string, string]> = [];
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key) continue;
      if (prefixes.length > 0 && !prefixes.some((p) => key.startsWith(p))) {
        continue;
      }
      const val = window.localStorage.getItem(key) ?? '';
      entries.push([key, val]);
    }
  } catch {
    // ignore
  }
  return entries;
}

export function getNamespacedKey(base: string, namespace = 'demo'): string {
  return `lifin-os:v2:ns:${namespace}:${base}`;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function isValidFinanceYearData(v: unknown): v is FinanceYearData {
  if (!isObject(v)) return false;
  return (
    typeof v.year === 'number' &&
    Array.isArray(v.fixedBills) &&
    isObject(v.months) &&
    Array.isArray(v.goals)
  );
}

export function isValidRoutineWeekData(v: unknown): v is RoutineWeekData {
  if (!isObject(v)) return false;
  return (
    typeof v.weekLabel === 'string' &&
    isObject(v.categories) &&
    Array.isArray(v.blocks) &&
    Array.isArray(v.weeklyTasks) &&
    Array.isArray(v.dailyTasks)
  );
}

function readVersioned<T>(
  key: string,
  validator: (v: unknown) => v is T,
  fallback: T,
  storage?: Storage,
): T {
  const store =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!store) return fallback;

  try {
    const raw = store.getItem(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);

    // Envelope v2
    if (
      isObject(parsed) &&
      typeof parsed.version === 'number' &&
      'data' in parsed
    ) {
      if (parsed.version <= STORAGE_SCHEMA_VERSION && validator(parsed.data)) {
        return parsed.data;
      }
      return fallback;
    }

    // Fallback legado (v1 sem envelope) se passar na validação
    if (validator(parsed)) {
      return parsed;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

function writeVersioned<T>(
  key: string,
  data: T,
  storage?: Storage,
): StorageWriteResult {
  const store =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!store) return { ok: true };

  try {
    const envelope: VersionedEnvelope<T> = {
      version: STORAGE_SCHEMA_VERSION,
      updatedAt: new Date().toISOString(),
      data,
    };
    store.setItem(key, JSON.stringify(envelope));
    return { ok: true };
  } catch (err) {
    const message =
      err instanceof Error && err.name === 'QuotaExceededError'
        ? 'Armazenamento local cheio (QuotaExceededError). Exporte ou limpe backups antigos.'
        : 'Não foi possível salvar no armazenamento local do navegador.';
    return { ok: false, error: message };
  }
}

// --- Auth Session (global) ---

export function loadAuthSession(): AuthSession {
  if (typeof window === 'undefined') return DEFAULT_AUTH_SESSION;
  try {
    const raw = window.localStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return DEFAULT_AUTH_SESSION;
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    return {
      ...DEFAULT_AUTH_SESSION,
      ...parsed,
    };
  } catch {
    return DEFAULT_AUTH_SESSION;
  }
}

export function saveAuthSession(session: AuthSession): StorageWriteResult {
  if (typeof window === 'undefined') return { ok: true };
  try {
    window.localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
    return { ok: true };
  } catch {
    return { ok: false, error: 'Falha ao salvar sessão local.' };
  }
}

export function resetAuthSession(): AuthSession {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(AUTH_SESSION_KEY);
  }
  return DEFAULT_AUTH_SESSION;
}

// --- Finance ---

export function loadFinanceData(
  namespace = 'demo',
  defaultYear = 2026,
  storage?: Storage,
): FinanceYearData {
  return readVersioned(
    getNamespacedKey('finance', namespace),
    isValidFinanceYearData,
    createEmptyFinanceYearData(defaultYear),
    storage,
  );
}

export function saveFinanceData(
  data: FinanceYearData,
  namespace = 'demo',
  storage?: Storage,
): StorageWriteResult {
  return writeVersioned(getNamespacedKey('finance', namespace), data, storage);
}

// --- Routine ---

export function loadRoutineData(
  namespace = 'demo',
  storage?: Storage,
): RoutineWeekData {
  return readVersioned(
    getNamespacedKey('routine', namespace),
    isValidRoutineWeekData,
    createEmptyRoutineWeekData(),
    storage,
  );
}

export function saveRoutineData(
  data: RoutineWeekData,
  namespace = 'demo',
  storage?: Storage,
): StorageWriteResult {
  return writeVersioned(getNamespacedKey('routine', namespace), data, storage);
}

// --- Lightweight Import Summary & Pre-Action Backup ---

export function loadLastImportSummary(
  namespace = 'demo',
  storage?: Storage,
): ExcelImportSummary | null {
  return readVersioned<ExcelImportSummary | null>(
    getNamespacedKey('import-summary', namespace),
    (v): v is ExcelImportSummary | null =>
      v === null || (isObject(v) && typeof v.fileName === 'string'),
    null,
    storage,
  );
}

export function saveLastImportSummary(
  summary: ExcelImportSummary | null,
  namespace = 'demo',
  storage?: Storage,
): StorageWriteResult {
  return writeVersioned(
    getNamespacedKey('import-summary', namespace),
    summary,
    storage,
  );
}

export function loadPreActionBackup(
  namespace = 'demo',
  storage?: Storage,
): PreActionBackup | null {
  return readVersioned<PreActionBackup | null>(
    getNamespacedKey('backup', namespace),
    (v): v is PreActionBackup | null =>
      v === null ||
      (isObject(v) &&
        isValidFinanceYearData(v.financeData) &&
        isValidRoutineWeekData(v.routineData)),
    null,
    storage,
  );
}

export function savePreActionBackup(
  backup: PreActionBackup,
  namespace = 'demo',
  storage?: Storage,
): StorageWriteResult {
  return writeVersioned(getNamespacedKey('backup', namespace), backup, storage);
}

// --- UI Dates (selectedMonthKey & weekStartDate) ---

export function loadUiDates(
  namespace = 'demo',
  timezone = 'America/Sao_Paulo',
  storage?: Storage,
): PersistedUiDates {
  const fallback: PersistedUiDates = {
    selectedMonthKey: getCurrentMonthKey(timezone),
    weekStartDate: getCurrentWeekStartDate(timezone),
  };

  return readVersioned<PersistedUiDates>(
    getNamespacedKey('ui-dates', namespace),
    (v): v is PersistedUiDates =>
      isObject(v) &&
      typeof v.selectedMonthKey === 'string' &&
      /^\d{4}-\d{2}$/.test(v.selectedMonthKey) &&
      typeof v.weekStartDate === 'string' &&
      isValidIsoDate(v.weekStartDate),
    fallback,
    storage,
  );
}

export function saveUiDates(
  dates: PersistedUiDates,
  namespace = 'demo',
  storage?: Storage,
): StorageWriteResult {
  return writeVersioned(getNamespacedKey('ui-dates', namespace), dates, storage);
}

// --- Dashboard Config ---

export function loadDashboardConfig(namespace = 'demo'): DashboardConfig {
  return readVersioned<DashboardConfig>(
    getNamespacedKey('dashboard', namespace),
    (v): v is DashboardConfig =>
      isObject(v) && isObject(v.widgets) && isObject(v.chartTypes),
    DEFAULT_DASHBOARD_CONFIG,
  );
}

export function saveDashboardConfig(
  config: DashboardConfig,
  namespace = 'demo',
): StorageWriteResult {
  return writeVersioned(getNamespacedKey('dashboard', namespace), config);
}

export function resetDashboardConfig(namespace = 'demo'): DashboardConfig {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(getNamespacedKey('dashboard', namespace));
  }
  return DEFAULT_DASHBOARD_CONFIG;
}

// --- Performance Prefs ---

export function loadPerformancePrefs(
  namespace = 'demo',
): PerformancePreferences {
  return readVersioned<PerformancePreferences>(
    getNamespacedKey('performance', namespace),
    (v): v is PerformancePreferences =>
      isObject(v) && typeof v.consistencyTargetPercent === 'number',
    DEFAULT_PERFORMANCE_PREFS,
  );
}

export function savePerformancePrefs(
  prefs: PerformancePreferences,
  namespace = 'demo',
): StorageWriteResult {
  return writeVersioned(getNamespacedKey('performance', namespace), prefs);
}

export function resetPerformancePrefs(
  namespace = 'demo',
): PerformancePreferences {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(getNamespacedKey('performance', namespace));
  }
  return DEFAULT_PERFORMANCE_PREFS;
}

// --- Account Profile ---

export function loadAccountProfile(namespace = 'demo'): AccountProfile {
  return readVersioned<AccountProfile>(
    getNamespacedKey('profile', namespace),
    (v): v is AccountProfile =>
      isObject(v) && typeof v.displayName === 'string',
    DEFAULT_ACCOUNT_PROFILE,
  );
}

export function saveAccountProfile(
  profile: AccountProfile,
  namespace = 'demo',
): StorageWriteResult {
  return writeVersioned(getNamespacedKey('profile', namespace), profile);
}

export function resetAccountProfile(namespace = 'demo'): AccountProfile {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(getNamespacedKey('profile', namespace));
  }
  return DEFAULT_ACCOUNT_PROFILE;
}

// --- Integrations Draft ---

export function loadIntegrationsDraft(
  namespace = 'demo',
): IntegrationsDraftConfig {
  return readVersioned<IntegrationsDraftConfig>(
    getNamespacedKey('integrations', namespace),
    (v): v is IntegrationsDraftConfig =>
      isObject(v) &&
      isObject(v.email) &&
      isObject(v.ai) &&
      isObject(v.connections),
    DEFAULT_INTEGRATIONS_DRAFT,
  );
}

export function saveIntegrationsDraft(
  config: IntegrationsDraftConfig,
  namespace = 'demo',
): StorageWriteResult {
  return writeVersioned(getNamespacedKey('integrations', namespace), config);
}

export function resetIntegrationsDraft(
  namespace = 'demo',
): IntegrationsDraftConfig {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(getNamespacedKey('integrations', namespace));
  }
  return DEFAULT_INTEGRATIONS_DRAFT;
}

// --- Plan Subscription ---

export function loadPlanSubscription(namespace = 'demo'): PlanSubscription {
  return readVersioned<PlanSubscription>(
    getNamespacedKey('plan', namespace),
    (v): v is PlanSubscription => isObject(v) && typeof v.planTier === 'string',
    DEFAULT_PLAN_SUBSCRIPTION,
  );
}

export function savePlanSubscription(
  sub: PlanSubscription,
  namespace = 'demo',
): StorageWriteResult {
  return writeVersioned(
    getNamespacedKey('plan', namespace),
    sanitizePlanSubscription(sub),
  );
}

export function resetPlanSubscription(namespace = 'demo'): PlanSubscription {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(getNamespacedKey('plan', namespace));
  }
  return DEFAULT_PLAN_SUBSCRIPTION;
}
