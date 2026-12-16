'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { NewGoalMovementPayload } from '@/components/finance/GoalsSection';
import type { NewTransactionPayload } from '@/components/finance/TransactionsSection';
import type { NewWeeklyTaskPayload } from '@/components/routine/WeeklyTasksSection';
import {
  applyAssistantActions,
  describeApplication,
  type ApplyResult,
  type ProposedAction,
} from '@/lib/assistantActions';
import {
  beginSignIn,
  completeSignIn,
  createDemoSession,
  getIntegrationGrants,
  type SignInCallbackInput,
} from '@/lib/authProviders';
import { syncGoalsWithExpense } from '@/lib/goalSync';
import { switchRoutineWeek, upsertWeekSnapshot } from '@/lib/routineHistory';
import {
  DEFAULT_TIMEZONE,
  ensureMonthRecord,
  getCurrentMonthKey,
  getCurrentWeekStartDate,
  getTodayInTimezone,
  isValidIsoDate,
} from '@/lib/dateUtils';
import {
  createEmptyFinanceYearData,
  createEmptyRoutineWeekData,
} from '@/lib/emptyState';
import {
  mergeExcelImportData,
  type ExcelImportResult,
  type ExcelImportSummary,
} from '@/lib/excelImporter';
import { createLocalId } from '@/lib/ids';
import {
  planMonth,
  type PlanMonthMode,
} from '@/lib/months';
import {
  DEFAULT_PLAN_SUBSCRIPTION,
  getEntitlements,
  sanitizePlanSubscription,
  type Entitlements,
  type PlanSubscription,
} from '@/lib/plans';
import {
  getNamespacedKey,
  getNamespaceFromSession,
  loadAccountProfile,
  loadAuthSession,
  loadDashboardConfig,
  loadFinanceData,
  loadIntegrationsDraft,
  loadLastImportSummary,
  loadPerformancePrefs,
  loadPlanSubscription,
  loadPreActionBackup,
  loadRoutineData,
  loadUiDates,
  resetAccountProfile,
  resetAuthSession,
  resetDashboardConfig,
  resetIntegrationsDraft,
  resetPerformancePrefs,
  saveAccountProfile,
  saveAuthSession,
  saveDashboardConfig,
  saveFinanceData,
  saveIntegrationsDraft,
  saveLastImportSummary,
  savePerformancePrefs,
  savePlanSubscription,
  savePreActionBackup,
  saveRoutineData,
  saveUiDates,
  type PreActionBackup,
  type StorageWriteResult,
} from '@/lib/storage';
import {
  buildJsonBackup,
  mergeBackupData,
  type LifeOsJsonBackup,
} from '@/lib/jsonBackup';
import {
  BUILTIN_MONTH_TEMPLATES,
  BUILTIN_WEEK_TEMPLATES,
  buildRecordFromMonthTemplate,
  buildRoutineFromWeekTemplate,
  deleteCustomMonthTemplate,
  loadCustomMonthTemplates,
  loadCustomWeekTemplates,
  renameCustomMonthTemplate,
  saveCustomMonthTemplate,
  saveCustomWeekTemplate,
  type MonthTemplate,
  type WeekTemplate,
} from '@/lib/templates';
import { finance2026Mock } from '@/mocks/finance2026';
import { routine2026Mock } from '@/mocks/routine2026';
import {
  DEFAULT_DASHBOARD_CONFIG,
  type DashboardConfig,
  type DashboardWidgetId,
} from '@/types/dashboard';
import type {
  ExpenseCategory,
  ExpenseItem,
  FinanceYearData,
  GoalCategory,
  GoalPriority,
  IncomeCategory,
  IncomeItem,
  MonthKey,
  MonthString,
} from '@/types/finance';
import {
  DEFAULT_PERFORMANCE_PREFS,
  type PerformancePreferences,
} from '@/types/performance';
import type {
  DailyHabit,
  DayOfWeek,
  GoalStatus,
  PerformanceArea,
  PlanType,
  RoutineCategoryId,
  RoutineWeekData,
  ScheduleBlock,
  TaskPriority,
  TimeSlot,
  WeeklyTask,
} from '@/types/routine';
import {
  DEFAULT_ACCOUNT_PROFILE,
  DEFAULT_AUTH_SESSION,
  DEFAULT_INTEGRATIONS_DRAFT,
  type AccountProfile,
  type AuthProviderId,
  type AuthSession,
  type IntegrationId,
  type IntegrationPrefsMap,
  type IntegrationsDraftConfig,
  type OAuthConnection,
} from '@/types/settings';

export type UiDensity = 'comfortable' | 'compact';
export type UiTheme = 'light' | 'dark' | 'system';
export type ActiveOverlay =
  | 'none'
  | 'command-palette'
  | 'quick-add'
  | 'assistant'
  | 'plan-month';

function applyThemeToDom(theme: UiTheme) {
  if (typeof document === 'undefined') return;
  const prefersDark =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const effective: 'light' | 'dark' =
    theme === 'system' ? (prefersDark ? 'dark' : 'light') : theme;
  document.documentElement.classList.toggle('dark', effective === 'dark');
  document.documentElement.style.colorScheme = effective;
}

interface UndoSnapshot {
  id: string;
  label: string;
  financeData: FinanceYearData;
  routineData: RoutineWeekData;
  weekStartDate: string;
  selectedMonthKey: MonthKey;
}

const DENSITY_STORAGE_KEY = 'lifin-os:ui:density:v1';
const THEME_STORAGE_KEY = 'lifin-os:ui:theme:v1';
const SIDEBAR_STORAGE_KEY = 'lifin-os:ui:sidebar:v1';
const MAX_UNDO_HISTORY = 20;

const ORDERED_MONTHS: readonly MonthString[] = [
  '01', '02', '03', '04', '05', '06',
  '07', '08', '09', '10', '11', '12',
];

function addDaysIso(isoDate: string, days: number): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days));
  return date.toISOString().slice(0, 10);
}

interface LifeOsContextValue {
  financeData: FinanceYearData;
  routineData: RoutineWeekData;
  selectedMonthKey: MonthKey;
  weekStartDate: string;
  dashboardConfig: DashboardConfig;
  performancePrefs: PerformancePreferences;
  density: UiDensity;
  theme: UiTheme;
  monthTemplates: MonthTemplate[];
  weekTemplates: WeekTemplate[];
  canUndo: boolean;
  lastUndoLabel: string | null;
  activeOverlay: ActiveOverlay;
  isCommandPaletteOpen: boolean;
  isQuickAddOpen: boolean;
  storageError: string | null;
  clearStorageError: () => void;
  lastActionNotice: string | null;
  clearActionNotice: () => void;

  setSelectedMonthKey: (key: MonthKey) => void;
  stepMonth: (delta: -1 | 1) => void;
  setWeekStartDate: (date: string) => void;
  setDensity: (density: UiDensity) => void;
  setTheme: (theme: UiTheme) => void;
  toggleTheme: () => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setQuickAddOpen: (open: boolean) => void;
  closeOverlay: () => void;
  undo: () => void;

  // Finance actions
  addTransaction: (payload: NewTransactionPayload) => void;
  toggleTransactionStatus: (kind: 'INCOME' | 'EXPENSE', id: string) => void;
  updateTransaction: (
    kind: 'INCOME' | 'EXPENSE',
    id: string,
    updates: {
      amount: number;
      date: string;
      isPlanned: boolean;
      description?: string;
      category?: IncomeCategory | ExpenseCategory;
      isFixed?: boolean;
      goalId?: string;
    },
  ) => void;
  deleteTransaction: (kind: 'INCOME' | 'EXPENSE', id: string) => void;
  addGoal: (payload: {
    name: string;
    category: GoalCategory;
    targetAmount: number;
    initialBalance?: number;
    deadlineMonth?: MonthKey;
    priority: GoalPriority;
    color?: string;
  }) => void;
  updateGoal: (
    id: string,
    updates: {
      name: string;
      category: GoalCategory;
      targetAmount: number;
      deadlineMonth?: MonthKey;
      priority: GoalPriority;
    },
  ) => void;
  deleteGoal: (id: string) => void;
  addGoalMovement: (payload: NewGoalMovementPayload) => void;
  applyMonthTemplate: (templateId: string, mode?: 'merge' | 'replace') => void;
  saveCurrentMonthAsTemplate: (name: string) => void;
  renameMonthTemplate: (id: string, name: string) => void;
  deleteMonthTemplate: (id: string) => void;
  resetFinance: () => void;

