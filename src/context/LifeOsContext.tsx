'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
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
import { isSafeAvatarSrc } from '@/lib/avatar';
import {
  fetchBootstrapSnapshot,
  fetchServerSession,
  isUuidString,
  makeCloudUuid,
  syncApiRequest,
} from '@/lib/client/neonSync';
import { syncGoalsWithExpense } from '@/lib/goalSync';
import {
  getDailyCategories,
  packRoutineCategories,
  updateCategoriesInScope,
  type RoutineCategoryMap,
  type RoutineCategoryScope,
} from '@/lib/routineCategories';
import { moveWeeklyTaskToWeek, switchRoutineWeek, upsertWeekSnapshot } from '@/lib/routineHistory';
import {
  DEFAULT_TIMEZONE,
  ensureMonthRecord,
  getCurrentMonthKey,
  getCurrentWeekStartDate,
  getTodayInTimezone,
  isValidIsoDate,
  snapToWeekMonday,
} from '@/lib/dateUtils';
import { isLocalDemoAllowed } from '@/lib/demoMode';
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
  EMPTY_RECURRENCE_CHANGES,
  applyExpenseUpdates,
  applyRecurrenceChanges,
  hasRecurrenceChanges,
  planExpenseEdit,
  planForwardDelete,
  planRecurrenceStart,
  resolveRecurrenceGroupId,
  revertRecurrenceChanges,
  type RecurrenceChanges,
  type RecurrenceScope,
  type TransactionUpdates,
} from '@/lib/recurrence';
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
  resetDashboardConfig,
  resetIntegrationsDraft,
  resetPerformancePrefs,
  resetPlanSubscription,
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
  deleteCustomWeekTemplate,
  loadCustomMonthTemplates,
  loadCustomWeekTemplates,
  renameCustomMonthTemplate,
  saveCustomMonthTemplate,
  saveCustomWeekTemplate,
  updateCustomMonthTemplate,
  updateCustomWeekTemplate,
  type MonthTemplate,
  type WeekTemplate,
} from '@/lib/templates';
import {
  DEFAULT_PERSONAL_WORKSPACE_ID,
  createDefaultPersonalWorkspace,
  slugifyWorkspaceName,
  type WorkspaceSummary,
} from '@/lib/workspaces';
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
  DatedMilestone,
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
    updates: TransactionUpdates,
    /** Em contas fixas: só este mês (padrão) ou também os próximos. */
    scope?: RecurrenceScope,
  ) => void;
  deleteTransaction: (
    kind: 'INCOME' | 'EXPENSE',
    id: string,
    scope?: RecurrenceScope,
  ) => void;
  addGoal: (payload: {
    name: string;
    category: GoalCategory;
    targetAmount: number;
    initialBalance?: number;
    deadlineMonth?: MonthKey;
    priority: GoalPriority;
    color?: string;
  }) => string;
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
  saveMonthTemplate: (template: MonthTemplate) => void;
  updateMonthTemplate: (template: MonthTemplate) => void;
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
  /** Abre a próxima semana levando todas as tarefas em aberto. */
  rolloverWeeklyTasks: () => void;
  /** Move uma única tarefa para a próxima semana, sem sair da atual. */
  moveWeeklyTaskToNextWeek: (id: string) => void;
  toggleHabitDay: (habitId: string, day: DayOfWeek) => void;
  addHabit: (payload: {
    title: string;
    category: RoutineCategoryId;
    targetDaysPerWeek: number;
  }) => void;
  deleteHabit: (habitId: string) => void;
  saveScheduleBlock: (block: ScheduleBlock) => void;
  deleteScheduleBlock: (blockId: string) => void;
  saveDatedMilestone: (milestone: DatedMilestone) => void;
  deleteDatedMilestone: (milestoneId: string) => void;
  updateRoutineCategory: (
    id: RoutineCategoryId,
    updates: { label: string; color: string },
    scope?: RoutineCategoryScope,
  ) => void;
  addRoutineCategory: (
    payload: { label: string; color: string },
    scope?: RoutineCategoryScope,
  ) => RoutineCategoryId | null;
  deleteRoutineCategory: (id: RoutineCategoryId, scope?: RoutineCategoryScope) => void;
  togglePlanItem: (planId: string, itemId: string) => void;
  addTrainingStudyPlan: (payload: {
    title: string;
    type: PlanType;
    scheduleDays: DayOfWeek[];
    durationMinutes: number;
    focus: string;
  }) => void;
  deleteTrainingStudyPlan: (planId: string) => void;
  addPlanItem: (planId: string, name: string, details: string, completed?: boolean) => void;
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
  }) => string;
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
  addRoadmapPhase: (payload: { phase: string; title: string; period: string }) => void;
  editRoadmapPhase: (
    phaseId: string,
    updates: { phase: string; title: string; period: string },
  ) => void;
  deleteRoadmapPhase: (phaseId: string) => void;
  addRoadmapMilestone: (
    phaseId: string,
    payload: { title: string; category?: RoutineCategoryId },
  ) => void;
  editRoadmapMilestone: (phaseId: string, milestoneId: string, title: string) => void;
  reorderRoadmapMilestone: (
    phaseId: string,
    milestoneId: string,
    direction: 'up' | 'down',
  ) => void;
  deleteRoadmapMilestone: (phaseId: string, milestoneId: string) => void;
  addRoadmapSubMilestone: (phaseId: string, milestoneId: string, title: string) => void;
  toggleRoadmapSubMilestone: (phaseId: string, milestoneId: string, subId: string) => void;
  deleteRoadmapSubMilestone: (phaseId: string, milestoneId: string, subId: string) => void;
  applyWeekTemplate: (templateId: string) => void;
  saveCurrentWeekAsTemplate: (name: string) => void;
  saveWeekTemplate: (template: WeekTemplate) => void;
  updateWeekTemplate: (template: WeekTemplate) => void;
  deleteWeekTemplate: (id: string) => void;
  resetRoutine: () => void;

  // Preferences & Account actions
  isSessionChecked: boolean;
  isHydrated: boolean;
  isCloudSession: boolean;
  isSyncingCloud: boolean;
  reloadFromCloud: () => Promise<void>;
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
  updateDashboardColors: (updates: {
    seriesColors?: Partial<NonNullable<DashboardConfig['seriesColors']>>;
    categoryColors?: Partial<NonNullable<DashboardConfig['categoryColors']>>;
  }) => void;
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

  // Multi-Workspace (Pessoal CPF vs. Business CNPJ)
  workspaces: WorkspaceSummary[];
  activeWorkspace: WorkspaceSummary;
  activeWorkspaceId: string;
  setActiveWorkspaceId: (workspaceId: string) => void;
  isCreateWorkspaceOpen: boolean;
  setCreateWorkspaceOpen: (open: boolean) => void;
  createBusinessWorkspace: (input: {
    name: string;
    taxDocument?: string;
    seatLimit?: number;
  }) => Promise<{ ok: true; workspace: WorkspaceSummary } | { ok: false; message: string }>;
  refreshWorkspaces: () => Promise<void>;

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
  const [isSessionChecked, setIsSessionChecked] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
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
  const [remoteWorkspaces, setRemoteWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [activeWorkspaceIdState, setActiveWorkspaceIdState] = useState<string>(
    DEFAULT_PERSONAL_WORKSPACE_ID,
  );
  const [isCreateWorkspaceOpen, setCreateWorkspaceOpen] = useState(false);

  const isCommandPaletteOpen = activeOverlay === 'command-palette';
  const isQuickAddOpen = activeOverlay === 'quick-add';
  const isAssistantOpen = activeOverlay === 'assistant';

  const activeNamespace = getNamespaceFromSession(authSession);
  const isCloudSession =
    authSession.isAuthenticated &&
    authSession.mode === 'oauth' &&
    authSession.simulated === false;

  const reportWrite = useCallback((res: StorageWriteResult) => {
    if (!res.ok && res.error) {
      setStorageError(res.error);
    }
  }, []);

  const cloudQueueRef = useRef<Promise<unknown>>(Promise.resolve());

  const persistCloud = useCallback(
    (label: string, request: () => Promise<unknown>, rollback?: () => void) => {
      if (!isCloudSession) return;
      // Fila sequencial evita race conditions (ex.: PATCH chegando antes do POST no Neon)
      cloudQueueRef.current = cloudQueueRef.current
        .catch(() => undefined)
        .then(() => request())
        .catch((err: unknown) => {
          if (rollback) rollback();
          const msg = err instanceof Error ? err.message : 'Erro de comunicação com o servidor.';
          setStorageError(`Falha ao sincronizar "${label}" no Neon: ${msg}`);
        });
    },
    [isCloudSession],
  );

  const hydrateFromCloud = useCallback(async () => {
    setIsSyncingCloud(true);
    try {
      const bootstrap = await fetchBootstrapSnapshot();
      const h = bootstrap.hydrated;
      setAuthSession({
        mode: 'oauth',
        provider: bootstrap.authProvider,
        email: bootstrap.user.email,
        isAuthenticated: true,
        simulated: false,
      });
      setAccountProfile(h.accountProfile);
      setFinanceData(h.financeData);
      setRoutineData(h.routineData);
      setSelectedMonthKeyState(h.selectedMonthKey);
      setWeekStartDateState(h.weekStartDate);
      setDashboardConfig(h.dashboardConfig);
      setPerformancePrefs(h.performancePrefs);
      setPlanSubscription(h.planSubscription);
      setCustomMonthTemplates(h.customMonthTemplates);
      setThemeState(h.theme);
      applyThemeToDom(h.theme);
      setDensityState(h.density);
      setUndoStack([]);
      setStorageError(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao carregar conta do Neon.';
      setStorageError(msg);
    } finally {
      setIsSyncingCloud(false);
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

  // Hidratação inicial dual-mode: verifica sessão real httpOnly antes de recorrer ao localStorage
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const savedSidebar = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
        if (savedSidebar === 'true' || savedSidebar === 'false') {
          setSidebarCollapsed(savedSidebar === 'true');
        }
      } catch {
        // ignore
      }

      const serverSession = await fetchServerSession();
      if (cancelled) return;

      if (serverSession.authenticated && serverSession.user) {
        // Estabelece imediatamente a identidade da sessão real e as datas atuais
        // para que um erro temporário em /api/data/bootstrap não deixe a UI presa
        // em "Modo Local / Demo" ou "Janeiro 2026".
        const currentMonth = getCurrentMonthKey(DEFAULT_TIMEZONE);
        const currentWeek = getCurrentWeekStartDate(DEFAULT_TIMEZONE);
        setAuthSession({
          mode: 'oauth',
          provider: serverSession.authProvider,
          email: serverSession.user.email,
          isAuthenticated: true,
          simulated: false,
        });
        setAccountProfile((prev) => ({
          ...prev,
          displayName: serverSession.user!.displayName,
          avatarInitials: serverSession.user!.avatarInitials,
          avatarUrl: serverSession.user!.avatarUrl ?? undefined,
          avatarDataUrl: undefined,
        }));
        setSelectedMonthKeyState(currentMonth);
        setWeekStartDateState(currentWeek);

        // Libera o AuthGuard imediatamente assim que a sessão é confirmada;
        // cada rota exibe seus skeletons locais enquanto o bootstrap completa em paralelo.
        if (!cancelled) setIsSessionChecked(true);

        await hydrateFromCloud();
        if (!cancelled) setIsHydrated(true);
        return;
      }

      if (!isLocalDemoAllowed()) {
        setAuthSession({
          mode: 'signed_out',
          email: '',
          isAuthenticated: false,
          simulated: false,
        });
        try {
          const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
          const nextTheme: UiTheme =
            savedTheme === 'light' || savedTheme === 'dark' || savedTheme === 'system'
              ? savedTheme
              : 'dark';
          setThemeState(nextTheme);
          applyThemeToDom(nextTheme);
        } catch {
          // ignore
        }
        if (!cancelled) {
          setIsSessionChecked(true);
          setIsHydrated(true);
        }
        return;
      }

      const session = loadAuthSession();
      setAuthSession(session);
      const ns = getNamespaceFromSession(session);
      loadNamespaceState(ns);
      setCustomMonthTemplates(loadCustomMonthTemplates());
      setCustomWeekTemplates(loadCustomWeekTemplates());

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
      } catch {
        // ignore
      }

      if (!cancelled) {
        setIsSessionChecked(true);
        setIsHydrated(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrateFromCloud, loadNamespaceState]);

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
      if (!isCloudSession) {
        reportWrite(saveFinanceData(ensured.data, activeNamespace));
      }
      return ensured.data;
    });
    if (!isCloudSession) {
      reportWrite(saveUiDates({ selectedMonthKey: key, weekStartDate }, activeNamespace));
    }
  };

  const setWeekStartDate = (date: string) => {
    const normalizedMonday = snapToWeekMonday(date);
    if (normalizedMonday !== weekStartDate) {
      setRoutineData((prev) => {
        const next = switchRoutineWeek(prev, weekStartDate, normalizedMonday, {
          rollover: false,
        });
        if (!isCloudSession) {
          reportWrite(saveRoutineData(next, activeNamespace));
        }
        return next;
      });
    }
    setWeekStartDateState(normalizedMonday);
    if (!isCloudSession) {
      reportWrite(
        saveUiDates({ selectedMonthKey, weekStartDate: normalizedMonday }, activeNamespace),
      );
    }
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

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.density = density;
  }, [density]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = accountProfile.language === 'en' ? 'en' : 'pt-BR';
  }, [accountProfile.language]);

  const setDensity = (next: UiDensity) => {
    const prevDensity = density;
    setDensityState(next);
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.density = next;
    }
    if (isCloudSession) {
      persistCloud(
        'Atualizar densidade',
        () => syncApiRequest('/api/data/preferences', 'PATCH', { density: next }),
        () => setDensityState(prevDensity),
      );
      return;
    }
    try {
      window.localStorage.setItem(DENSITY_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const setTheme = useCallback(
    (next: UiTheme) => {
      const prevTheme = theme;
      setThemeState(next);
      applyThemeToDom(next);
      if (isCloudSession) {
        persistCloud(
          'Atualizar tema',
          () => syncApiRequest('/api/data/preferences', 'PATCH', { theme: next }),
          () => {
            setThemeState(prevTheme);
            applyThemeToDom(prevTheme);
          },
        );
        return;
      }
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // ignore
      }
    },
    [isCloudSession, persistCloud, theme],
  );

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
    setLastActionNotice(`${label} ${isCloudSession ? 'salvo no Neon.' : 'salvo localmente.'}`);
    setFinanceData((prev) => {
      const next = updater(prev);
      if (!isCloudSession) {
        reportWrite(saveFinanceData(next, activeNamespace));
      }
      return next;
    });
  };

  const mutateRoutine = (
    label: string,
    updater: (prev: RoutineWeekData) => RoutineWeekData,
  ) => {
    pushUndo(label);
    setLastActionNotice(`${label} ${isCloudSession ? 'salvo no Neon.' : 'salvo localmente.'}`);
    setRoutineData((prev) => {
      const next = upsertWeekSnapshot(updater(prev), weekStartDate);
      if (!isCloudSession) {
        reportWrite(saveRoutineData(next, activeNamespace));
      }
      return next;
    });
  };

  // --- Finance Actions ---

  const recurrenceContext = () => ({
    currentMonth: getCurrentMonthKey(accountProfile.timezone),
    makeId: () => (isCloudSession ? makeCloudUuid() : createLocalId('exp')),
  });

  /**
   * Persiste o lançamento de origem e, se ele foi salvo, as alterações nos próximos meses.
   * Se só a série falhar, desfaz apenas as ocorrências futuras.
   */
  const persistWithRecurrence = (
    label: string,
    request: () => Promise<unknown>,
    changes: RecurrenceChanges,
    prevSnapshot: FinanceYearData,
    rollback: () => void = () => setFinanceData(prevSnapshot),
  ) => {
    let sourceSaved = false;
    persistCloud(
      label,
      async () => {
        await request();
        sourceSaved = true;
      },
      rollback,
    );
    if (!hasRecurrenceChanges(changes)) return;

    persistCloud(
      `${label} (próximos meses)`,
      async () => {
        if (!sourceSaved) return;
        const { skippedIds } = await syncApiRequest<{ skippedIds: string[] }>(
          '/api/data/transactions/series',
          'POST',
          {
            creates: changes.creates.map((exp) => ({
              id: exp.id,
              kind: 'EXPENSE',
              monthKey: exp.monthKey,
              description: exp.description,
              category: exp.category,
              amount: exp.amount,
              transactionDate: exp.dueDate,
              paymentMethod: exp.paymentMethod,
              status: exp.status,
              isPlanned: exp.isPlanned,
              isFixed: exp.isFixed,
              fixedBillKey: exp.fixedBillId,
              installmentCurrent: exp.installment?.current,
              installmentTotal: exp.installment?.total,
              notes: exp.notes ?? null,
            })),
            updates: changes.updates
              .filter((u) => isUuidString(u.id))
              .map(({ id, changes: c }) => ({
                id,
                description: c.description,
                category: c.category,
                amount: c.amount,
                transactionDate: c.dueDate,
                isPlanned: c.isPlanned,
                paymentMethod: c.paymentMethod,
                fixedBillKey: c.fixedBillId,
                ...('notes' in c ? { notes: c.notes ?? null } : {}),
              })),
            deletes: changes.deletes.filter(isUuidString),
          },
        );
        // Meses que outro dispositivo já havia gerado: descarta a cópia local
        if (skippedIds.length > 0) {
          setFinanceData((prev) =>
            applyRecurrenceChanges(prev, { creates: [], updates: [], deletes: skippedIds }),
          );
        }
      },
      () => setFinanceData((prev) => revertRecurrenceChanges(prev, changes, prevSnapshot)),
    );
  };

  const addTransaction = (payload: NewTransactionPayload) => {
    const prevSnapshot = financeData;
    // ID único mesmo quando vários lançamentos são criados no mesmo milissegundo
    const id = isCloudSession
      ? makeCloudUuid()
      : createLocalId(payload.kind === 'INCOME' ? 'inc' : 'exp');
    const targetMonthKey: MonthKey = isValidIsoDate(payload.date)
      ? (payload.date.slice(0, 7) as MonthKey)
      : selectedMonthKey;

    const linkedGoalId =
      payload.kind === 'EXPENSE'
        ? payload.goalId !== undefined
          ? payload.goalId || undefined
          : payload.category === 'Reserva / Metas'
            ? financeData.goals[0]?.id
            : undefined
        : undefined;
    const linkedMovId = linkedGoalId
      ? isCloudSession
        ? makeCloudUuid()
        : `mov-tx-${id}`
      : undefined;

    const expense: ExpenseItem = {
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
      fixedBillId: payload.fixedBillId,
      goalId: linkedGoalId,
      goalMovementId: linkedMovId,
      ...(payload.notes ? { notes: payload.notes } : {}),
    };
    let recurrence = EMPTY_RECURRENCE_CHANGES;
    if (
      payload.kind === 'EXPENSE' &&
      payload.isFixed &&
      payload.projectRecurrence !== false &&
      isValidIsoDate(payload.date)
    ) {
      const ctx = recurrenceContext();
      expense.fixedBillId = resolveRecurrenceGroupId(financeData, expense, ctx.makeId);
      recurrence = planRecurrenceStart(financeData, expense, ctx);
    }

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
          ...(payload.notes ? { notes: payload.notes } : {}),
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

      const nextGoals = syncGoalsWithExpense(withMonth.goals, expense);

      return applyRecurrenceChanges(
        {
          ...withMonth,
          goals: nextGoals,
          months: {
            ...withMonth.months,
            [targetMonthKey]: {
              ...monthRec,
              expenses: [...monthRec.expenses, expense],
            },
          },
        },
        recurrence,
      );
    });

    if (isCloudSession) {
      persistWithRecurrence(
        `Adicionar ${payload.description}`,
        () =>
          syncApiRequest('/api/data/transactions', 'POST', {
            id,
            kind: payload.kind,
            monthKey: targetMonthKey,
            description: payload.description,
            category: payload.category,
            amount: payload.amount,
            transactionDate: payload.date,
            paidDate: payload.status === 'PAGO' ? payload.date : null,
            paymentMethod: payload.paymentMethod,
            status: payload.status,
            isPlanned: payload.isPlanned,
            isFixed: payload.kind === 'EXPENSE' ? payload.isFixed : false,
            fixedBillKey: payload.kind === 'EXPENSE' ? expense.fixedBillId : undefined,
            goalId: linkedGoalId ?? null,
            goalMovementId: linkedMovId ?? null,
            notes: payload.notes ?? null,
          }),
        recurrence,
        prevSnapshot,
        // Remove só este lançamento: outros criados em sequência podem já estar salvos
        () =>
          setFinanceData((prev) => {
            const monthRec = prev.months[targetMonthKey];
            if (!monthRec) return prev;
            return {
              ...prev,
              goals: syncGoalsWithExpense(prev.goals, expense, { remove: true }),
              months: {
                ...prev.months,
                [targetMonthKey]: {
                  ...monthRec,
                  incomes: monthRec.incomes.filter((i) => i.id !== id),
                  expenses: monthRec.expenses.filter((e) => e.id !== id),
                },
              },
            };
          }),
      );
    }
  };

  const toggleTransactionStatus = (kind: 'INCOME' | 'EXPENSE', id: string) => {
    const prevSnapshot = financeData;
    const currentMonthRec = financeData.months[selectedMonthKey];
    const currentTx =
      kind === 'INCOME'
        ? currentMonthRec?.incomes.find((i) => i.id === id)
        : currentMonthRec?.expenses.find((e) => e.id === id);
    const nextStatus = currentTx?.status === 'PAGO' ? 'PENDENTE' : 'PAGO';
    const nextPaidDate =
      nextStatus === 'PAGO'
        ? kind === 'INCOME'
          ? (currentTx as IncomeItem | undefined)?.date ?? null
          : (currentTx as ExpenseItem | undefined)?.dueDate ?? null
        : null;
    const newMovId =
      kind === 'EXPENSE' &&
      (currentTx as ExpenseItem | undefined)?.goalId &&
      !(currentTx as ExpenseItem | undefined)?.goalMovementId
        ? isCloudSession
          ? makeCloudUuid()
          : `mov-tx-${id}`
        : (currentTx as ExpenseItem | undefined)?.goalMovementId;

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
                      status: nextStatus,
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
        const nextExp: ExpenseItem = {
          ...exp,
          status: nextStatus,
          paidDate: nextStatus === 'PAGO' ? exp.dueDate : undefined,
          goalMovementId: newMovId,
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

    if (isCloudSession && isUuidString(id)) {
      persistCloud(
        'Alternar status de pagamento',
        () =>
          syncApiRequest('/api/data/transactions', 'PATCH', {
            id,
            status: nextStatus,
            paidDate: nextPaidDate,
            ...(kind === 'EXPENSE' && newMovId && isUuidString(newMovId)
              ? { goalMovementId: newMovId }
              : {}),
          }),
        () => setFinanceData(prevSnapshot),
      );
    }
  };

  const updateTransaction = (
    kind: 'INCOME' | 'EXPENSE',
    id: string,
    updates: TransactionUpdates,
    scope: RecurrenceScope = 'single',
  ) => {
    const prevSnapshot = financeData;
    const currentExpense =
      kind === 'EXPENSE'
        ? financeData.months[selectedMonthKey]?.expenses.find((exp) => exp.id === id)
        : undefined;
    const recurrenceEdit = currentExpense
      ? planExpenseEdit(
          financeData,
          currentExpense,
          applyExpenseUpdates(currentExpense, updates),
          scope,
          recurrenceContext(),
        )
      : undefined;
    const recurrence = recurrenceEdit?.changes ?? EMPTY_RECURRENCE_CHANGES;
    const nextFixedBillId = recurrenceEdit?.after.fixedBillId;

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
                      paymentMethod: updates.paymentMethod ?? inc.paymentMethod,
                      description:
                        updates.description !== undefined &&
                        updates.description.trim()
                          ? updates.description.trim()
                          : inc.description,
                      category:
                        updates.category !== undefined
                          ? (updates.category as IncomeCategory)
                          : inc.category,
                      ...(updates.notes !== undefined
                        ? { notes: updates.notes || undefined }
                        : {}),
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
          ? (exp.goalMovementId ?? (isCloudSession ? makeCloudUuid() : `mov-tx-${exp.id}`))
          : undefined;
        const nextExp: ExpenseItem = {
          ...applyExpenseUpdates(exp, updates),
          fixedBillId: nextFixedBillId ?? exp.fixedBillId,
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

      return applyRecurrenceChanges(
        {
          ...prev,
          goals: nextGoals,
          months: {
            ...prev.months,
            [selectedMonthKey]: {
              ...monthRec,
              expenses: nextExpenses,
            },
          },
        },
        recurrence,
      );
    });

    if (isCloudSession && isUuidString(id)) {
      persistWithRecurrence(
        'Editar lançamento',
        () =>
          syncApiRequest('/api/data/transactions', 'PATCH', {
            id,
            amount: updates.amount,
            transactionDate: updates.date,
            isPlanned: updates.isPlanned,
            ...(updates.description !== undefined ? { description: updates.description } : {}),
            ...(updates.category !== undefined ? { category: updates.category } : {}),
            ...(updates.paymentMethod !== undefined
              ? { paymentMethod: updates.paymentMethod }
              : {}),
            ...(updates.isFixed !== undefined ? { isFixed: updates.isFixed } : {}),
            ...(nextFixedBillId !== currentExpense?.fixedBillId
              ? { fixedBillKey: nextFixedBillId }
              : {}),
            ...(updates.goalId !== undefined ? { goalId: updates.goalId || null } : {}),
            ...(updates.notes !== undefined ? { notes: updates.notes || null } : {}),
          }),
        recurrence,
        prevSnapshot,
      );
    }
  };

  const deleteTransaction = (
    kind: 'INCOME' | 'EXPENSE',
    id: string,
    scope: RecurrenceScope = 'single',
  ) => {
    const prevSnapshot = financeData;
    const currentExpense =
      kind === 'EXPENSE'
        ? financeData.months[selectedMonthKey]?.expenses.find((exp) => exp.id === id)
        : undefined;
    const recurrence =
      scope === 'forward' && currentExpense?.isFixed
        ? planForwardDelete(financeData, currentExpense)
        : EMPTY_RECURRENCE_CHANGES;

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

      return applyRecurrenceChanges(
        {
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
        },
        recurrence,
      );
    });

    if (isCloudSession && isUuidString(id)) {
      persistWithRecurrence(
        'Excluir lançamento',
        () => syncApiRequest(`/api/data/transactions?id=${encodeURIComponent(id)}`, 'DELETE'),
        recurrence,
        prevSnapshot,
      );
    }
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
    const prevSnapshot = financeData;
    const id = isCloudSession ? makeCloudUuid() : `goal-${Date.now()}`;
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

    if (isCloudSession) {
      persistCloud(
        `Criar meta "${payload.name}"`,
        () =>
          syncApiRequest('/api/data/goals', 'POST', {
            id,
            name: payload.name.trim(),
            category: payload.category,
            targetAmount: payload.targetAmount,
            initialBalance: payload.initialBalance ?? 0,
            deadlineMonth: payload.deadlineMonth ?? null,
            priority: payload.priority,
            color: payload.color ?? '#06b6d4',
          }),
        () => setFinanceData(prevSnapshot),
      );
    }
    return id;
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
    const prevSnapshot = financeData;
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

    if (isCloudSession && isUuidString(id)) {
      persistCloud(
        `Editar meta "${updates.name}"`,
        () =>
          syncApiRequest('/api/data/goals', 'PATCH', {
            id,
            name: updates.name.trim(),
            category: updates.category,
            targetAmount: updates.targetAmount,
            deadlineMonth: updates.deadlineMonth ?? null,
            priority: updates.priority,
          }),
        () => setFinanceData(prevSnapshot),
      );
    }
  };

  const deleteGoal = (id: string) => {
    const prevSnapshot = financeData;
    mutateFinance('Excluir meta financeira', (prev) => ({
      ...prev,
      goals: prev.goals.filter((g) => g.id !== id),
    }));

    if (isCloudSession && isUuidString(id)) {
      persistCloud(
        'Excluir meta financeira',
        () => syncApiRequest(`/api/data/goals?id=${encodeURIComponent(id)}`, 'DELETE'),
        () => setFinanceData(prevSnapshot),
      );
    }
  };

  const addGoalMovement = (payload: NewGoalMovementPayload) => {
    const prevSnapshot = financeData;
    const stamp = Date.now();
    const movId = isCloudSession ? makeCloudUuid() : `mov-${stamp}`;
    const linkedExpenseId = isCloudSession ? makeCloudUuid() : `exp-mov-${stamp}`;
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
                    id: linkedExpenseId,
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

    if (isCloudSession && isUuidString(payload.goalId)) {
      persistCloud(
        `Movimentar meta (${payload.type})`,
        () =>
          syncApiRequest('/api/data/goal-movements', 'POST', {
            id: movId,
            goalId: payload.goalId,
            monthKey: payload.monthKey,
            date: movDate,
            type: payload.type,
            amount: payload.amount,
            description: payload.description || payload.type,
            paymentMethod: payload.paymentMethod,
            ...(payload.type === 'APORTE' ? { linkedExpenseId } : {}),
          }),
        () => setFinanceData(prevSnapshot),
      );
    }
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

  const saveMonthTemplate = (template: MonthTemplate) => {
    setCustomMonthTemplates(saveCustomMonthTemplate(template));
    setLastActionNotice(`Template "${template.name}" criado.`);
  };

  const updateMonthTemplate = (template: MonthTemplate) => {
    setCustomMonthTemplates(updateCustomMonthTemplate(template));
    setLastActionNotice(`Template "${template.name}" atualizado.`);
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
    const prevSnapshot = routineData;
    const id = isCloudSession ? makeCloudUuid() : `wt-${Date.now()}`;
    const newTask: WeeklyTask = {
      id,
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

    if (isCloudSession) {
      persistCloud(
        `Adicionar tarefa "${payload.title}"`,
        () =>
          syncApiRequest('/api/data/weekly-tasks', 'POST', {
            id,
            weekStartDate,
            title: payload.title,
            category: payload.category,
            day: payload.day ?? null,
            targetCount: payload.targetCount,
            completedCount: 0,
            progressPercent: 0,
            isCompleted: false,
            priority: payload.priority,
          }),
        () => setRoutineData(prevSnapshot),
      );
    }
  };

  const toggleWeeklyTaskComplete = (id: string) => {
    const prevSnapshot = routineData;
    const current = routineData.weeklyTasks.find((t) => t.id === id);
    const nextCompleted = current ? !current.isCompleted : true;
    const nextCount = current ? (nextCompleted ? current.targetCount : 0) : 0;
    const nextPct = nextCompleted ? 100 : 0;

    mutateRoutine('Alternar conclusão de tarefa', (prev) => ({
      ...prev,
      weeklyTasks: prev.weeklyTasks.map((t) => {
        if (t.id !== id) return t;
        return {
          ...t,
          isCompleted: nextCompleted,
          completedCount: nextCount,
          progressPercent: nextPct,
        };
      }),
    }));

    if (isCloudSession && isUuidString(id)) {
      persistCloud(
        'Alternar conclusão de tarefa',
        () =>
          syncApiRequest('/api/data/weekly-tasks', 'PATCH', {
            id,
            isCompleted: nextCompleted,
            completedCount: nextCount,
            progressPercent: nextPct,
          }),
        () => setRoutineData(prevSnapshot),
      );
    }
  };

  const updateWeeklyTaskCount = (id: string, delta: number) => {
    const prevSnapshot = routineData;
    const current = routineData.weeklyTasks.find((t) => t.id === id);
    const nextCount = current
      ? Math.min(current.targetCount, Math.max(0, current.completedCount + delta))
      : 0;
    const nextPct = current
      ? Math.round((nextCount / Math.max(1, current.targetCount)) * 100)
      : 0;
    const nextCompleted = current ? nextCount >= current.targetCount : false;

    mutateRoutine('Atualizar progresso da tarefa', (prev) => ({
      ...prev,
      weeklyTasks: prev.weeklyTasks.map((t) => {
        if (t.id !== id) return t;
        return {
          ...t,
          completedCount: nextCount,
          progressPercent: nextPct,
          isCompleted: nextCompleted,
        };
      }),
    }));

    if (isCloudSession && isUuidString(id)) {
      persistCloud(
        'Atualizar progresso da tarefa',
        () =>
          syncApiRequest('/api/data/weekly-tasks', 'PATCH', {
            id,
            completedCount: nextCount,
            progressPercent: nextPct,
            isCompleted: nextCompleted,
          }),
        () => setRoutineData(prevSnapshot),
      );
    }
  };

  const editWeeklyTask = (
    id: string,
    updates: { title: string; targetCount: number; priority: TaskPriority },
  ) => {
    const prevSnapshot = routineData;
    const current = routineData.weeklyTasks.find((t) => t.id === id);
    const nextCount = current ? Math.min(current.completedCount, updates.targetCount) : 0;
    const nextPct = Math.round((nextCount / Math.max(1, updates.targetCount)) * 100);
    const nextCompleted = nextCount >= updates.targetCount;

    mutateRoutine('Editar tarefa semanal', (prev) => ({
      ...prev,
      weeklyTasks: prev.weeklyTasks.map((t) => {
        if (t.id !== id) return t;
        return {
          ...t,
          title: updates.title,
          targetCount: updates.targetCount,
          priority: updates.priority,
          completedCount: nextCount,
          progressPercent: nextPct,
          isCompleted: nextCompleted,
        };
      }),
    }));

    if (isCloudSession && isUuidString(id)) {
      persistCloud(
        'Editar tarefa semanal',
        () =>
          syncApiRequest('/api/data/weekly-tasks', 'PATCH', {
            id,
            title: updates.title,
            targetCount: updates.targetCount,
            priority: updates.priority,
            completedCount: nextCount,
            progressPercent: nextPct,
            isCompleted: nextCompleted,
          }),
        () => setRoutineData(prevSnapshot),
      );
    }
  };

  const deleteWeeklyTask = (id: string) => {
    const prevSnapshot = routineData;
    mutateRoutine('Excluir tarefa semanal', (prev) => ({
      ...prev,
      weeklyTasks: prev.weeklyTasks.filter((t) => t.id !== id),
    }));

    if (isCloudSession && isUuidString(id)) {
      persistCloud(
        'Excluir tarefa semanal',
        () => syncApiRequest(`/api/data/weekly-tasks?id=${encodeURIComponent(id)}`, 'DELETE'),
        () => setRoutineData(prevSnapshot),
      );
    }
  };

  const rolloverWeeklyTasks = () => {
    const label = 'Avançar semana';
    const nextStart = addDaysIso(weekStartDate, 7);
    const prevSnapshot = routineData;
    const prevStart = weekStartDate;
    const knownIds = new Set(
      (routineData.weekHistory?.[nextStart]?.weeklyTasks ?? []).map((t) => t.id),
    );
    // No Neon cada linha pertence a uma semana: as tarefas levadas são cópias com id próprio
    const next = switchRoutineWeek(routineData, weekStartDate, nextStart, {
      rollover: true,
      makeTaskId: isCloudSession ? makeCloudUuid : undefined,
    });

    pushUndo(label);
    setLastActionNotice(`${label} ${isCloudSession ? 'salvo no Neon.' : 'salvo localmente.'}`);
    setRoutineData(next);
    setWeekStartDateState(nextStart);

    if (isCloudSession) {
      const carried = next.weeklyTasks.filter((t) => !knownIds.has(t.id));
      if (carried.length === 0) return;
      persistCloud(
        label,
        async () => {
          for (const task of carried) {
            await syncApiRequest('/api/data/weekly-tasks', 'POST', {
              id: task.id,
              weekStartDate: nextStart,
              title: task.title,
              category: task.category,
              day: task.day ?? null,
              targetCount: task.targetCount,
              completedCount: task.completedCount,
              progressPercent: task.progressPercent,
              isCompleted: task.isCompleted,
              priority: task.priority,
              notes: task.notes,
            });
          }
        },
        () => {
          setRoutineData(prevSnapshot);
          setWeekStartDateState(prevStart);
        },
      );
      return;
    }

    reportWrite(saveRoutineData(next, activeNamespace));
    reportWrite(saveUiDates({ selectedMonthKey, weekStartDate: nextStart }, activeNamespace));
  };

  const moveWeeklyTaskToNextWeek = (id: string) => {
    const label = 'Mover tarefa para a próxima semana';
    const nextStart = addDaysIso(weekStartDate, 7);
    const prevSnapshot = routineData;
    mutateRoutine(label, (prev) => moveWeeklyTaskToWeek(prev, id, nextStart));

    if (isCloudSession && isUuidString(id)) {
      persistCloud(
        label,
        () =>
          syncApiRequest('/api/data/weekly-tasks', 'PATCH', { id, weekStartDate: nextStart }),
        () => setRoutineData(prevSnapshot),
      );
    }
  };

  const toggleHabitDay = (habitId: string, day: DayOfWeek) => {
    const prevSnapshot = routineData;
    const currentHabit = routineData.dailyTasks.find((h) => h.id === habitId);
    const nextCompleted = currentHabit ? !currentHabit.days[day] : true;

    mutateRoutine('Alternar hábito diário', (prev) => ({
      ...prev,
      dailyTasks: prev.dailyTasks.map((h) =>
        h.id === habitId
          ? { ...h, days: { ...h.days, [day]: nextCompleted } }
          : h,
      ),
    }));

    if (isCloudSession && isUuidString(habitId)) {
      persistCloud(
        'Alternar hábito diário',
        () =>
          syncApiRequest('/api/data/habit-logs', 'POST', {
            habitId,
            weekStartDate,
            dayOfWeek: day,
            completed: nextCompleted,
          }),
        () => setRoutineData(prevSnapshot),
      );
    }
  };

  const addHabit = (payload: {
    title: string;
    category: RoutineCategoryId;
    targetDaysPerWeek: number;
  }) => {
    const prevSnapshot = routineData;
    const id = isCloudSession ? makeCloudUuid() : `dh-${Date.now()}`;
    const order = routineData.dailyTasks.length + 1;
    const newHabit: DailyHabit = {
      id,
      order,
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

    if (isCloudSession) {
      persistCloud(
        `Adicionar hábito "${payload.title}"`,
        () =>
          syncApiRequest('/api/data/daily-habits', 'POST', {
            id,
            sortOrder: order,
            title: payload.title,
            category: payload.category,
            targetDaysPerWeek: payload.targetDaysPerWeek,
          }),
        () => setRoutineData(prevSnapshot),
      );
    }
  };

  const deleteHabit = (habitId: string) => {
    const prevSnapshot = routineData;
    mutateRoutine('Excluir hábito', (prev) => ({
      ...prev,
      dailyTasks: prev.dailyTasks.filter((h) => h.id !== habitId),
    }));

    if (isCloudSession && isUuidString(habitId)) {
      persistCloud(
        'Excluir hábito',
        () => syncApiRequest(`/api/data/daily-habits?id=${encodeURIComponent(habitId)}`, 'DELETE'),
        () => setRoutineData(prevSnapshot),
      );
    }
  };

  const saveScheduleBlock = (block: ScheduleBlock) => {
    const prevSnapshot = routineData;
    const exists = routineData.blocks.some((b) => b.id === block.id);
    const normalizedBlock: ScheduleBlock =
      !exists && isCloudSession && !isUuidString(block.id)
        ? { ...block, id: makeCloudUuid() }
        : block;

    mutateRoutine(`Salvar bloco "${normalizedBlock.title}"`, (prev) => ({
      ...prev,
      blocks: exists
        ? prev.blocks.map((b) => (b.id === normalizedBlock.id ? normalizedBlock : b))
        : [...prev.blocks, normalizedBlock],
    }));

    if (isCloudSession) {
      if (exists && isUuidString(normalizedBlock.id)) {
        persistCloud(
          `Atualizar bloco "${normalizedBlock.title}"`,
          () =>
            syncApiRequest('/api/data/schedule-blocks', 'PATCH', {
              id: normalizedBlock.id,
              day: normalizedBlock.day,
              startTime: normalizedBlock.startTime,
              durationSlots: normalizedBlock.durationSlots,
              title: normalizedBlock.title,
              category: normalizedBlock.category,
              notes: normalizedBlock.notes ?? null,
            }),
          () => setRoutineData(prevSnapshot),
        );
      } else {
        persistCloud(
          `Criar bloco "${normalizedBlock.title}"`,
          () =>
            syncApiRequest('/api/data/schedule-blocks', 'POST', {
              id: normalizedBlock.id,
              day: normalizedBlock.day,
              startTime: normalizedBlock.startTime,
              durationSlots: normalizedBlock.durationSlots,
              title: normalizedBlock.title,
              category: normalizedBlock.category,
              notes: normalizedBlock.notes ?? null,
            }),
          () => setRoutineData(prevSnapshot),
        );
      }
    }
  };

  const deleteScheduleBlock = (blockId: string) => {
    const prevSnapshot = routineData;
    mutateRoutine('Excluir bloco da grade', (prev) => ({
      ...prev,
      blocks: prev.blocks.filter((b) => b.id !== blockId),
    }));

    if (isCloudSession && isUuidString(blockId)) {
      persistCloud(
        'Excluir bloco da grade',
        () => syncApiRequest(`/api/data/schedule-blocks?id=${encodeURIComponent(blockId)}`, 'DELETE'),
        () => setRoutineData(prevSnapshot),
      );
    }
  };

  const saveDatedMilestone = (milestone: DatedMilestone) => {
    const prevSnapshot = routineData;
    const exists = (routineData.datedMilestones ?? []).some((m) => m.id === milestone.id);
    const item: DatedMilestone =
      !exists && isCloudSession && !isUuidString(milestone.id)
        ? { ...milestone, id: makeCloudUuid() }
        : milestone;
    const label = `${exists ? 'Atualizar' : 'Criar'} marco "${item.title}"`;

    mutateRoutine(label, (prev) => {
      const list = prev.datedMilestones ?? [];
      return {
        ...prev,
        datedMilestones: exists
          ? list.map((m) => (m.id === item.id ? item : m))
          : [...list, item],
      };
    });

    if (isCloudSession) {
      persistCloud(
        label,
        () =>
          syncApiRequest('/api/data/dated-milestones', exists ? 'PATCH' : 'POST', {
            ...item,
            notes: item.notes ?? null,
          }),
        () => setRoutineData(prevSnapshot),
      );
    }
  };

  const deleteDatedMilestone = (milestoneId: string) => {
    const prevSnapshot = routineData;
    mutateRoutine('Excluir marco', (prev) => ({
      ...prev,
      datedMilestones: (prev.datedMilestones ?? []).filter((m) => m.id !== milestoneId),
    }));

    if (isCloudSession && isUuidString(milestoneId)) {
      persistCloud(
        'Excluir marco',
        () =>
          syncApiRequest(
            `/api/data/dated-milestones?id=${encodeURIComponent(milestoneId)}`,
            'DELETE',
          ),
        () => setRoutineData(prevSnapshot),
      );
    }
  };

  const mutateRoutineCategories = (
    label: string,
    scope: RoutineCategoryScope,
    update: (current: RoutineCategoryMap) => RoutineCategoryMap,
  ) => {
    const prevSnapshot = routineData;
    const next = updateCategoriesInScope(routineData, scope, update);
    mutateRoutine(label, (prev) => ({ ...prev, ...next }));

    if (isCloudSession) {
      persistCloud(
        label,
        () =>
          syncApiRequest('/api/data/preferences', 'PATCH', {
            routineCategories: packRoutineCategories(next),
          }),
        () => setRoutineData(prevSnapshot),
      );
    }
  };

  const updateRoutineCategory = (
    id: RoutineCategoryId,
    updates: { label: string; color: string },
    scope: RoutineCategoryScope = 'weekly',
  ) => {
    mutateRoutineCategories('Atualizar categoria da rotina', scope, (current) => ({
      ...current,
      [id]: { ...current[id], label: updates.label, color: updates.color },
    }));
  };

  const addRoutineCategory = (
    payload: { label: string; color: string },
    scope: RoutineCategoryScope = 'weekly',
  ): RoutineCategoryId | null => {
    const trimmed = payload.label.trim();
    if (!trimmed) return null;
    const slug = trimmed
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 24);
    const baseId = slug || 'CUSTOM';
    const taken = { ...routineData.categories, ...routineData.dailyCategories };
    let id: RoutineCategoryId = baseId;
    let suffix = 2;
    while (id in taken) {
      id = `${baseId}_${suffix}`;
      suffix += 1;
    }

    mutateRoutineCategories('Criar categoria da rotina', scope, (current) => ({
      ...current,
      [id]: {
        id,
        label: trimmed,
        color: payload.color || '#0891b2',
        bgClass: 'bg-cyan-100',
        textClass: 'text-cyan-800',
      },
    }));
    return id;
  };

  const deleteRoutineCategory = (
    id: RoutineCategoryId,
    scope: RoutineCategoryScope = 'weekly',
  ) => {
    const current = scope === 'daily' ? getDailyCategories(routineData) : routineData.categories;
    if (Object.keys(current).length <= 1 || !(id in current)) return;
    mutateRoutineCategories('Remover categoria da rotina', scope, (map) => {
      const next = { ...map };
      delete next[id];
      return next;
    });
  };

  const togglePlanItem = (planId: string, itemId: string) => {
    const prevSnapshot = routineData;
    const targetPlan = routineData.trainingAndStudyPlans.find((p) => p.id === planId);
    const targetIndex = targetPlan?.items.findIndex((i) => i.id === itemId) ?? -1;
    const targetItem = targetIndex >= 0 ? targetPlan?.items[targetIndex] : undefined;
    const nextCompleted = targetItem ? !targetItem.completed : true;
    const effectiveId =
      isCloudSession && !isUuidString(itemId) ? makeCloudUuid() : itemId;

    mutateRoutine('Alternar item do plano', (prev) => ({
      ...prev,
      trainingAndStudyPlans: prev.trainingAndStudyPlans.map((plan) =>
        plan.id === planId
          ? {
              ...plan,
              items: plan.items.map((item) =>
                item.id === itemId
                  ? { ...item, id: effectiveId, completed: nextCompleted }
                  : item,
              ),
            }
          : plan,
      ),
    }));

    if (isCloudSession && targetPlan && targetItem) {
      const endpoint =
        targetPlan.type === 'ESTUDO' ? '/api/data/study-items' : '/api/data/training-items';
      persistCloud(
        'Alternar item do plano',
        () =>
          syncApiRequest(endpoint, 'PATCH', {
            id: effectiveId,
            completed: nextCompleted,
            planTitle: targetPlan.title,
            ...(targetPlan.type !== 'ESTUDO' ? { planType: targetPlan.type } : {}),
            scheduleDays: targetPlan.scheduleDays,
            durationMinutes: targetPlan.durationMinutes,
            focus: targetPlan.focus,
            name: targetItem.name,
            details: targetItem.details,
            sortOrder: Math.max(0, targetIndex),
          }),
        () => setRoutineData(prevSnapshot),
      );
    }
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
    const prevSnapshot = routineData;
    const targetPlan = routineData.trainingAndStudyPlans.find((p) => p.id === planId);
    mutateRoutine('Excluir plano de treino/estudo', (prev) => ({
      ...prev,
      trainingAndStudyPlans: prev.trainingAndStudyPlans.filter(
        (p) => p.id !== planId,
      ),
    }));

    if (isCloudSession && targetPlan) {
      const endpoint =
        targetPlan.type === 'ESTUDO' ? '/api/data/study-items' : '/api/data/training-items';
      const idsToDelete = targetPlan.items.map((i) => i.id).filter(isUuidString);
      if (idsToDelete.length > 0) {
        persistCloud(
          'Excluir plano de treino/estudo',
          () =>
            Promise.all(
              idsToDelete.map((itemId) =>
                syncApiRequest(`${endpoint}?id=${encodeURIComponent(itemId)}`, 'DELETE'),
              ),
            ),
          () => setRoutineData(prevSnapshot),
        );
      }
    }
  };

  const addPlanItem = (
    planId: string,
    name: string,
    details: string,
    completed = false,
  ) => {
    const prevSnapshot = routineData;
    const targetPlan = routineData.trainingAndStudyPlans.find((p) => p.id === planId);
    const itemId = isCloudSession ? makeCloudUuid() : `item-${Date.now()}`;
    const trimmedName = name.trim();
    const trimmedDetails = details.trim() || 'A executar';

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
                  name: trimmedName,
                  details: trimmedDetails,
                  completed,
                },
              ],
            }
          : plan,
      ),
    }));

    if (isCloudSession && targetPlan) {
      const endpoint =
        targetPlan.type === 'ESTUDO' ? '/api/data/study-items' : '/api/data/training-items';
      persistCloud(
        'Adicionar item ao plano',
        () =>
          syncApiRequest(endpoint, 'POST', {
            id: itemId,
            planTitle: targetPlan.title,
            ...(targetPlan.type !== 'ESTUDO' ? { planType: targetPlan.type } : {}),
            scheduleDays: targetPlan.scheduleDays,
            durationMinutes: targetPlan.durationMinutes,
            focus: targetPlan.focus,
            name: trimmedName,
            details: trimmedDetails,
            completed,
            sortOrder: targetPlan.items.length,
          }),
        () => setRoutineData(prevSnapshot),
      );
    }
  };

  const editPlanItem = (
    planId: string,
    itemId: string,
    updates: { name: string; details: string },
  ) => {
    const prevSnapshot = routineData;
    const targetPlan = routineData.trainingAndStudyPlans.find((p) => p.id === planId);
    const targetIndex = targetPlan?.items.findIndex((i) => i.id === itemId) ?? -1;
    const targetItem = targetIndex >= 0 ? targetPlan?.items[targetIndex] : undefined;
    const effectiveId =
      isCloudSession && !isUuidString(itemId) ? makeCloudUuid() : itemId;
    const nextName = updates.name.trim() || targetItem?.name || '';
    const nextDetails = updates.details.trim();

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
                      id: effectiveId,
                      name: nextName || item.name,
                      details: nextDetails,
                    }
                  : item,
              ),
            }
          : plan,
      ),
    }));

    if (isCloudSession && targetPlan && targetItem) {
      const endpoint =
        targetPlan.type === 'ESTUDO' ? '/api/data/study-items' : '/api/data/training-items';
      persistCloud(
        'Editar item do plano',
        () =>
          syncApiRequest(endpoint, 'PATCH', {
            id: effectiveId,
            name: nextName,
            details: nextDetails,
            planTitle: targetPlan.title,
            ...(targetPlan.type !== 'ESTUDO' ? { planType: targetPlan.type } : {}),
            scheduleDays: targetPlan.scheduleDays,
            durationMinutes: targetPlan.durationMinutes,
            focus: targetPlan.focus,
            completed: Boolean(targetItem.completed),
            sortOrder: Math.max(0, targetIndex),
          }),
        () => setRoutineData(prevSnapshot),
      );
    }
  };

  const deletePlanItem = (planId: string, itemId: string) => {
    const prevSnapshot = routineData;
    const targetPlan = routineData.trainingAndStudyPlans.find((p) => p.id === planId);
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

    if (isCloudSession && targetPlan && isUuidString(itemId)) {
      const endpoint =
        targetPlan.type === 'ESTUDO' ? '/api/data/study-items' : '/api/data/training-items';
      persistCloud(
        'Excluir item do plano',
        () => syncApiRequest(`${endpoint}?id=${encodeURIComponent(itemId)}`, 'DELETE'),
        () => setRoutineData(prevSnapshot),
      );
    }
  };

  const addPerformanceGoal = (payload: {
    title: string;
    area: PerformanceArea;
    metricLabel: string;
    targetValue: number;
    unit: string;
    deadline: string;
  }) => {
    const prevSnapshot = routineData;
    const id = isCloudSession ? makeCloudUuid() : `pgoal-${Date.now()}`;
    const newGoal = {
      id,
      title: payload.title.trim(),
      area: payload.area,
      metricLabel: payload.metricLabel.trim() || 'Progresso',
      currentValue: 0,
      targetValue: Math.max(1, payload.targetValue || 1),
      unit: payload.unit.trim() || 'un',
      deadline: payload.deadline || '2026-12-31',
      status: 'EM_ANDAMENTO' as const,
    };
    mutateRoutine(`Criar meta "${payload.title}"`, (prev) => ({
      ...prev,
      performanceGoals: [...prev.performanceGoals, newGoal],
    }));

    if (isCloudSession) {
      persistCloud(
        `Criar meta "${payload.title}"`,
        () => syncApiRequest('/api/data/performance-goals', 'POST', newGoal),
        () => setRoutineData(prevSnapshot),
      );
    }
    return id;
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
    const prevSnapshot = routineData;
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

    if (isCloudSession && isUuidString(goalId)) {
      persistCloud(
        `Editar meta "${updates.title}"`,
        () =>
          syncApiRequest('/api/data/performance-goals', 'PATCH', {
            id: goalId,
            title: updates.title.trim(),
            metricLabel: updates.metricLabel.trim() || 'Progresso',
            targetValue: Math.max(1, updates.targetValue || 1),
            unit: updates.unit.trim() || 'un',
            deadline: updates.deadline,
          }),
        () => setRoutineData(prevSnapshot),
      );
    }
  };

  const deletePerformanceGoal = (goalId: string) => {
    const prevSnapshot = routineData;
    mutateRoutine('Excluir meta de performance', (prev) => ({
      ...prev,
      performanceGoals: prev.performanceGoals.filter((g) => g.id !== goalId),
    }));

    if (isCloudSession && isUuidString(goalId)) {
      persistCloud(
        'Excluir meta de performance',
        () => syncApiRequest(`/api/data/performance-goals?id=${encodeURIComponent(goalId)}`, 'DELETE'),
        () => setRoutineData(prevSnapshot),
      );
    }
  };

  const updateScheduleHours = (startTime: TimeSlot, endTime: TimeSlot) => {
    const prevSnapshot = routineData;
    mutateRoutine('Ajustar horário da grade semanal', (prev) => ({
      ...prev,
      scheduleStartTime: startTime,
      scheduleEndTime: endTime,
    }));

    if (isCloudSession) {
      persistCloud(
        'Ajustar horário da grade semanal',
        () =>
          syncApiRequest('/api/data/preferences', 'PATCH', {
            scheduleStartTime: startTime,
            scheduleEndTime: endTime,
          }),
        () => setRoutineData(prevSnapshot),
      );
    }
  };

  const updatePerformanceGoal = (
    goalId: string,
    updates: { currentValue: number; status: GoalStatus },
  ) => {
    const prevSnapshot = routineData;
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

    if (isCloudSession && isUuidString(goalId)) {
      persistCloud(
        'Atualizar meta de performance',
        () =>
          syncApiRequest('/api/data/performance-goals', 'PATCH', {
            id: goalId,
            currentValue: updates.currentValue,
            status: updates.status,
          }),
        () => setRoutineData(prevSnapshot),
      );
    }
  };

  const syncRoadmap = (label: string, nextRoadmap: typeof routineData.roadmap) => {
    const prevSnapshot = routineData;
    mutateRoutine(label, (prev) => ({
      ...prev,
      roadmap: nextRoadmap,
    }));

    if (isCloudSession) {
      persistCloud(
        label,
        () => syncApiRequest('/api/data/preferences', 'PATCH', { roadmap: nextRoadmap }),
        () => setRoutineData(prevSnapshot),
      );
    }
  };

  const toggleRoadmapMilestone = (phaseId: string, milestoneId: string) => {
    const nextRoadmap = routineData.roadmap.map((phase) =>
      phase.id === phaseId
        ? {
            ...phase,
            milestones: phase.milestones.map((ms) => {
              if (ms.id !== milestoneId) return ms;
              const subs = ms.subMilestones ?? [];
              if (subs.length > 0) {
                const nextAllDone = !subs.every((s) => s.completed);
                return {
                  ...ms,
                  completed: nextAllDone,
                  subMilestones: subs.map((s) => ({ ...s, completed: nextAllDone })),
                };
              }
              return { ...ms, completed: !ms.completed };
            }),
          }
        : phase,
    );
    syncRoadmap('Alternar marco do roadmap', nextRoadmap);
  };

  const addRoadmapPhase = (payload: { phase: string; title: string; period: string }) => {
    const title = payload.title.trim();
    if (!title) return;
    const nextRoadmap = [
      ...routineData.roadmap,
      {
        id: `phase-${Date.now()}`,
        phase: payload.phase.trim() || `Etapa ${routineData.roadmap.length + 1}`,
        title,
        period: payload.period.trim() || 'Em aberto',
        milestones: [],
      },
    ];
    syncRoadmap('Adicionar etapa no roadmap', nextRoadmap);
  };

  const editRoadmapPhase = (
    phaseId: string,
    updates: { phase: string; title: string; period: string },
  ) => {
    const title = updates.title.trim();
    if (!title) return;
    const nextRoadmap = routineData.roadmap.map((p) =>
      p.id === phaseId
        ? {
            ...p,
            phase: updates.phase.trim() || p.phase,
            title,
            period: updates.period.trim() || p.period,
          }
        : p,
    );
    syncRoadmap('Editar etapa do roadmap', nextRoadmap);
  };

  const deleteRoadmapPhase = (phaseId: string) => {
    const nextRoadmap = routineData.roadmap.filter((p) => p.id !== phaseId);
    syncRoadmap('Excluir etapa do roadmap', nextRoadmap);
  };

  const addRoadmapMilestone = (
    phaseId: string,
    payload: { title: string; category?: RoutineCategoryId },
  ) => {
    const title = payload.title.trim();
    if (!title) return;
    const firstCat = (Object.keys(routineData.categories)[0] ?? 'PLANEJAMENTO') as RoutineCategoryId;
    const nextRoadmap = routineData.roadmap.map((phase) =>
      phase.id === phaseId
        ? {
            ...phase,
            milestones: [
              ...phase.milestones,
              {
                id: `ms-${Date.now()}`,
                title,
                completed: false,
                category: payload.category ?? firstCat,
                subMilestones: [],
              },
            ],
          }
        : phase,
    );
    syncRoadmap('Adicionar marco no roadmap', nextRoadmap);
  };

  const editRoadmapMilestone = (phaseId: string, milestoneId: string, title: string) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    const nextRoadmap = routineData.roadmap.map((phase) =>
      phase.id === phaseId
        ? {
            ...phase,
            milestones: phase.milestones.map((ms) =>
              ms.id === milestoneId ? { ...ms, title: trimmed } : ms,
            ),
          }
        : phase,
    );
    syncRoadmap('Editar marco do roadmap', nextRoadmap);
  };

  const reorderRoadmapMilestone = (
    phaseId: string,
    milestoneId: string,
    direction: 'up' | 'down',
  ) => {
    const nextRoadmap = routineData.roadmap.map((phase) => {
      if (phase.id !== phaseId) return phase;
      const idx = phase.milestones.findIndex((m) => m.id === milestoneId);
      if (idx < 0) return phase;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= phase.milestones.length) return phase;
      const copy = [...phase.milestones];
      const [moved] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, moved);
      return { ...phase, milestones: copy };
    });
    syncRoadmap('Reordenar marcos do roadmap', nextRoadmap);
  };

  const deleteRoadmapMilestone = (phaseId: string, milestoneId: string) => {
    const nextRoadmap = routineData.roadmap.map((phase) =>
      phase.id === phaseId
        ? {
            ...phase,
            milestones: phase.milestones.filter((ms) => ms.id !== milestoneId),
          }
        : phase,
    );
    syncRoadmap('Remover marco do roadmap', nextRoadmap);
  };

  const addRoadmapSubMilestone = (phaseId: string, milestoneId: string, title: string) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    const nextRoadmap = routineData.roadmap.map((phase) =>
      phase.id === phaseId
        ? {
            ...phase,
            milestones: phase.milestones.map((ms) => {
              if (ms.id !== milestoneId) return ms;
              const nextSubs = [
                ...(ms.subMilestones ?? []),
                { id: `sub-${Date.now()}`, title: trimmed, completed: false },
              ];
              return {
                ...ms,
                subMilestones: nextSubs,
                completed: nextSubs.every((s) => s.completed),
              };
            }),
          }
        : phase,
    );
    syncRoadmap('Adicionar submarco no roadmap', nextRoadmap);
  };

  const toggleRoadmapSubMilestone = (phaseId: string, milestoneId: string, subId: string) => {
    const nextRoadmap = routineData.roadmap.map((phase) =>
      phase.id === phaseId
        ? {
            ...phase,
            milestones: phase.milestones.map((ms) => {
              if (ms.id !== milestoneId) return ms;
              const nextSubs = (ms.subMilestones ?? []).map((sub) =>
                sub.id === subId ? { ...sub, completed: !sub.completed } : sub,
              );
              return {
                ...ms,
                subMilestones: nextSubs,
                completed: nextSubs.length > 0 ? nextSubs.every((s) => s.completed) : ms.completed,
              };
            }),
          }
        : phase,
    );
    syncRoadmap('Alternar submarco do roadmap', nextRoadmap);
  };

  const deleteRoadmapSubMilestone = (phaseId: string, milestoneId: string, subId: string) => {
    const nextRoadmap = routineData.roadmap.map((phase) =>
      phase.id === phaseId
        ? {
            ...phase,
            milestones: phase.milestones.map((ms) => {
              if (ms.id !== milestoneId) return ms;
              const nextSubs = (ms.subMilestones ?? []).filter((sub) => sub.id !== subId);
              return {
                ...ms,
                subMilestones: nextSubs,
                completed: nextSubs.length > 0 ? nextSubs.every((s) => s.completed) : ms.completed,
              };
            }),
          }
        : phase,
    );
    syncRoadmap('Remover submarco do roadmap', nextRoadmap);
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
    setLastActionNotice(`Template "${newTpl.name}" salvo.`);
  };

  const saveWeekTemplate = (template: WeekTemplate) => {
    setCustomWeekTemplates(saveCustomWeekTemplate(template));
    setLastActionNotice(`Template "${template.name}" criado.`);
  };

  const updateWeekTemplate = (template: WeekTemplate) => {
    setCustomWeekTemplates(updateCustomWeekTemplate(template));
    setLastActionNotice(`Template "${template.name}" atualizado.`);
  };

  const deleteWeekTemplate = (id: string) => {
    setCustomWeekTemplates(deleteCustomWeekTemplate(id));
    setLastActionNotice('Template de semana excluído.');
  };

  const resetRoutine = () => {
    createBackupBeforeDestructive('Reset de rotina');
    pushUndo('Restaurar rotina');
    const weekStart = getCurrentWeekStartDate(accountProfile.timezone);
    setWeekStartDate(weekStart);
    // Marcos datados não fazem parte da semana, então sobrevivem à restauração dela
    const empty = {
      ...createEmptyRoutineWeekData(),
      datedMilestones: routineData.datedMilestones ?? [],
    };
    setRoutineData(empty);
    reportWrite(saveRoutineData(empty, activeNamespace));
  };

  // --- Preferences & Account Actions ---

  const toggleDashboardWidget = (widgetId: DashboardWidgetId) => {
    const prevSnapshot = dashboardConfig;
    const next: DashboardConfig = {
      ...dashboardConfig,
      widgets: {
        ...dashboardConfig.widgets,
        [widgetId]: !dashboardConfig.widgets[widgetId],
      },
    };
    setDashboardConfig(next);
    if (isCloudSession) {
      persistCloud(
        'Atualizar widgets do dashboard',
        () => syncApiRequest('/api/data/preferences', 'PATCH', { dashboardConfig: next }),
        () => setDashboardConfig(prevSnapshot),
      );
      return;
    }
    reportWrite(saveDashboardConfig(next, activeNamespace));
  };

  const changeDashboardChartType = <
    K extends keyof DashboardConfig['chartTypes'],
  >(
    key: K,
    value: DashboardConfig['chartTypes'][K],
  ) => {
    const prevSnapshot = dashboardConfig;
    const next: DashboardConfig = {
      ...dashboardConfig,
      chartTypes: {
        ...dashboardConfig.chartTypes,
        [key]: value,
      },
    };
    setDashboardConfig(next);
    if (isCloudSession) {
      persistCloud(
        'Atualizar gráficos do dashboard',
        () => syncApiRequest('/api/data/preferences', 'PATCH', { dashboardConfig: next }),
        () => setDashboardConfig(prevSnapshot),
      );
      return;
    }
    reportWrite(saveDashboardConfig(next, activeNamespace));
  };

  const updateDashboardColors = (updates: {
    seriesColors?: Partial<NonNullable<DashboardConfig['seriesColors']>>;
    categoryColors?: Partial<NonNullable<DashboardConfig['categoryColors']>>;
  }) => {
    const prevSnapshot = dashboardConfig;
    const next: DashboardConfig = {
      ...dashboardConfig,
      seriesColors: updates.seriesColors
        ? { ...(dashboardConfig.seriesColors ?? {}), ...updates.seriesColors }
        : dashboardConfig.seriesColors,
      categoryColors: updates.categoryColors
        ? { ...(dashboardConfig.categoryColors ?? {}), ...updates.categoryColors }
        : dashboardConfig.categoryColors,
    };
    setDashboardConfig(next);
    if (isCloudSession) {
      persistCloud(
        'Atualizar cores dos gráficos',
        () => syncApiRequest('/api/data/preferences', 'PATCH', { dashboardConfig: next }),
        () => setDashboardConfig(prevSnapshot),
      );
      return;
    }
    reportWrite(saveDashboardConfig(next, activeNamespace));
  };

  const resetDashboard = () => {
    const prevSnapshot = dashboardConfig;
    if (isCloudSession) {
      setDashboardConfig(DEFAULT_DASHBOARD_CONFIG);
      persistCloud(
        'Restaurar layout do dashboard',
        () =>
          syncApiRequest('/api/data/preferences', 'PATCH', {
            dashboardConfig: DEFAULT_DASHBOARD_CONFIG,
          }),
        () => setDashboardConfig(prevSnapshot),
      );
      return;
    }
    setDashboardConfig(resetDashboardConfig(activeNamespace));
  };

  const updatePerformancePrefs = (updates: Partial<PerformancePreferences>) => {
    const prevSnapshot = performancePrefs;
    const next = { ...performancePrefs, ...updates };
    setPerformancePrefs(next);
    if (isCloudSession) {
      persistCloud(
        'Atualizar regras e metas',
        () => syncApiRequest('/api/data/preferences', 'PATCH', updates),
        () => setPerformancePrefs(prevSnapshot),
      );
      return;
    }
    reportWrite(savePerformancePrefs(next, activeNamespace));
  };

  const resetPerformance = () => {
    const prevSnapshot = performancePrefs;
    if (isCloudSession) {
      setPerformancePrefs(DEFAULT_PERFORMANCE_PREFS);
      persistCloud(
        'Restaurar regras e metas',
        () => syncApiRequest('/api/data/preferences', 'PATCH', DEFAULT_PERFORMANCE_PREFS),
        () => setPerformancePrefs(prevSnapshot),
      );
      return;
    }
    setPerformancePrefs(resetPerformancePrefs(activeNamespace));
  };

  // --- Multi-Workspace (Pessoal CPF vs. Business CNPJ) ---

  const defaultPersonalWs = createDefaultPersonalWorkspace(accountProfile.displayName);

  const workspaces: WorkspaceSummary[] = (() => {
    const hasPersonal = remoteWorkspaces.some((w) => w.type === 'personal');
    if (remoteWorkspaces.length === 0) return [defaultPersonalWs];
    return hasPersonal ? remoteWorkspaces : [defaultPersonalWs, ...remoteWorkspaces];
  })();

  const activeWorkspace: WorkspaceSummary =
    workspaces.find((w) => w.id === activeWorkspaceIdState) ?? workspaces[0];

  const activeWorkspaceId = activeWorkspace.id;

  const setActiveWorkspaceId = useCallback(
    (workspaceId: string) => {
      setActiveWorkspaceIdState(workspaceId);
      try {
        window.localStorage.setItem(
          `lifin-os:active-workspace:v1:${activeNamespace}`,
          workspaceId,
        );
      } catch {
        // ignore
      }
    },
    [activeNamespace],
  );

  const refreshWorkspaces = useCallback(async () => {
    if (!isCloudSession) {
      try {
        const raw = window.localStorage.getItem(
          `lifin-os:local-workspaces:v1:${activeNamespace}`,
        );
        const parsed = raw ? (JSON.parse(raw) as WorkspaceSummary[]) : [];
        if (Array.isArray(parsed)) {
          setRemoteWorkspaces(parsed);
        }
      } catch {
        setRemoteWorkspaces([]);
      }
      return;
    }

    try {
      const res = await fetch('/api/workspaces', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!res.ok) return;
      const payload = (await res.json().catch(() => null)) as {
        workspaces?: WorkspaceSummary[];
      } | null;
      if (Array.isArray(payload?.workspaces)) {
        setRemoteWorkspaces(payload.workspaces);
      }
    } catch {
      // mantém estado atual em caso de falha transitória
    }
  }, [activeNamespace, isCloudSession]);

  useEffect(() => {
    if (!isHydrated) return;
    let cancelled = false;
    void Promise.resolve().then(async () => {
      if (cancelled) return;
      try {
        const savedId = window.localStorage.getItem(
          `lifin-os:active-workspace:v1:${activeNamespace}`,
        );
        if (savedId) setActiveWorkspaceIdState(savedId);
      } catch {
        // ignore
      }
      await refreshWorkspaces();
    });
    return () => {
      cancelled = true;
    };
  }, [activeNamespace, isHydrated, refreshWorkspaces]);

  const createBusinessWorkspace = useCallback(
    async (input: {
      name: string;
      taxDocument?: string;
      seatLimit?: number;
    }): Promise<
      { ok: true; workspace: WorkspaceSummary } | { ok: false; message: string }
    > => {
      const cleanName = input.name.trim();
      if (cleanName.length < 2) {
        return { ok: false, message: 'Informe um nome de empresa válido.' };
      }

      if (isCloudSession) {
        try {
          const res = await fetch('/api/workspaces', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: cleanName,
              taxDocument: input.taxDocument?.trim() || undefined,
              seatLimit: input.seatLimit ?? 10,
            }),
          });
          const payload = (await res.json().catch(() => null)) as {
            workspace?: WorkspaceSummary;
            message?: string;
          } | null;
          if (!res.ok || !payload?.workspace) {
            return {
              ok: false,
              message: payload?.message || 'Não foi possível criar o workspace Business.',
            };
          }
          const created = payload.workspace;
          setRemoteWorkspaces((prev) => [...prev, created]);
          setActiveWorkspaceId(created.id);
          setLastActionNotice(`Workspace Business "${created.name}" criado.`);
          return { ok: true, workspace: created };
        } catch {
          return { ok: false, message: 'Falha de conexão ao criar o workspace.' };
        }
      }

      const localWs: WorkspaceSummary = {
        id: `ws-biz-${Date.now().toString(36)}`,
        name: cleanName,
        slug: slugifyWorkspaceName(cleanName, Date.now().toString(36).slice(-4)),
        type: 'business',
        taxDocument: input.taxDocument?.replace(/\D/g, '') || null,
        currency: 'BRL',
        seatLimit: input.seatLimit ?? 10,
        role: 'owner',
        memberCount: 1,
        createdAt: new Date().toISOString(),
      };
      setRemoteWorkspaces((prev) => {
        const next = [...prev, localWs];
        try {
          window.localStorage.setItem(
            `lifin-os:local-workspaces:v1:${activeNamespace}`,
            JSON.stringify(next),
          );
        } catch {
          // ignore
        }
        return next;
      });
      setActiveWorkspaceId(localWs.id);
      setLastActionNotice(`Workspace Business "${localWs.name}" criado.`);
      return { ok: true, workspace: localWs };
    },
    [activeNamespace, isCloudSession, setActiveWorkspaceId],
  );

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
    const prevSnapshot = accountProfile;
    const next = { ...accountProfile, ...updates };
    setAccountProfile(next);
    if (isCloudSession) {
      const cloudPatch: Record<string, unknown> = {};
      if (updates.displayName !== undefined && updates.displayName.trim()) {
        cloudPatch.displayName = updates.displayName.trim();
      }
      if (updates.avatarInitials !== undefined && updates.avatarInitials.trim()) {
        cloudPatch.avatarInitials = updates.avatarInitials.trim();
      }
      if (updates.timezone !== undefined) {
        cloudPatch.timezone = updates.timezone;
      }
      if (updates.language !== undefined) {
        cloudPatch.language = updates.language;
      }
      const hasAvatarUpdate = 'avatarDataUrl' in updates || 'avatarUrl' in updates;
      if (hasAvatarUpdate) {
        const nextAvatar = updates.avatarDataUrl ?? updates.avatarUrl ?? null;
        cloudPatch.avatarUrl = nextAvatar;
      }
      if (Object.keys(cloudPatch).length > 0) {
        persistCloud(
          'Atualizar perfil',
          () => syncApiRequest('/api/data/preferences', 'PATCH', cloudPatch),
          () => setAccountProfile(prevSnapshot),
        );
      }
      return;
    }
    reportWrite(saveAccountProfile(next, activeNamespace));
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
    if (!isLocalDemoAllowed()) return;
    const nextSession = beginSignIn(authSession, provider, scopeIds, state);
    setAuthSession(nextSession);
    reportWrite(saveAuthSession(nextSession));
  };

  const completeOAuthSignIn = (
    input: SignInCallbackInput & { name?: string },
  ): { ok: boolean; error?: string } => {
    if (!isLocalDemoAllowed()) {
      return { ok: false, error: 'Modo local desabilitado neste ambiente.' };
    }
    const res = completeSignIn(authSession, input);
    setAuthSession(res.session);
    reportWrite(saveAuthSession(res.session));
    if (!res.ok) {
      return { ok: false, error: res.error };
    }

    const nextNs = getNamespaceFromSession(res.session);
    loadNamespaceState(nextNs);

    const existingProfile = loadAccountProfile(nextNs);
    const hasCustomName =
      existingProfile.displayName.trim().length > 0 &&
      existingProfile.displayName !== DEFAULT_ACCOUNT_PROFILE.displayName;
    const derivedName =
      input.name?.trim() ||
      (hasCustomName
        ? existingProfile.displayName
        : res.session.email
            .split('@')[0]
            .replace(/[._-]+/g, ' ')
            .replace(/\b\w/g, (c) => c.toUpperCase()));
    const initials =
      hasCustomName && !input.name?.trim()
        ? existingProfile.avatarInitials
        : derivedName
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase() ?? '')
            .join('');

    const nextProfile: AccountProfile = {
      ...existingProfile,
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
        const now = new Date();
        const expiresAt = new Date(now.getTime() + 60 * 60 * 1000).toISOString();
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
              connectedAt: now.toISOString(),
              expiresAt,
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
    if (!isLocalDemoAllowed()) return;
    const nextSession = createDemoSession();
    setAuthSession(nextSession);
    reportWrite(saveAuthSession(nextSession));
    loadNamespaceState(getNamespaceFromSession(nextSession));
  };

  const logout = () => {
    if (isCloudSession) {
      void fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {
        // ignora erro de rede ao encerrar sessão
      });
    }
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
    const prevSnapshot = integrationsDraft;
    const next: IntegrationsDraftConfig = {
      ...integrationsDraft,
      [id]: { ...integrationsDraft[id], ...updates },
    };
    setIntegrationsDraft(next);
    if (isCloudSession) {
      persistCloud(
        'Atualizar preferências de integração',
        () =>
          syncApiRequest('/api/data/preferences', 'PATCH', {
            integrationPrefs: {
              calendar: next.calendar,
              email: next.email,
              reminders: next.reminders,
              ai: next.ai,
            },
          }),
        () => setIntegrationsDraft(prevSnapshot),
      );
      return;
    }
    reportWrite(saveIntegrationsDraft(next, activeNamespace));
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
    setIntegrationsDraft(resetIntegrationsDraft(activeNamespace));
    setPlanSubscription(resetPlanSubscription(activeNamespace));
    setLastActionNotice('Dados locais restaurados para o padrão.');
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
      if (backup.data.accountProfile) {
        const bp = backup.data.accountProfile;
        const restoredProfile: AccountProfile = {
          displayName:
            typeof bp.displayName === 'string' && bp.displayName.trim()
              ? bp.displayName.trim()
              : accountProfile.displayName,
          avatarInitials:
            typeof bp.avatarInitials === 'string' && bp.avatarInitials.trim()
              ? bp.avatarInitials.trim().slice(0, 3).toUpperCase()
              : accountProfile.avatarInitials,
          avatarDataUrl: isSafeAvatarSrc(bp.avatarDataUrl) ? bp.avatarDataUrl : undefined,
          avatarUrl: isSafeAvatarSrc(bp.avatarUrl) ? bp.avatarUrl : undefined,
          timezone:
            typeof bp.timezone === 'string' && bp.timezone.trim()
              ? bp.timezone
              : accountProfile.timezone,
          currency: 'BRL',
        };
        setAccountProfile(restoredProfile);
        reportWrite(saveAccountProfile(restoredProfile, activeNamespace));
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
        saveMonthTemplate,
        updateMonthTemplate,
        renameMonthTemplate,
        deleteMonthTemplate,
        resetFinance,

        addWeeklyTask,
        toggleWeeklyTaskComplete,
        updateWeeklyTaskCount,
        editWeeklyTask,
        deleteWeeklyTask,
        rolloverWeeklyTasks,
        moveWeeklyTaskToNextWeek,
        toggleHabitDay,
        addHabit,
        deleteHabit,
        saveScheduleBlock,
        deleteScheduleBlock,
        saveDatedMilestone,
        deleteDatedMilestone,
        updateRoutineCategory,
        addRoutineCategory,
        deleteRoutineCategory,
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
        addRoadmapPhase,
        editRoadmapPhase,
        deleteRoadmapPhase,
        addRoadmapMilestone,
        editRoadmapMilestone,
        reorderRoadmapMilestone,
        deleteRoadmapMilestone,
        addRoadmapSubMilestone,
        toggleRoadmapSubMilestone,
        deleteRoadmapSubMilestone,
        applyWeekTemplate,
        saveCurrentWeekAsTemplate,
        saveWeekTemplate,
        updateWeekTemplate,
        deleteWeekTemplate,
        resetRoutine,

        toggleDashboardWidget,
        changeDashboardChartType,
        updateDashboardColors,
        resetDashboard,
        updatePerformancePrefs,
        resetPerformance,
        isSessionChecked,
        isHydrated,
        isCloudSession,
        isSyncingCloud,
        reloadFromCloud: hydrateFromCloud,
        workspaces,
        activeWorkspace,
        activeWorkspaceId,
        setActiveWorkspaceId,
        isCreateWorkspaceOpen,
        setCreateWorkspaceOpen,
        createBusinessWorkspace,
        refreshWorkspaces,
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