  // Routine actions
  addWeeklyTask: (payload: NewWeeklyTaskPayload) => void;
  toggleWeeklyTaskComplete: (id: string) => void;
  updateWeeklyTaskCount: (id: string, delta: number) => void;
  editWeeklyTask: (
    id: string,
    updates: { title: string; targetCount: number; priority: TaskPriority },
  ) => void;
  deleteWeeklyTask: (id: string) => void;
  rolloverWeeklyTasks: () => void;
  toggleHabitDay: (habitId: string, day: DayOfWeek) => void;
  addHabit: (payload: {
    title: string;
    category: RoutineCategoryId;
    targetDaysPerWeek: number;
  }) => void;
  deleteHabit: (habitId: string) => void;
  saveScheduleBlock: (block: ScheduleBlock) => void;
  deleteScheduleBlock: (blockId: string) => void;
  updateRoutineCategory: (
    id: RoutineCategoryId,
    updates: { label: string; color: string },
  ) => void;
  togglePlanItem: (planId: string, itemId: string) => void;
  addTrainingStudyPlan: (payload: {
    title: string;
    type: PlanType;
    scheduleDays: DayOfWeek[];
    durationMinutes: number;
    focus: string;
  }) => void;
  deleteTrainingStudyPlan: (planId: string) => void;
  addPlanItem: (planId: string, name: string, details: string) => void;
  editPlanItem: (
    planId: string,
    itemId: string,
    updates: { name: string; details: string },
  ) => void;
  deletePlanItem: (planId: string, itemId: string) => void;
  addPerformanceGoal: (payload: {
    title: string;
    area: PerformanceArea;
    metricLabel: string;
    targetValue: number;
    unit: string;
    deadline: string;
  }) => void;
  editPerformanceGoal: (
    goalId: string,
    updates: {
      title: string;
      metricLabel: string;
      targetValue: number;
      unit: string;
      deadline: string;
    },
  ) => void;
  deletePerformanceGoal: (goalId: string) => void;
  updateScheduleHours: (startTime: TimeSlot, endTime: TimeSlot) => void;
  updatePerformanceGoal: (
    goalId: string,
    updates: { currentValue: number; status: GoalStatus },
  ) => void;
  toggleRoadmapMilestone: (phaseId: string, milestoneId: string) => void;
  applyWeekTemplate: (templateId: string) => void;
  saveCurrentWeekAsTemplate: (name: string) => void;
  resetRoutine: () => void;

  // Preferences & Account actions
  isHydrated: boolean;
  accountProfile: AccountProfile;
  authSession: AuthSession;
  activeNamespace: string;
  integrationsDraft: IntegrationsDraftConfig;
  planSubscription: PlanSubscription;
  entitlements: Entitlements;
  updatePlanSubscription: (sub: PlanSubscription) => void;
  isSidebarCollapsed: boolean;
  isMobileSidebarOpen: boolean;
  toggleSidebarCollapsed: () => void;
  setMobileSidebarOpen: (open: boolean) => void;
  toggleDashboardWidget: (widgetId: DashboardWidgetId) => void;
  changeDashboardChartType: <K extends keyof DashboardConfig['chartTypes']>(
    key: K,
    value: DashboardConfig['chartTypes'][K],
  ) => void;
  resetDashboard: () => void;
  updatePerformancePrefs: (updates: Partial<PerformancePreferences>) => void;
  resetPerformance: () => void;
  updateAccountProfile: (updates: Partial<AccountProfile>) => void;
  beginOAuthSignIn: (
    provider: AuthProviderId,
    scopeIds: string[],
    state: string,
  ) => void;
  completeOAuthSignIn: (
    input: SignInCallbackInput & { name?: string },
  ) => { ok: boolean; error?: string };
  cancelOAuthSignIn: () => void;
  loginAsDemo: () => void;
  logout: () => void;
  setIntegrationConnection: (
    id: IntegrationId,
    connection: OAuthConnection,
  ) => void;
  updateIntegrationPrefs: <K extends keyof IntegrationPrefsMap>(
    id: K,
    updates: Partial<IntegrationPrefsMap[K]>,
  ) => void;
  resetIntegrations: () => void;
  resetAllLocalData: () => void;

  // Assistant & Month Planning
  isAssistantOpen: boolean;
  setAssistantOpen: (open: boolean) => void;
  applyAssistantProposals: (
    proposals: ProposedAction[],
  ) => ApplyResult & { undoId?: string };
  undoEntry: (id: string) => boolean;
  lastUndoId: string | null;
  planMonthTarget: MonthKey | null;
  openPlanMonth: (target?: MonthKey) => void;
  closePlanMonth: () => void;
  planFutureMonth: (
    target: MonthKey,
    opts: { mode: PlanMonthMode; templateId?: string; replaceExisting?: boolean },
  ) => void;

  // Excel Import & Data Management
  lastImportSummary: ExcelImportSummary | null;
  lastBackupInfo: { createdAt: string; reason: string } | null;
  exportFullBackupJson: () => LifeOsJsonBackup;
  importFullBackupJson: (backup: LifeOsJsonBackup, mode?: 'merge' | 'replace') => void;
  importExcelResult: (
    result: ExcelImportResult,
    mode?: 'merge' | 'replace',
  ) => void;
  loadExampleData: () => void;
  restoreLastBackup: () => void;
  clearLocalData: () => void;
}

const LifeOsContext = createContext<LifeOsContextValue | null>(null);

export function LifeOsProvider({ children }: { children: ReactNode }) {
  // Placeholder determinístico no SSR para compatibilidade com Cache Components;
  // as datas reais no fuso do perfil são carregadas em useEffect via loadNamespaceState.
  const initialMonth: MonthKey = '2026-01';
  const initialYear = 2026;

  const [authSession, setAuthSession] = useState<AuthSession>(
    DEFAULT_AUTH_SESSION,
  );
  const [accountProfile, setAccountProfile] = useState<AccountProfile>(
    DEFAULT_ACCOUNT_PROFILE,
  );
  const [financeData, setFinanceData] = useState<FinanceYearData>(() =>
    createEmptyFinanceYearData(initialYear),
  );
  const [routineData, setRoutineData] = useState<RoutineWeekData>(() =>
    createEmptyRoutineWeekData(),
  );
  const [selectedMonthKey, setSelectedMonthKeyState] =
    useState<MonthKey>(initialMonth);
  const [weekStartDate, setWeekStartDateState] = useState<string>('2026-01-05');
  const [dashboardConfig, setDashboardConfig] = useState<DashboardConfig>(
    DEFAULT_DASHBOARD_CONFIG,
  );
  const [performancePrefs, setPerformancePrefs] = useState<PerformancePreferences>(
    DEFAULT_PERFORMANCE_PREFS,
  );
  const [integrationsDraft, setIntegrationsDraft] =
    useState<IntegrationsDraftConfig>(DEFAULT_INTEGRATIONS_DRAFT);
  const [planSubscription, setPlanSubscription] = useState<PlanSubscription>(
    DEFAULT_PLAN_SUBSCRIPTION,
  );
  const [isHydrated, setIsHydrated] = useState(false);
  const [activeOverlay, setActiveOverlay] = useState<ActiveOverlay>('none');
  const [planMonthTarget, setPlanMonthTarget] = useState<MonthKey | null>(null);
  const [lastImportSummary, setLastImportSummary] =
    useState<ExcelImportSummary | null>(null);
  const [lastBackup, setLastBackup] = useState<PreActionBackup | null>(null);
  const [density, setDensityState] = useState<UiDensity>('comfortable');
  const [theme, setThemeState] = useState<UiTheme>('dark');
  const [isSidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isMobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [customMonthTemplates, setCustomMonthTemplates] = useState<
    MonthTemplate[]
  >([]);
  const [customWeekTemplates, setCustomWeekTemplates] = useState<
    WeekTemplate[]
  >([]);
  const [undoStack, setUndoStack] = useState<UndoSnapshot[]>([]);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [lastActionNotice, setLastActionNotice] = useState<string | null>(null);

  const isCommandPaletteOpen = activeOverlay === 'command-palette';
  const isQuickAddOpen = activeOverlay === 'quick-add';
  const isAssistantOpen = activeOverlay === 'assistant';

  const activeNamespace = getNamespaceFromSession(authSession);

  const reportWrite = useCallback((res: StorageWriteResult) => {
    if (!res.ok && res.error) {
      setStorageError(res.error);
    }
  }, []);

  const loadNamespaceState = useCallback((ns: string) => {
    const profile = loadAccountProfile(ns);
    const tz = profile.timezone || DEFAULT_TIMEZONE;
    const currentYear = Number(getCurrentMonthKey(tz).split('-')[0]) || 2026;
    const uiDates = loadUiDates(ns, tz);
    const loadedFinance = loadFinanceData(ns, currentYear);
    const ensured = ensureMonthRecord(loadedFinance, uiDates.selectedMonthKey);

    setAccountProfile(profile);
    setFinanceData(ensured.data);
    setRoutineData(loadRoutineData(ns));
    setSelectedMonthKeyState(uiDates.selectedMonthKey);
    setWeekStartDateState(uiDates.weekStartDate);
    setDashboardConfig(loadDashboardConfig(ns));
    setPerformancePrefs(loadPerformancePrefs(ns));
    setIntegrationsDraft(loadIntegrationsDraft(ns));
    setPlanSubscription(loadPlanSubscription(ns));
    setLastImportSummary(loadLastImportSummary(ns));
    setLastBackup(loadPreActionBackup(ns));
    setUndoStack([]);
  }, []);

  // Hidratação inicial (agendada em microtask para evitar setState síncrono no corpo do effect)
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const session = loadAuthSession();
      setAuthSession(session);
      const ns = getNamespaceFromSession(session);
      loadNamespaceState(ns);
      setCustomMonthTemplates(loadCustomMonthTemplates());
      setCustomWeekTemplates(loadCustomWeekTemplates());
      setIsHydrated(true);

      try {
        const savedDensity = window.localStorage.getItem(DENSITY_STORAGE_KEY);
        if (savedDensity === 'compact' || savedDensity === 'comfortable') {
          setDensityState(savedDensity);
        }
        const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
        const nextTheme: UiTheme =
          savedTheme === 'light' ||
          savedTheme === 'dark' ||
          savedTheme === 'system'
            ? savedTheme
            : 'dark';
        setThemeState(nextTheme);
        applyThemeToDom(nextTheme);

        const savedSidebar = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
        if (savedSidebar === 'true' || savedSidebar === 'false') {
          setSidebarCollapsed(savedSidebar === 'true');
        }
      } catch {
        // ignore
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loadNamespaceState]);

  // Acompanha mudanças do tema do sistema quando theme === 'system'
  useEffect(() => {
    if (theme !== 'system' || typeof window === 'undefined' || !window.matchMedia) {
      return;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyThemeToDom('system');
    applyThemeToDom('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [theme]);

  // Sincronização entre abas abertas (evento 'storage')
  useEffect(() => {
    const handleStorageEvent = (e: StorageEvent) => {
      if (!e.key) return;
      if (e.key === THEME_STORAGE_KEY) {
        const nextTheme: UiTheme =
          e.newValue === 'light' ||
          e.newValue === 'dark' ||
          e.newValue === 'system'
            ? e.newValue
            : 'dark';
        setThemeState(nextTheme);
        applyThemeToDom(nextTheme);
        return;
      }
      if (e.key === DENSITY_STORAGE_KEY && (e.newValue === 'compact' || e.newValue === 'comfortable')) {
        setDensityState(e.newValue);
        return;
      }

      const ns = activeNamespace;
      if (e.key === getNamespacedKey('finance', ns)) {
        const currentYear =
          Number(getCurrentMonthKey(accountProfile.timezone).split('-')[0]) ||
          2026;
        setFinanceData(loadFinanceData(ns, currentYear));
      } else if (e.key === getNamespacedKey('routine', ns)) {
        setRoutineData(loadRoutineData(ns));
      } else if (e.key === getNamespacedKey('ui-dates', ns)) {
        const dates = loadUiDates(ns, accountProfile.timezone);
        setSelectedMonthKeyState(dates.selectedMonthKey);
        setWeekStartDateState(dates.weekStartDate);
      } else if (e.key === getNamespacedKey('dashboard', ns)) {
        setDashboardConfig(loadDashboardConfig(ns));
      } else if (e.key === getNamespacedKey('performance', ns)) {
        setPerformancePrefs(loadPerformancePrefs(ns));
      } else if (e.key === getNamespacedKey('profile', ns)) {
        setAccountProfile(loadAccountProfile(ns));
      } else if (e.key === getNamespacedKey('integrations', ns)) {
        setIntegrationsDraft(loadIntegrationsDraft(ns));
      } else if (e.key === getNamespacedKey('import-summary', ns)) {
        setLastImportSummary(loadLastImportSummary(ns));
      }
    };

    window.addEventListener('storage', handleStorageEvent);
    return () => window.removeEventListener('storage', handleStorageEvent);
  }, [activeNamespace, accountProfile.timezone]);

  const pushUndo = useCallback(
    (label: string) => {
      const id = createLocalId('undo');
      setUndoStack((prev) => [
        ...prev.slice(-(MAX_UNDO_HISTORY - 1)),
        {
          id,
          label,
          financeData,
          routineData,
          weekStartDate,
          selectedMonthKey,
        },
      ]);
      return id;
    },
    [financeData, routineData, weekStartDate, selectedMonthKey],
  );

  const undoEntry = useCallback(
    (id: string): boolean => {
      const idx = undoStack.findIndex((u) => u.id === id);
      if (idx === -1) return false;
      const target = undoStack[idx];
      setFinanceData(target.financeData);
      reportWrite(saveFinanceData(target.financeData, activeNamespace));
      setRoutineData(target.routineData);
      reportWrite(saveRoutineData(target.routineData, activeNamespace));
      setWeekStartDateState(target.weekStartDate);
      setSelectedMonthKeyState(target.selectedMonthKey);
      reportWrite(
        saveUiDates(
          {
            selectedMonthKey: target.selectedMonthKey,
            weekStartDate: target.weekStartDate,
          },
          activeNamespace,
        ),
      );
      setUndoStack((prev) => prev.slice(0, idx));
      return true;
    },
    [activeNamespace, reportWrite, undoStack],
  );

  const undo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setFinanceData(last.financeData);
      reportWrite(saveFinanceData(last.financeData, activeNamespace));
      setRoutineData(last.routineData);
      reportWrite(saveRoutineData(last.routineData, activeNamespace));
      setWeekStartDateState(last.weekStartDate);
      setSelectedMonthKeyState(last.selectedMonthKey);
      setLastActionNotice(`Ação desfeita: ${last.label}`);
      reportWrite(
        saveUiDates(
          {
            selectedMonthKey: last.selectedMonthKey,
            weekStartDate: last.weekStartDate,
          },
          activeNamespace,
        ),
      );
      return prev.slice(0, -1);
    });
  }, [activeNamespace, reportWrite]);

  // Atalhos globais Cmd/Ctrl+K, Cmd/Ctrl+J, Cmd/Ctrl+I e Cmd/Ctrl+Z
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isMod = e.metaKey || e.ctrlKey;
      if (!isMod) return;

      const key = e.key.toLowerCase();
      if (key === 'k') {
        e.preventDefault();
        setActiveOverlay((prev) =>
          prev === 'command-palette' ? 'none' : 'command-palette',
        );
        return;
      }

      if (key === 'j') {
        e.preventDefault();
        setActiveOverlay((prev) =>
          prev === 'quick-add' ? 'none' : 'quick-add',
        );
        return;
      }

      if (key === 'i') {
        e.preventDefault();
        setActiveOverlay((prev) =>
          prev === 'assistant' ? 'none' : 'assistant',
        );
        return;
      }

      if (key === 'z' && !e.shiftKey) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') {
          return;
        }
        if (undoStack.length > 0) {
          e.preventDefault();
          undo();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, undoStack.length]);

  const setSelectedMonthKey = (key: MonthKey) => {
    setSelectedMonthKeyState(key);
    setFinanceData((prev) => {
      if (prev.months[key]) return prev;
      const ensured = ensureMonthRecord(prev, key);
      reportWrite(saveFinanceData(ensured.data, activeNamespace));
      return ensured.data;
    });
    reportWrite(saveUiDates({ selectedMonthKey: key, weekStartDate }, activeNamespace));
  };

  const setWeekStartDate = (date: string) => {
    if (date !== weekStartDate) {
      setRoutineData((prev) => {
        const next = switchRoutineWeek(prev, weekStartDate, date, {
          rollover: false,
        });
        reportWrite(saveRoutineData(next, activeNamespace));
        return next;
      });
    }
    setWeekStartDateState(date);
    reportWrite(saveUiDates({ selectedMonthKey, weekStartDate: date }, activeNamespace));
  };

  const stepMonth = (delta: -1 | 1) => {
    const [yearStr, mCode] = selectedMonthKey.split('-') as [string, MonthString];
    const yearNum = Number(yearStr);
    const idx = ORDERED_MONTHS.indexOf(mCode);
    const nextIdx = idx + delta;
    if (nextIdx >= 0 && nextIdx < ORDERED_MONTHS.length) {
      setSelectedMonthKey(`${yearNum}-${ORDERED_MONTHS[nextIdx]}`);
    } else if (nextIdx < 0) {
      setSelectedMonthKey(`${yearNum - 1}-12`);
    } else {
      setSelectedMonthKey(`${yearNum + 1}-01`);
    }
  };

  const setDensity = (next: UiDensity) => {
    setDensityState(next);
    try {
      window.localStorage.setItem(DENSITY_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const setTheme = useCallback((next: UiTheme) => {
    setThemeState(next);
    applyThemeToDom(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const toggleTheme = useCallback(() => {
    const next: UiTheme =
      theme === 'light' ? 'dark' : theme === 'dark' ? 'system' : 'light';
    setTheme(next);
  }, [theme, setTheme]);

  const setCommandPaletteOpen = useCallback((open: boolean) => {
    setActiveOverlay((prev) =>
      open ? 'command-palette' : prev === 'command-palette' ? 'none' : prev,
    );
  }, []);

  const setQuickAddOpen = useCallback((open: boolean) => {
    setActiveOverlay((prev) =>
      open ? 'quick-add' : prev === 'quick-add' ? 'none' : prev,
    );
  }, []);

  const setAssistantOpen = useCallback((open: boolean) => {
    setActiveOverlay((prev) =>
      open ? 'assistant' : prev === 'assistant' ? 'none' : prev,
    );
  }, []);

  const closeOverlay = useCallback(() => {
    setActiveOverlay('none');
    setPlanMonthTarget(null);
  }, []);

  const mutateFinance = (
    label: string,
    updater: (prev: FinanceYearData) => FinanceYearData,
  ) => {
    pushUndo(label);
    setLastActionNotice(`${label} salvo localmente.`);
    setFinanceData((prev) => {
      const next = updater(prev);
      reportWrite(saveFinanceData(next, activeNamespace));
      return next;
    });
  };

  const mutateRoutine = (
    label: string,
    updater: (prev: RoutineWeekData) => RoutineWeekData,
  ) => {
    pushUndo(label);
    setLastActionNotice(`${label} salvo localmente.`);
    setRoutineData((prev) => {
      const next = upsertWeekSnapshot(updater(prev), weekStartDate);
      reportWrite(saveRoutineData(next, activeNamespace));
      return next;
    });
  };

  // --- Finance Actions ---

  const addTransaction = (payload: NewTransactionPayload) => {
    const stamp = Date.now();
    const id = `${payload.kind === 'INCOME' ? 'inc' : 'exp'}-${stamp}`;
    const targetMonthKey: MonthKey = isValidIsoDate(payload.date)
      ? (payload.date.slice(0, 7) as MonthKey)
      : selectedMonthKey;

    mutateFinance(`Adicionar ${payload.description}`, (prev) => {
      const { data: withMonth, record: monthRec } = ensureMonthRecord(
        prev,
        targetMonthKey,
      );

      if (payload.kind === 'INCOME') {
        const item: IncomeItem = {
          id,
          monthKey: targetMonthKey,
          description: payload.description,
          category: payload.category as IncomeCategory,
          amount: payload.amount,
          date: payload.date,
          paymentMethod: payload.paymentMethod,
          status: payload.status,
          isPlanned: payload.isPlanned,
        };
        return {
          ...withMonth,
          months: {
            ...withMonth.months,
            [targetMonthKey]: {
              ...monthRec,
              incomes: [...monthRec.incomes, item],
            },
          },
        };
      }

      const linkedGoalId =
        payload.goalId !== undefined
          ? payload.goalId || undefined
          : payload.category === 'Reserva / Metas'
            ? withMonth.goals[0]?.id
            : undefined;
      const linkedMovId = linkedGoalId ? `mov-tx-${stamp}` : undefined;

      const item: ExpenseItem = {
        id,
        monthKey: targetMonthKey,
        description: payload.description,
        category: payload.category as ExpenseCategory,
        amount: payload.amount,
        dueDate: payload.date,
        paidDate: payload.status === 'PAGO' ? payload.date : undefined,
        paymentMethod: payload.paymentMethod,
        status: payload.status,
        isPlanned: payload.isPlanned,
        isFixed: payload.isFixed,
        goalId: linkedGoalId,
        goalMovementId: linkedMovId,
      };

      const nextGoals = syncGoalsWithExpense(withMonth.goals, item);

      return {
        ...withMonth,
        goals: nextGoals,
        months: {
          ...withMonth.months,
          [targetMonthKey]: {
            ...monthRec,
            expenses: [...monthRec.expenses, item],
          },
        },
      };
    });
  };

  const toggleTransactionStatus = (kind: 'INCOME' | 'EXPENSE', id: string) => {
    mutateFinance('Alternar status de pagamento', (prev) => {
      const monthRec = prev.months[selectedMonthKey];
      if (!monthRec) return prev;

      if (kind === 'INCOME') {
        return {
          ...prev,
          months: {
            ...prev.months,
            [selectedMonthKey]: {
              ...monthRec,
              incomes: monthRec.incomes.map((inc) =>
                inc.id === id
                  ? {
                      ...inc,
                      status: inc.status === 'PAGO' ? 'PENDENTE' : 'PAGO',
                    }
                  : inc,
              ),
            },
          },
        };
      }

      let updatedExpense: ExpenseItem | undefined;
      const nextExpenses = monthRec.expenses.map((exp) => {
        if (exp.id !== id) return exp;
        const nextStatus = exp.status === 'PAGO' ? 'PENDENTE' : 'PAGO';
        const nextExp: ExpenseItem = {
          ...exp,
          status: nextStatus,
          paidDate: nextStatus === 'PAGO' ? exp.dueDate : undefined,
          goalMovementId:
            exp.goalId && !exp.goalMovementId
              ? `mov-tx-${exp.id}`
              : exp.goalMovementId,
        };
        updatedExpense = nextExp;
        return nextExp;
      });

      const nextGoals = updatedExpense
        ? syncGoalsWithExpense(prev.goals, updatedExpense)
        : prev.goals;

      return {
        ...prev,
        goals: nextGoals,
        months: {
          ...prev.months,
          [selectedMonthKey]: {
            ...monthRec,
            expenses: nextExpenses,
          },
        },
      };
    });
  };

  const updateTransaction = (
    kind: 'INCOME' | 'EXPENSE',
    id: string,
    updates: {
      amount: number;
      date: string;
      isPlanned: boolean;
      description?: string;
      category?: IncomeCategory | ExpenseCategory;
      isFixed?: boolean;
      goalId?: string;
    },
  ) => {
    mutateFinance('Editar lançamento', (prev) => {
      const monthRec = prev.months[selectedMonthKey];
      if (!monthRec) return prev;

      if (kind === 'INCOME') {
        return {
          ...prev,
          months: {
            ...prev.months,
            [selectedMonthKey]: {
              ...monthRec,
              incomes: monthRec.incomes.map((inc) =>
                inc.id === id
                  ? {
                      ...inc,
                      amount: updates.amount,
                      date: updates.date,
                      isPlanned: updates.isPlanned,
                      description:
                        updates.description !== undefined &&
                        updates.description.trim()
                          ? updates.description.trim()
                          : inc.description,
                      category:
                        updates.category !== undefined
                          ? (updates.category as IncomeCategory)
                          : inc.category,
                    }
                  : inc,
              ),
            },
          },
        };
      }

      const targetExpense = monthRec.expenses.find((exp) => exp.id === id);
      let updatedExpense: ExpenseItem | undefined;
      const nextExpenses = monthRec.expenses.map((exp) => {
        if (exp.id !== id) return exp;
        const nextGoalId =
          updates.goalId !== undefined ? updates.goalId || undefined : exp.goalId;
        const nextMovId = nextGoalId
          ? (exp.goalMovementId ?? `mov-tx-${exp.id}`)
          : undefined;
        const nextExp: ExpenseItem = {
          ...exp,
          description:
            updates.description !== undefined && updates.description.trim()
              ? updates.description.trim()
              : exp.description,
          category:
            updates.category !== undefined
              ? (updates.category as ExpenseCategory)
              : exp.category,
          isFixed:
            updates.isFixed !== undefined ? updates.isFixed : exp.isFixed,
          amount: updates.amount,
          dueDate: updates.date,
          paidDate: exp.status === 'PAGO' ? updates.date : exp.paidDate,
          isPlanned: updates.isPlanned,
          goalId: nextGoalId,
          goalMovementId: nextMovId,
        };
        updatedExpense = nextExp;
        return nextExp;
      });

      const nextGoals = updatedExpense
        ? syncGoalsWithExpense(prev.goals, updatedExpense, {
            previousGoalId: targetExpense?.goalId,
            previousMovementId: targetExpense?.goalMovementId,
          })
        : prev.goals;

      return {
        ...prev,
        goals: nextGoals,
        months: {
          ...prev.months,
          [selectedMonthKey]: {
            ...monthRec,
            expenses: nextExpenses,
          },
        },
      };
    });
  };

  const deleteTransaction = (kind: 'INCOME' | 'EXPENSE', id: string) => {
    mutateFinance('Excluir lançamento', (prev) => {
      const monthRec = prev.months[selectedMonthKey];
      if (!monthRec) return prev;
      const targetExpense =
        kind === 'EXPENSE'
          ? monthRec.expenses.find((exp) => exp.id === id)
          : undefined;

      const nextGoals = targetExpense
        ? syncGoalsWithExpense(prev.goals, targetExpense, { remove: true })
        : prev.goals;

      return {
        ...prev,
        goals: nextGoals,
        months: {
          ...prev.months,
          [selectedMonthKey]: {
            ...monthRec,
            incomes:
              kind === 'INCOME'
                ? monthRec.incomes.filter((inc) => inc.id !== id)
                : monthRec.incomes,
            expenses:
              kind === 'EXPENSE'
                ? monthRec.expenses.filter((exp) => exp.id !== id)
                : monthRec.expenses,
          },
        },
      };
    });
  };

  const addGoal = (payload: {
    name: string;
    category: GoalCategory;
    targetAmount: number;
    initialBalance?: number;
    deadlineMonth?: MonthKey;
    priority: GoalPriority;
    color?: string;
  }) => {
    const id = `goal-${Date.now()}`;
    mutateFinance(`Criar meta "${payload.name}"`, (prev) => ({
      ...prev,
      goals: [
        ...prev.goals,
        {
          id,
          name: payload.name.trim(),
          category: payload.category,
          targetAmount: payload.targetAmount,
          initialBalance: payload.initialBalance ?? 0,
          deadlineMonth: payload.deadlineMonth,
          priority: payload.priority,
          color: payload.color ?? '#06b6d4',
          movements: [],
        },
      ],
    }));
  };

  const updateGoal = (
    id: string,
    updates: {
      name: string;
      category: GoalCategory;
      targetAmount: number;
      deadlineMonth?: MonthKey;
      priority: GoalPriority;
    },
  ) => {
    mutateFinance(`Editar meta "${updates.name}"`, (prev) => ({
      ...prev,
      goals: prev.goals.map((g) =>
        g.id !== id
          ? g
          : {
              ...g,
              name: updates.name.trim() || g.name,
              category: updates.category,
              targetAmount: updates.targetAmount,
              deadlineMonth: updates.deadlineMonth,
              priority: updates.priority,
            },
      ),
    }));
  };

  const deleteGoal = (id: string) => {
    mutateFinance('Excluir meta financeira', (prev) => ({
      ...prev,
      goals: prev.goals.filter((g) => g.id !== id),
    }));
  };

  const addGoalMovement = (payload: NewGoalMovementPayload) => {
    const stamp = Date.now();
    const movId = `mov-${stamp}`;
    const currentMonth = getCurrentMonthKey(accountProfile.timezone);
    const movDate =
      payload.monthKey === currentMonth
        ? getTodayInTimezone(accountProfile.timezone)
        : `${payload.monthKey}-01`;

    mutateFinance(`Movimentar meta (${payload.type})`, (prev) => {
      const { data: withMonth, record: monthRec } = ensureMonthRecord(
        prev,
        payload.monthKey,
      );
      const targetGoal = withMonth.goals.find((g) => g.id === payload.goalId);

      const nextMonths =
        targetGoal && payload.type === 'APORTE'
          ? {
              ...withMonth.months,
              [payload.monthKey]: {
                ...monthRec,
                expenses: [
                  ...monthRec.expenses,
                  {
                    id: `exp-mov-${stamp}`,
                    monthKey: payload.monthKey,
                    description: payload.description || `Aporte ${targetGoal.name}`,
                    category: 'Reserva / Metas' as ExpenseCategory,
                    amount: payload.amount,
                    dueDate: movDate,
                    paidDate: movDate,
                    paymentMethod: payload.paymentMethod,
                    status: 'PAGO' as const,
                    isPlanned: true,
                    isFixed: false,
                    goalId: targetGoal.id,
                    goalMovementId: movId,
                  },
                ],
              },
            }
          : withMonth.months;

      return {
        ...withMonth,
        months: nextMonths,
        goals: withMonth.goals.map((goal) =>
          goal.id !== payload.goalId
            ? goal
            : {
                ...goal,
                movements: [
                  ...goal.movements,
                  {
                    id: movId,
                    goalId: goal.id,
                    monthKey: payload.monthKey,
                    date: movDate,
                    type: payload.type,
                    amount: payload.amount,
                    description: payload.description,
                    paymentMethod: payload.paymentMethod,
                  },
                ],
              },
        ),
      };
    });
  };

  const monthTemplates = [...BUILTIN_MONTH_TEMPLATES, ...customMonthTemplates];
  const weekTemplates = [...BUILTIN_WEEK_TEMPLATES, ...customWeekTemplates];

  const applyMonthTemplate = (
    templateId: string,
    mode: 'merge' | 'replace' = 'merge',
  ) => {
    const tpl = monthTemplates.find((t) => t.id === templateId);
    if (!tpl) return;
    mutateFinance(`Aplicar template "${tpl.name}"`, (prev) => {
      const { data: withMonth, record: monthRec } = ensureMonthRecord(
        prev,
        selectedMonthKey,
      );
      return {
        ...withMonth,
        months: {
          ...withMonth.months,
          [selectedMonthKey]: buildRecordFromMonthTemplate(
            monthRec,
            selectedMonthKey,
            tpl,
            mode,
          ),
        },
      };
    });
  };

  const saveCurrentMonthAsTemplate = (name: string) => {
    const monthRec = financeData.months[selectedMonthKey];
    if (!monthRec || !name.trim()) return;
    const newTpl: MonthTemplate = {
      id: `tpl-month-custom-${Date.now()}`,
      name: name.trim(),
      description: `Salvo a partir de ${monthRec.label}`,
      incomes: monthRec.incomes.map((i) => ({
        description: i.description,
        category: i.category,
        amount: i.amount,
        paymentMethod: i.paymentMethod,
        status: i.status,
        isPlanned: i.isPlanned,
      })),
      expenses: monthRec.expenses.map((e) => ({
        description: e.description,
        category: e.category,
        amount: e.amount,
        paymentMethod: e.paymentMethod,
        status: e.status,
        isPlanned: e.isPlanned,
        isFixed: e.isFixed,
      })),
    };
    setCustomMonthTemplates(saveCustomMonthTemplate(newTpl));
    setLastActionNotice(`Template "${newTpl.name}" salvo.`);
  };

  const renameMonthTemplate = (id: string, name: string) => {
    setCustomMonthTemplates(renameCustomMonthTemplate(id, name));
    setLastActionNotice(`Template renomeado para "${name.trim()}".`);
  };

  const deleteMonthTemplate = (id: string) => {
    setCustomMonthTemplates(deleteCustomMonthTemplate(id));
    setLastActionNotice('Template de mês excluído.');
  };

  const createBackupBeforeDestructive = useCallback(
    (reason: string) => {
      const backup: PreActionBackup = {
        createdAt: new Date().toISOString(),
        reason,
        financeData,
        routineData,
      };
      reportWrite(savePreActionBackup(backup, activeNamespace));
      setLastBackup(backup);
    },
    [activeNamespace, financeData, reportWrite, routineData],
  );

  const resetFinance = () => {
    createBackupBeforeDestructive('Reset financeiro');
    pushUndo('Restaurar dados financeiros');
    const year = Number(getCurrentMonthKey(accountProfile.timezone).split('-')[0]) || 2026;
    const empty = createEmptyFinanceYearData(year);
    setFinanceData(empty);
    reportWrite(saveFinanceData(empty, activeNamespace));
  };

  // --- Routine Actions ---

  const addWeeklyTask = (payload: NewWeeklyTaskPayload) => {
    const newTask: WeeklyTask = {
      id: `wt-${Date.now()}`,
      title: payload.title,
      category: payload.category,
      day: payload.day,
      targetCount: payload.targetCount,
      completedCount: 0,
      progressPercent: 0,
      isCompleted: false,
      priority: payload.priority,
    };
    mutateRoutine(`Adicionar tarefa "${payload.title}"`, (prev) => ({
      ...prev,
      weeklyTasks: [...prev.weeklyTasks, newTask],
    }));
  };

  const toggleWeeklyTaskComplete = (id: string) => {
    mutateRoutine('Alternar conclusão de tarefa', (prev) => ({
      ...prev,
      weeklyTasks: prev.weeklyTasks.map((t) => {
        if (t.id !== id) return t;
        const nextCompleted = !t.isCompleted;
        return {
          ...t,
          isCompleted: nextCompleted,
          completedCount: nextCompleted ? t.targetCount : 0,
          progressPercent: nextCompleted ? 100 : 0,
        };
      }),
    }));
  };

  const updateWeeklyTaskCount = (id: string, delta: number) => {
    mutateRoutine('Atualizar progresso da tarefa', (prev) => ({
      ...prev,
      weeklyTasks: prev.weeklyTasks.map((t) => {
        if (t.id !== id) return t;
        const nextCount = Math.min(
          t.targetCount,
          Math.max(0, t.completedCount + delta),
        );
        const pct = Math.round((nextCount / Math.max(1, t.targetCount)) * 100);
        return {
          ...t,
          completedCount: nextCount,
          progressPercent: pct,
          isCompleted: nextCount >= t.targetCount,
        };
      }),
    }));
  };

  const editWeeklyTask = (
    id: string,
    updates: { title: string; targetCount: number; priority: TaskPriority },
  ) => {
    mutateRoutine('Editar tarefa semanal', (prev) => ({
      ...prev,
      weeklyTasks: prev.weeklyTasks.map((t) => {
        if (t.id !== id) return t;
        const nextCount = Math.min(t.completedCount, updates.targetCount);
        const pct = Math.round((nextCount / updates.targetCount) * 100);
        return {
          ...t,
          title: updates.title,
          targetCount: updates.targetCount,
          priority: updates.priority,
          completedCount: nextCount,
          progressPercent: pct,
          isCompleted: nextCount >= updates.targetCount,
        };
      }),
    }));
  };

  const deleteWeeklyTask = (id: string) => {
    mutateRoutine('Excluir tarefa semanal', (prev) => ({
      ...prev,
      weeklyTasks: prev.weeklyTasks.filter((t) => t.id !== id),
    }));
  };

  const rolloverWeeklyTasks = () => {
    const nextStart = addDaysIso(weekStartDate, 7);
    pushUndo('Avançar semana (rollover)');
    setRoutineData((prev) => {
      const next = switchRoutineWeek(prev, weekStartDate, nextStart, {
        rollover: true,
      });
      reportWrite(saveRoutineData(next, activeNamespace));
      return next;
    });
    setWeekStartDateState(nextStart);
    reportWrite(
      saveUiDates(
        { selectedMonthKey, weekStartDate: nextStart },
        activeNamespace,
      ),
    );
  };

  const toggleHabitDay = (habitId: string, day: DayOfWeek) => {
    mutateRoutine('Alternar hábito diário', (prev) => ({
      ...prev,
      dailyTasks: prev.dailyTasks.map((h) =>
        h.id === habitId
          ? { ...h, days: { ...h.days, [day]: !h.days[day] } }
          : h,
      ),
    }));
  };

  const addHabit = (payload: {
    title: string;
    category: RoutineCategoryId;
    targetDaysPerWeek: number;
  }) => {
    const newHabit: DailyHabit = {
      id: `dh-${Date.now()}`,
      order: routineData.dailyTasks.length + 1,
      title: payload.title,
      category: payload.category,
      targetDaysPerWeek: payload.targetDaysPerWeek,
      days: {
        SEG: false,
        TER: false,
        QUA: false,
        QUI: false,
        SEX: false,
        SAB: false,
        DOM: false,
      },
    };
    mutateRoutine(`Adicionar hábito "${payload.title}"`, (prev) => ({
      ...prev,
      dailyTasks: [...prev.dailyTasks, newHabit],
    }));
  };

  const deleteHabit = (habitId: string) => {
    mutateRoutine('Excluir hábito', (prev) => ({
      ...prev,
      dailyTasks: prev.dailyTasks.filter((h) => h.id !== habitId),
    }));
  };

  const saveScheduleBlock = (block: ScheduleBlock) => {
    mutateRoutine(`Salvar bloco "${block.title}"`, (prev) => {
      const exists = prev.blocks.some((b) => b.id === block.id);
      return {
        ...prev,
        blocks: exists
          ? prev.blocks.map((b) => (b.id === block.id ? block : b))
          : [...prev.blocks, block],
      };
    });
  };

  const deleteScheduleBlock = (blockId: string) => {
    mutateRoutine('Excluir bloco da grade', (prev) => ({
      ...prev,
      blocks: prev.blocks.filter((b) => b.id !== blockId),
    }));
  };

  const updateRoutineCategory = (
    id: RoutineCategoryId,
    updates: { label: string; color: string },
  ) => {
    mutateRoutine('Atualizar categoria da rotina', (prev) => ({
      ...prev,
      categories: {
        ...prev.categories,
        [id]: {
          ...prev.categories[id],
          label: updates.label,
          color: updates.color,
        },
      },
    }));
  };

  const togglePlanItem = (planId: string, itemId: string) => {
    mutateRoutine('Alternar item do plano', (prev) => ({
      ...prev,
      trainingAndStudyPlans: prev.trainingAndStudyPlans.map((plan) =>
        plan.id === planId
          ? {
              ...plan,
              items: plan.items.map((item) =>
                item.id === itemId
                  ? { ...item, completed: !item.completed }
                  : item,
              ),
            }
          : plan,
      ),
    }));
  };

  const addTrainingStudyPlan = (payload: {
    title: string;
    type: PlanType;
    scheduleDays: DayOfWeek[];
    durationMinutes: number;
    focus: string;
  }) => {
    const id = `plan-${Date.now()}`;
    mutateRoutine(`Criar plano "${payload.title}"`, (prev) => ({
      ...prev,
      trainingAndStudyPlans: [
        ...prev.trainingAndStudyPlans,
        {
          id,
          title: payload.title.trim(),
          type: payload.type,
          scheduleDays:
            payload.scheduleDays.length > 0 ? payload.scheduleDays : ['SEG', 'QUA', 'SEX'],
          durationMinutes: Math.max(10, payload.durationMinutes || 45),
          focus: payload.focus.trim() || 'Evolução contínua',
          items: [],
        },
      ],
    }));
  };

  const deleteTrainingStudyPlan = (planId: string) => {
    mutateRoutine('Excluir plano de treino/estudo', (prev) => ({
      ...prev,
      trainingAndStudyPlans: prev.trainingAndStudyPlans.filter(
        (p) => p.id !== planId,
      ),
    }));
  };

  const addPlanItem = (planId: string, name: string, details: string) => {
    const itemId = `item-${Date.now()}`;
    mutateRoutine('Adicionar item ao plano', (prev) => ({
      ...prev,
      trainingAndStudyPlans: prev.trainingAndStudyPlans.map((plan) =>
        plan.id === planId
          ? {
              ...plan,
              items: [
                ...plan.items,
                {
                  id: itemId,
                  name: name.trim(),
                  details: details.trim() || 'A executar',
                  completed: false,
                },
              ],
            }
          : plan,
      ),
    }));
  };

  const editPlanItem = (
    planId: string,
    itemId: string,
    updates: { name: string; details: string },
  ) => {
    mutateRoutine('Editar item do plano', (prev) => ({
      ...prev,
      trainingAndStudyPlans: prev.trainingAndStudyPlans.map((plan) =>
        plan.id === planId
          ? {
              ...plan,
              items: plan.items.map((item) =>
                item.id === itemId
                  ? {
                      ...item,
                      name: updates.name.trim() || item.name,
                      details: updates.details.trim(),
                    }
                  : item,
              ),
            }
          : plan,
      ),
    }));
  };

  const deletePlanItem = (planId: string, itemId: string) => {
    mutateRoutine('Excluir item do plano', (prev) => ({
      ...prev,
      trainingAndStudyPlans: prev.trainingAndStudyPlans.map((plan) =>
        plan.id === planId
          ? {
              ...plan,
              items: plan.items.filter((item) => item.id !== itemId),
            }
          : plan,
      ),
    }));
  };

  const addPerformanceGoal = (payload: {
    title: string;
    area: PerformanceArea;
    metricLabel: string;
    targetValue: number;
    unit: string;
    deadline: string;
  }) => {
    const id = `pgoal-${Date.now()}`;
    mutateRoutine(`Criar meta "${payload.title}"`, (prev) => ({
      ...prev,
      performanceGoals: [
        ...prev.performanceGoals,
        {
          id,
          title: payload.title.trim(),
          area: payload.area,
          metricLabel: payload.metricLabel.trim() || 'Progresso',
          currentValue: 0,
          targetValue: Math.max(1, payload.targetValue || 1),
          unit: payload.unit.trim() || 'un',
          deadline: payload.deadline || '2026-12-31',
          status: 'EM_ANDAMENTO',
        },
      ],
    }));
  };

  const editPerformanceGoal = (
    goalId: string,
    updates: {
      title: string;
      metricLabel: string;
      targetValue: number;
      unit: string;
      deadline: string;
    },
  ) => {
    mutateRoutine(`Editar meta "${updates.title}"`, (prev) => ({
      ...prev,
      performanceGoals: prev.performanceGoals.map((goal) =>
        goal.id !== goalId
          ? goal
          : {
              ...goal,
              title: updates.title.trim() || goal.title,
              metricLabel: updates.metricLabel.trim() || goal.metricLabel,
              targetValue: Math.max(1, updates.targetValue || goal.targetValue),
              unit: updates.unit.trim() || goal.unit,
              deadline: updates.deadline || goal.deadline,
            },
      ),
    }));
  };

  const deletePerformanceGoal = (goalId: string) => {
    mutateRoutine('Excluir meta de performance', (prev) => ({
      ...prev,
      performanceGoals: prev.performanceGoals.filter((g) => g.id !== goalId),
    }));
  };

  const updateScheduleHours = (startTime: TimeSlot, endTime: TimeSlot) => {
    mutateRoutine('Ajustar horário da grade semanal', (prev) => ({
      ...prev,
      scheduleStartTime: startTime,
      scheduleEndTime: endTime,
    }));
  };

  const updatePerformanceGoal = (
    goalId: string,
    updates: { currentValue: number; status: GoalStatus },
  ) => {
    mutateRoutine('Atualizar meta de performance', (prev) => ({
      ...prev,
      performanceGoals: prev.performanceGoals.map((goal) =>
        goal.id === goalId
          ? {
              ...goal,
              currentValue: updates.currentValue,
              status: updates.status,
            }
          : goal,
      ),
    }));
  };

  const toggleRoadmapMilestone = (phaseId: string, milestoneId: string) => {
    mutateRoutine('Alternar marco do roadmap', (prev) => ({
      ...prev,
      roadmap: prev.roadmap.map((phase) =>
        phase.id === phaseId
          ? {
              ...phase,
              milestones: phase.milestones.map((ms) =>
                ms.id === milestoneId ? { ...ms, completed: !ms.completed } : ms,
              ),
            }
          : phase,
      ),
    }));
  };

  const applyWeekTemplate = (templateId: string) => {
    const tpl = weekTemplates.find((t) => t.id === templateId);
    if (!tpl) return;
    mutateRoutine(`Aplicar template "${tpl.name}"`, (prev) =>
      buildRoutineFromWeekTemplate(prev, tpl),
    );
  };

  const saveCurrentWeekAsTemplate = (name: string) => {
    if (!name.trim()) return;
    const newTpl: WeekTemplate = {
      id: `tpl-week-custom-${Date.now()}`,
      name: name.trim(),
      description: `Salvo a partir de ${routineData.weekLabel}`,
      weeklyTasks: routineData.weeklyTasks.map((wt) => ({
        title: wt.title,
        category: wt.category,
        day: wt.day,
        targetCount: wt.targetCount,
        completedCount: 0,
        progressPercent: 0,
        isCompleted: false,
        priority: wt.priority,
      })),
    };
    setCustomWeekTemplates(saveCustomWeekTemplate(newTpl));
  };

  const resetRoutine = () => {
    createBackupBeforeDestructive('Reset de rotina');
    pushUndo('Restaurar rotina');
    const weekStart = getCurrentWeekStartDate(accountProfile.timezone);
    setWeekStartDate(weekStart);
    const empty = createEmptyRoutineWeekData();
    setRoutineData(empty);
    reportWrite(saveRoutineData(empty, activeNamespace));
  };

  // --- Preferences & Account Actions ---

  const toggleDashboardWidget = (widgetId: DashboardWidgetId) => {
    setDashboardConfig((prev) => {
      const next: DashboardConfig = {
        ...prev,
        widgets: {
          ...prev.widgets,
          [widgetId]: !prev.widgets[widgetId],
        },
      };
      reportWrite(saveDashboardConfig(next, activeNamespace));
      return next;
    });
  };

  const changeDashboardChartType = <
    K extends keyof DashboardConfig['chartTypes'],
  >(
    key: K,
    value: DashboardConfig['chartTypes'][K],
  ) => {
    setDashboardConfig((prev) => {
      const next: DashboardConfig = {
        ...prev,
        chartTypes: {
          ...prev.chartTypes,
          [key]: value,
        },
      };
      reportWrite(saveDashboardConfig(next, activeNamespace));
      return next;
    });
  };

  const resetDashboard = () => {
    setDashboardConfig(resetDashboardConfig(activeNamespace));
  };

  const updatePerformancePrefs = (updates: Partial<PerformancePreferences>) => {
    setPerformancePrefs((prev) => {
      const next = { ...prev, ...updates };
      reportWrite(savePerformancePrefs(next, activeNamespace));
      return next;
    });
  };

  const resetPerformance = () => {
    setPerformancePrefs(resetPerformancePrefs(activeNamespace));
  };

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const updateAccountProfile = (updates: Partial<AccountProfile>) => {
    setAccountProfile((prev) => {
      const next = { ...prev, ...updates };
      reportWrite(saveAccountProfile(next, activeNamespace));
      return next;
    });
  };

  const entitlements = getEntitlements(planSubscription);

  const updatePlanSubscription = (next: PlanSubscription) => {
    const sanitized = sanitizePlanSubscription({
      ...next,
      updatedAt: new Date().toISOString(),
    });
    setPlanSubscription(sanitized);
    reportWrite(savePlanSubscription(sanitized, activeNamespace));
  };

  const beginOAuthSignIn = (
    provider: AuthProviderId,
    scopeIds: string[],
    state: string,
  ) => {
    const nextSession = beginSignIn(authSession, provider, scopeIds, state);
    setAuthSession(nextSession);
    reportWrite(saveAuthSession(nextSession));
  };

  const completeOAuthSignIn = (
    input: SignInCallbackInput & { name?: string },
  ): { ok: boolean; error?: string } => {
    const res = completeSignIn(authSession, input);
    setAuthSession(res.session);
    reportWrite(saveAuthSession(res.session));
    if (!res.ok) {
      return { ok: false, error: res.error };
    }

    const nextNs = getNamespaceFromSession(res.session);
    loadNamespaceState(nextNs);

    const derivedName =
      input.name?.trim() ||
      res.session.email
        .split('@')[0]
        .replace(/[._-]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
    const initials = derivedName
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('');

    const nextProfile: AccountProfile = {
      ...loadAccountProfile(nextNs),
      displayName: derivedName,
      avatarInitials: initials || 'LF',
    };
    setAccountProfile(nextProfile);
    reportWrite(saveAccountProfile(nextProfile, nextNs));

    // Aplica grants de integração vindos do login OAuth (ex: Google Calendar/Gmail)
    if (res.session.provider && res.session.grantedScopes) {
      const grants = getIntegrationGrants(
        res.session.provider,
        res.session.grantedScopes,
      );
      if (grants.length > 0) {
        setIntegrationsDraft((prev) => {
          const nextConns = { ...prev.connections };
          for (const g of grants) {
            nextConns[g.id] = {
              status: 'connected',
              providerId:
                res.session.provider === 'microsoft' ? 'microsoft' : 'google',
              requestedScopes: g.scopes,
              grantedScopes: g.scopes,
              accountEmail: res.session.email,
              connectedAt: new Date().toISOString(),
              simulated: true,
            };
          }
          const nextDraft = { ...prev, connections: nextConns };
          reportWrite(saveIntegrationsDraft(nextDraft, nextNs));
          return nextDraft;
        });
      }
    }

    return { ok: true };
  };

  const cancelOAuthSignIn = () => {
    const nextSession: AuthSession = { ...authSession, pending: undefined };
    setAuthSession(nextSession);
    reportWrite(saveAuthSession(nextSession));
  };

  const loginAsDemo = () => {
    const nextSession = createDemoSession();
    setAuthSession(nextSession);
    reportWrite(saveAuthSession(nextSession));
    loadNamespaceState(getNamespaceFromSession(nextSession));
  };

  const logout = () => {
    const nextSession: AuthSession = {
      mode: 'signed_out',
      email: '',
      isAuthenticated: false,
    };
    setAuthSession(nextSession);
    reportWrite(saveAuthSession(nextSession));
    loadNamespaceState('demo');
  };

  const setIntegrationConnection = (
    id: IntegrationId,
    connection: OAuthConnection,
  ) => {
    setIntegrationsDraft((prev) => {
      const next: IntegrationsDraftConfig = {
        ...prev,
        connections: {
          ...prev.connections,
          [id]: connection,
        },
      };
      reportWrite(saveIntegrationsDraft(next, activeNamespace));
      return next;
    });
  };

  const updateIntegrationPrefs = <K extends keyof IntegrationPrefsMap>(
    id: K,
    updates: Partial<IntegrationPrefsMap[K]>,
  ) => {
    setIntegrationsDraft((prev) => {
      const next: IntegrationsDraftConfig = {
        ...prev,
        [id]: { ...prev[id], ...updates },
      };
      reportWrite(saveIntegrationsDraft(next, activeNamespace));
      return next;
    });
  };

  const resetIntegrations = () => {
    setIntegrationsDraft(resetIntegrationsDraft(activeNamespace));
  };

  const applyAssistantProposals = (
    proposals: ProposedAction[],
  ): ApplyResult & { undoId?: string } => {
    const res = applyAssistantActions(
      { finance: financeData, routine: routineData },
      proposals,
      {
        monthTemplates,
      },
    );
    if (res.appliedCount === 0) {
      return res;
    }
    const undoId = pushUndo(describeApplication(proposals));
    setFinanceData(res.state.finance);
    reportWrite(saveFinanceData(res.state.finance, activeNamespace));
    setRoutineData(res.state.routine);
    reportWrite(saveRoutineData(res.state.routine, activeNamespace));
    return { ...res, undoId };
  };

  const openPlanMonth = useCallback(
    (target?: MonthKey) => {
      setPlanMonthTarget(target ?? selectedMonthKey);
      setActiveOverlay('plan-month');
    },
    [selectedMonthKey],
  );

  const closePlanMonth = useCallback(() => {
    setPlanMonthTarget(null);
    setActiveOverlay((prev) => (prev === 'plan-month' ? 'none' : prev));
  }, []);

  const planFutureMonth = (
    target: MonthKey,
    opts: { mode: PlanMonthMode; templateId?: string; replaceExisting?: boolean },
  ) => {
    const template = opts.templateId
      ? monthTemplates.find((t) => t.id === opts.templateId)
      : undefined;
    mutateFinance(`Planejar ${target}`, (prev) =>
      planMonth(prev, target, {
        mode: opts.mode,
        template,
        replaceExisting: opts.replaceExisting,
      }),
    );
    setSelectedMonthKey(target);
  };

  const resetAllLocalData = () => {
    createBackupBeforeDestructive('Restaurar tudo');
    pushUndo('Restaurar tudo para padrão');
    const currentMonth = getCurrentMonthKey(DEFAULT_TIMEZONE);
    const currentYear = Number(currentMonth.split('-')[0]) || 2026;
    const currentWeek = getCurrentWeekStartDate(DEFAULT_TIMEZONE);

    const emptyFin = createEmptyFinanceYearData(currentYear);
    const emptyRout = createEmptyRoutineWeekData();
    setFinanceData(emptyFin);
    reportWrite(saveFinanceData(emptyFin, activeNamespace));
    setRoutineData(emptyRout);
    reportWrite(saveRoutineData(emptyRout, activeNamespace));
    setLastImportSummary(null);
    reportWrite(saveLastImportSummary(null, activeNamespace));
    setSelectedMonthKeyState(currentMonth);
    setWeekStartDateState(currentWeek);
    reportWrite(
      saveUiDates(
        { selectedMonthKey: currentMonth, weekStartDate: currentWeek },
        activeNamespace,
      ),
    );
    setDashboardConfig(resetDashboardConfig(activeNamespace));
    setPerformancePrefs(resetPerformancePrefs(activeNamespace));
    setAccountProfile(resetAccountProfile(activeNamespace));
    setAuthSession(resetAuthSession());
    setIntegrationsDraft(resetIntegrationsDraft(activeNamespace));
  };

  const importExcelResult = (
    result: ExcelImportResult,
    mode: 'merge' | 'replace' = 'merge',
  ) => {
    if (mode === 'replace') {
      createBackupBeforeDestructive(`Substituição por ${result.summary.fileName}`);
    }
    pushUndo(`Importar ${result.summary.fileName} (${mode})`);

    const merged = mergeExcelImportData(
      financeData,
      routineData,
      result,
      mode,
    );

    setFinanceData(merged.financeData);
    reportWrite(saveFinanceData(merged.financeData, activeNamespace));
    setRoutineData(merged.routineData);
    reportWrite(saveRoutineData(merged.routineData, activeNamespace));
    setLastImportSummary(result.summary);
    reportWrite(saveLastImportSummary(result.summary, activeNamespace));
  };

  const exportFullBackupJson = useCallback((): LifeOsJsonBackup => {
    setLastActionNotice('Backup JSON completo exportado.');
    return buildJsonBackup({
      financeData,
      routineData,
      performancePrefs,
      dashboardConfig,
      accountProfile,
    });
  }, [accountProfile, dashboardConfig, financeData, performancePrefs, routineData]);

  const importFullBackupJson = (
    backup: LifeOsJsonBackup,
    mode: 'merge' | 'replace' = 'replace',
  ) => {
    if (mode === 'replace') {
      createBackupBeforeDestructive('Restauração de backup JSON');
    }
    pushUndo(`Importar backup JSON (${mode === 'replace' ? 'substituir' : 'mesclar'})`);

    if (mode === 'replace') {
      setFinanceData(backup.data.financeData);
      reportWrite(saveFinanceData(backup.data.financeData, activeNamespace));
      setRoutineData(backup.data.routineData);
      reportWrite(saveRoutineData(backup.data.routineData, activeNamespace));
      if (backup.data.performancePrefs) {
        setPerformancePrefs(backup.data.performancePrefs);
        reportWrite(savePerformancePrefs(backup.data.performancePrefs, activeNamespace));
      }
      if (backup.data.dashboardConfig) {
        setDashboardConfig(backup.data.dashboardConfig);
        reportWrite(saveDashboardConfig(backup.data.dashboardConfig, activeNamespace));
      }
    } else {
      const merged = mergeBackupData({ financeData, routineData }, backup);
      setFinanceData(merged.financeData);
      reportWrite(saveFinanceData(merged.financeData, activeNamespace));
      setRoutineData(merged.routineData);
      reportWrite(saveRoutineData(merged.routineData, activeNamespace));
    }

    setLastActionNotice(
      mode === 'replace'
        ? 'Backup JSON restaurado com sucesso.'
        : 'Backup JSON mesclado aos dados atuais.',
    );
  };

  const loadExampleData = () => {
    pushUndo('Carregar dados de exemplo');
    setFinanceData(finance2026Mock);
    reportWrite(saveFinanceData(finance2026Mock, activeNamespace));
    setRoutineData(routine2026Mock);
    reportWrite(saveRoutineData(routine2026Mock, activeNamespace));
  };

  const restoreLastBackup = () => {
    const backup = loadPreActionBackup(activeNamespace);
    if (!backup) return;
    pushUndo('Restaurar backup anterior');
    setFinanceData(backup.financeData);
    reportWrite(saveFinanceData(backup.financeData, activeNamespace));
    setRoutineData(backup.routineData);
    reportWrite(saveRoutineData(backup.routineData, activeNamespace));
  };

  const clearLocalData = () => {
    createBackupBeforeDestructive('Limpeza de dados locais');
    pushUndo('Limpar dados locais');
    const currentYear =
      Number(getCurrentMonthKey(accountProfile.timezone).split('-')[0]) || 2026;
    const emptyFin = createEmptyFinanceYearData(currentYear);
    const emptyRout = createEmptyRoutineWeekData();
    setFinanceData(emptyFin);
    reportWrite(saveFinanceData(emptyFin, activeNamespace));
    setRoutineData(emptyRout);
    reportWrite(saveRoutineData(emptyRout, activeNamespace));
    setLastImportSummary(null);
    reportWrite(saveLastImportSummary(null, activeNamespace));
  };

  return (
    <LifeOsContext.Provider
      value={{
        financeData,
        routineData,
        selectedMonthKey,
        weekStartDate,
        dashboardConfig,
        performancePrefs,
        density,
        theme,
        monthTemplates,
        weekTemplates,
        canUndo: undoStack.length > 0,
        lastUndoLabel:
          undoStack.length > 0 ? undoStack[undoStack.length - 1].label : null,
        activeOverlay,
        isCommandPaletteOpen,
        isQuickAddOpen,
        storageError,
        clearStorageError: () => setStorageError(null),
        lastActionNotice,
        clearActionNotice: () => setLastActionNotice(null),

        setSelectedMonthKey,
        stepMonth,
        setWeekStartDate,
        setDensity,
        setTheme,
        toggleTheme,
        setCommandPaletteOpen,
        setQuickAddOpen,
        closeOverlay,
        undo,

        addTransaction,
        toggleTransactionStatus,
        updateTransaction,
        deleteTransaction,
        addGoal,
        updateGoal,
        deleteGoal,
        addGoalMovement,
        applyMonthTemplate,
        saveCurrentMonthAsTemplate,
        renameMonthTemplate,
        deleteMonthTemplate,
        resetFinance,

        addWeeklyTask,
        toggleWeeklyTaskComplete,
        updateWeeklyTaskCount,
        editWeeklyTask,
        deleteWeeklyTask,
        rolloverWeeklyTasks,
        toggleHabitDay,
        addHabit,
        deleteHabit,
        saveScheduleBlock,
        deleteScheduleBlock,
        updateRoutineCategory,
        togglePlanItem,
        addTrainingStudyPlan,
        deleteTrainingStudyPlan,
        addPlanItem,
        editPlanItem,
        deletePlanItem,
        addPerformanceGoal,
        editPerformanceGoal,
        deletePerformanceGoal,
        updateScheduleHours,
        updatePerformanceGoal,
        toggleRoadmapMilestone,
        applyWeekTemplate,
        saveCurrentWeekAsTemplate,
        resetRoutine,

        toggleDashboardWidget,
        changeDashboardChartType,
        resetDashboard,
        updatePerformancePrefs,
        resetPerformance,
        isHydrated,
        accountProfile,
        authSession,
        activeNamespace,
        integrationsDraft,
        planSubscription,
        entitlements,
        updatePlanSubscription,
        isSidebarCollapsed,
        isMobileSidebarOpen,
        toggleSidebarCollapsed,
        setMobileSidebarOpen,
        updateAccountProfile,
        beginOAuthSignIn,
        completeOAuthSignIn,
        cancelOAuthSignIn,
        loginAsDemo,
        logout,
        setIntegrationConnection,
        updateIntegrationPrefs,
        resetIntegrations,
        resetAllLocalData,

        isAssistantOpen,
        setAssistantOpen,
        applyAssistantProposals,
        undoEntry,
        lastUndoId:
          undoStack.length > 0 ? undoStack[undoStack.length - 1].id : null,
        planMonthTarget,
        openPlanMonth,
        closePlanMonth,
        planFutureMonth,

        lastImportSummary,
        lastBackupInfo: lastBackup
          ? { createdAt: lastBackup.createdAt, reason: lastBackup.reason }
          : null,
        importExcelResult,
        exportFullBackupJson,
        importFullBackupJson,
        loadExampleData,
        restoreLastBackup,
        clearLocalData,
      }}
    >
      {children}
    </LifeOsContext.Provider>
  );
}

export function useLifeOs(): LifeOsContextValue {
  const ctx = useContext(LifeOsContext);
  if (!ctx) {
    throw new Error('useLifeOs deve ser usado dentro de <LifeOsProvider>.');
  }
  return ctx;
}
