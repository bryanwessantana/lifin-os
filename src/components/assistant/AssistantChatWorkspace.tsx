'use client';

import {
  ArrowRight,
  BarChart3,
  Bot,
  CalendarPlus,
  Camera,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Clock,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  History,
  ImagePlus,
  ListChecks,
  Loader2,
  MessageSquarePlus,
  Mic,
  MoreVertical,
  PanelLeft,
  Pencil,
  Pin,
  PinOff,
  Scissors,
  SendHorizontal,
  Settings2,
  Sparkles,
  Square,
  Target,
  Trash2,
  TrendingDown,
  Undo2,
  User,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { UpgradeNotice } from '@/components/plans/FeatureGate';
import type { NewTransactionPayload } from '@/components/finance/TransactionsSection';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button, buttonClasses } from '@/components/ui/Button';
import { DatePicker } from '@/components/ui/DatePicker';
import { Input } from '@/components/ui/Input';
import { AssistantPageSkeleton } from '@/components/ui/PageSkeletons';
import { Select } from '@/components/ui/Select';
import { useLifeOs } from '@/context/LifeOsContext';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
  ROUTINE_CATEGORIES,
} from '@/lib/assistantActions';
import {
  ALLOWED_CHAT_IMAGE_MIMES,
  buildCompactChatContext,
  buildPostActionMetadata,
  CHAT_ACTION_LABELS,
  deduplicateConversationTitle,
  defaultActionTitle,
  MAX_CHAT_IMAGE_BYTES,
  type AssistantChatAction,
  type ChatHistoryTurn,
  type ChatImageMimeType,
  type PostActionLink,
  type ProposedChatAction,
} from '@/lib/assistantChat';
import {
  buildContextualQuickReplies,
  createChatFolder,
  organizeConversations,
  type ChatFolder,
} from '@/lib/assistantFolders';
import { calculateGoalProgress } from '@/lib/calculations';
import { cn } from '@/lib/cn';
import { getTodayInTimezone } from '@/lib/dateUtils';
import {
  encodeForecastNote,
  getPlanningLabel,
  isForecastFlag,
} from '@/lib/forecast';
import { formatBRL, formatDateBR, formatPercent } from '@/lib/format';
import { createLocalId } from '@/lib/ids';
import { calculateFinanceRouteMetrics } from '@/lib/metrics';
import { formatMonthPeriod, type MonthPeriod } from '@/lib/monthPeriods';
import { getMonthLabel, getMonthRecord, shiftMonthKey } from '@/lib/months';
import type { SafeAiConfigDto } from '@/lib/server/aiConfig';
import {
  describeProposalSummary,
  expandOccurrences,
  MAX_REPEAT_MONTHS,
  normalizeRepeatUntil,
  shouldShowSummary,
  summarizeProposals,
} from '@/lib/transactionProposals';
import { useAnimatedPresence } from '@/lib/useAnimatedPresence';
import { useAudioRecorder } from '@/lib/useAudioRecorder';
import type {
  ExpenseCategory,
  IncomeCategory,
  MonthKey,
  PaymentMethod,
  TransactionStatus,
} from '@/types/finance';
import {
  DAY_LABELS,
  DAYS_OF_WEEK,
  TIME_SLOTS_30MIN,
  type DayOfWeek,
  type GoalStatus,
  type RoutineCategoryId,
  type TaskPriority,
  type TimeSlot,
} from '@/types/routine';

interface StarterChipItem {
  labelPt: string;
  labelEn: string;
  promptPt: string;
  promptEn: string;
  icon: typeof Sparkles;
}

const STARTER_CHIPS: StarterChipItem[] = [
  {
    labelPt: 'Resumo do mês',
    labelEn: 'Monthly summary',
    promptPt: 'Faça um resumo financeiro executivo deste mês com sobra, pendências e pontos de atenção.',
    promptEn: 'Give me an executive financial summary for this month with surplus, pending bills, and highlights.',
    icon: BarChart3,
  },
  {
    labelPt: 'Fechar meu dia',
    labelEn: 'Close my day',
    promptPt: 'Me ajude a fechar meu dia: o que falta nos hábitos, tarefas e contas de hoje?',
    promptEn: 'Help me close my day: what is left in today’s habits, tasks, and bills?',
    icon: CheckCircle2,
  },
  {
    labelPt: 'Minhas metas',
    labelEn: 'My goals',
    promptPt: 'Como estão minhas metas financeiras e de performance? Quanto falta e quanto posso aportar este mês?',
    promptEn: 'How are my financial and performance goals doing? How much is left and how much can I contribute this month?',
    icon: Target,
  },
  {
    labelPt: 'Nova tarefa',
    labelEn: 'New task',
    promptPt: 'Quero adicionar uma tarefa prioritária na minha semana atual.',
    promptEn: 'I want to add a priority task to my current week.',
    icon: ListChecks,
  },
  {
    labelPt: 'Planejar próximo mês',
    labelEn: 'Plan next month',
    promptPt: 'Planejar próximo mês para mim com base nos meus fixos e metas.',
    promptEn: 'Plan next month for me based on my fixed bills and goals.',
    icon: CalendarPlus,
  },
  {
    labelPt: 'Onde cortar gastos',
    labelEn: 'Where to cut costs',
    promptPt: 'Analise meus gastos deste mês e preveja o que pode ser cortado para sobrar mais.',
    promptEn: 'Analyze my expenses this month and predict what can be cut to save more.',
    icon: Scissors,
  },
  {
    labelPt: 'Prever dívidas / faturas',
    labelEn: 'Forecast bills & debts',
    promptPt: 'Projete minhas faturas, contas pendentes e possíveis dívidas nos próximos meses.',
    promptEn: 'Project my credit card bills, pending payments, and potential debts over the next months.',
    icon: TrendingDown,
  },
];

const SUGGESTED_FOLDER_NAMES_PT = ['Finanças do Mês', 'Empresa', 'Planejamento'] as const;
const SUGGESTED_FOLDER_NAMES_EN = ['Monthly Finances', 'Business', 'Planning'] as const;

const IMPACT_TONE: Record<NonNullable<ProposedChatAction['impact']>, BadgeTone> = {
  alto: 'rose',
  medio: 'amber',
  baixo: 'neutral',
};

const PROVIDER_LABELS: Record<string, string> = {
  groq: 'Groq',
  gemini: 'Google Gemini',
  anthropic: 'Claude',
  openrouter: 'OpenRouter',
  local: 'Motor local',
};

interface PendingImageAttachment {
  base64: string;
  mimeType: ChatImageMimeType;
  previewUrl: string;
  fileName: string;
}

interface AppliedOutcome {
  appliedCount: number;
  summaryLines: string[];
  links?: PostActionLink[];
  followUps?: string[];
  previousConsistencyTarget?: number;
  deletedTransactions?: NewTransactionPayload[];
  undone: boolean;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  /** Preview em memória da foto enviada (não persistida no localStorage). */
  imagePreviewUrl?: string;
  hasImageAttachment?: boolean;
  insights?: string[];
  actions?: ProposedChatAction[];
  /** Período citado pelo usuário: limita o total da prévia. */
  period?: MonthPeriod;
  actionState?: 'pending' | 'applied' | 'dismissed';
  appliedOutcome?: AppliedOutcome;
  providerBadge?: string;
  warning?: string;
}

interface ChatConversation {
  id: string;
  title: string;
  updatedAt: string;
  pinned?: boolean;
  folderId?: string | null;
  messages: ChatMessage[];
}

const THREADS_KEY_PREFIX = 'lifin-os:assistant-chat:v1:';
const FOLDERS_KEY_PREFIX = 'lifin-os:assistant-folders:v1:';

function loadFolders(namespace: string): ChatFolder[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${FOLDERS_KEY_PREFIX}${namespace}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 30) as ChatFolder[];
  } catch {
    return [];
  }
}

function saveFolders(namespace: string, list: ChatFolder[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${FOLDERS_KEY_PREFIX}${namespace}`,
      JSON.stringify(list.slice(0, 30)),
    );
  } catch {
    // ignore quota errors
  }
}

function loadConversations(namespace: string): ChatConversation[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${THREADS_KEY_PREFIX}${namespace}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 20) as ChatConversation[];
  } catch {
    return [];
  }
}

function saveConversations(namespace: string, list: ChatConversation[]) {
  if (typeof window === 'undefined') return;
  try {
    // Nunca persiste data URLs de imagem no localStorage para não estourar a cota
    const light = list.slice(0, 20).map((conv) => ({
      ...conv,
      messages: conv.messages.map((m) => {
        if (!m.imagePreviewUrl) return m;
        const copy = { ...m };
        delete copy.imagePreviewUrl;
        return copy;
      }),
    }));
    window.localStorage.setItem(
      `${THREADS_KEY_PREFIX}${namespace}`,
      JSON.stringify(light),
    );
  } catch {
    // ignore quota errors
  }
}

/**
 * Lê e opcionalmente redimensiona/comprime fotos de câmera grandes (> 1.4 MB)
 * para JPEG legível de recibos dentro do limite de 4 MB.
 */
async function prepareImageAttachment(file: File): Promise<PendingImageAttachment> {
  const rawType = (file.type || '').toLowerCase();
  const normalizedType = rawType === 'image/jpg' ? 'image/jpeg' : rawType;

  const readAsDataUrl = (blob: Blob) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'));
      reader.readAsDataURL(blob);
    });

  const needsReencode =
    !(ALLOWED_CHAT_IMAGE_MIMES as readonly string[]).includes(normalizedType) ||
    file.size > 1_400_000;

  let dataUrl = await readAsDataUrl(file);
  let mimeType: ChatImageMimeType = (ALLOWED_CHAT_IMAGE_MIMES as readonly string[]).includes(
    normalizedType,
  )
    ? (normalizedType as ChatImageMimeType)
    : 'image/jpeg';

  if (needsReencode) {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(new Error('Formato de imagem inválido. Use JPEG, PNG ou WEBP.'));
      el.src = dataUrl;
    });

    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, width, height);
      dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      mimeType = 'image/jpeg';
    }
  }

  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const estimatedBytes = Math.floor((base64.length * 3) / 4);
  if (estimatedBytes > MAX_CHAT_IMAGE_BYTES) {
    throw new Error('A imagem excede o limite de 4 MB mesmo após otimização.');
  }

  return {
    base64,
    mimeType,
    previewUrl: dataUrl,
    fileName: file.name || 'comprovante.jpg',
  };
}

const ROUTINE_CATEGORY_LABELS: Record<RoutineCategoryId, string> = {
  SONO_DESCANSO: 'Sono & Descanso',
  ESPIRITUAL: 'Espiritual',
  TRABALHO: 'Trabalho',
  ESTUDOS: 'Estudos',
  TREINO_SAUDE: 'Treino & Saúde',
  ROTINA_CASA: 'Rotina & Casa',
  LAZER_SOCIAL: 'Lazer & Social',
  PLANEJAMENTO: 'Planejamento',
};

function isEditableAction(action: AssistantChatAction): boolean {
  return action.type !== 'delete_transaction' && action.type !== 'toggle_plan_item';
}

function deriveEditedActionTitle(action: AssistantChatAction, fallbackTitle: string): string {
  switch (action.type) {
    case 'create_transaction':
      if (action.repeatUntil) return defaultActionTitle(action);
      return `${action.description.trim() || 'Lançamento'} · ${formatBRL(action.amount)}`;
    case 'update_transaction':
      return action.description?.trim()
        ? `Atualizar "${action.description.trim()}"`
        : fallbackTitle;
    case 'create_goal_movement':
      return `${action.movementType === 'APORTE' ? 'Aporte' : action.movementType === 'RESGATE' ? 'Resgate' : 'Pagamento'} · ${formatBRL(action.amount)}`;
    case 'create_weekly_task':
      return action.title.trim() || fallbackTitle;
    case 'create_schedule_block':
    case 'create_dated_milestone':
      return action.title.trim() || fallbackTitle;
    case 'add_plan_item':
      return action.name.trim() || fallbackTitle;
    case 'update_consistency_target':
      return `Meta de constância para ${action.targetPercent}%`;
    default:
      return fallbackTitle;
  }
}

function describeActionDetails(action: AssistantChatAction): Array<{ label: string; value: string }> {
  switch (action.type) {
    case 'create_transaction': {
      const count = expandOccurrences(action, action.date).length;
      return [
        { label: 'Tipo', value: action.kind === 'INCOME' ? 'Entrada' : 'Saída' },
        { label: action.repeatUntil ? 'Valor mensal' : 'Valor', value: formatBRL(action.amount) },
        { label: 'Categoria', value: action.category },
        { label: 'Pagamento', value: action.paymentMethod },
        ...(action.repeatUntil
          ? [
              {
                label: 'Meses',
                value: formatMonthPeriod({
                  start: action.date.slice(0, 7) as MonthKey,
                  end: action.repeatUntil,
                }),
              },
              { label: 'Total', value: `${count}x = ${formatBRL(action.amount * count)}` },
              { label: 'Dia', value: action.date.slice(8) },
            ]
          : [{ label: 'Data', value: formatDateBR(action.date) }]),
        { label: 'Status', value: action.status === 'PAGO' ? 'Pago' : 'Pendente' },
        ...(action.isFixed ? [{ label: 'Recorrência', value: 'Conta Fixa' }] : []),
        ...(action.forecast
          ? [{ label: 'Previsão', value: getPlanningLabel(action.forecast) }]
          : []),
      ];
    }
    case 'update_transaction': {
      const rows: Array<{ label: string; value: string }> = [
        { label: 'Tipo', value: action.kind === 'INCOME' ? 'Entrada' : 'Saída' },
      ];
      if (action.description) rows.push({ label: 'Descrição', value: action.description });
      if (action.amount !== undefined) rows.push({ label: 'Novo valor', value: formatBRL(action.amount) });
      if (action.forecast !== undefined) {
        rows.push({
          label: 'Previsão',
          value: action.forecast ? getPlanningLabel(action.forecast) : 'Confirmado',
        });
      }
      if (action.status) rows.push({ label: 'Status', value: action.status === 'PAGO' ? 'Pago' : 'Pendente' });
      if (action.date) rows.push({ label: 'Data', value: formatDateBR(action.date) });
      if (action.category) rows.push({ label: 'Categoria', value: action.category });
      return rows;
    }
    case 'delete_transaction': {
      const rows: Array<{ label: string; value: string }> = [
        { label: 'Ação', value: 'Excluir lançamento (reversível com Desfazer)' },
        { label: 'Tipo', value: action.kind === 'INCOME' ? 'Entrada' : 'Saída' },
      ];
      if (action.description) rows.push({ label: 'Descrição', value: action.description });
      if (action.amount !== undefined) rows.push({ label: 'Valor', value: formatBRL(action.amount) });
      if (action.category) rows.push({ label: 'Categoria', value: action.category });
      if (action.date) rows.push({ label: 'Data', value: formatDateBR(action.date) });
      return rows;
    }
    case 'create_goal_movement':
      return [
        { label: 'Operação', value: action.movementType },
        { label: 'Valor', value: formatBRL(action.amount) },
        { label: 'Meta', value: action.goalName ?? action.goalId },
        { label: 'Pagamento', value: action.paymentMethod },
        { label: 'Mês', value: getMonthLabel(action.monthKey) },
      ];
    case 'create_weekly_task':
      return [
        { label: 'Tarefa', value: action.title },
        { label: 'Categoria', value: action.category },
        { label: 'Meta', value: `${action.targetCount}x` },
        { label: 'Prioridade', value: action.priority },
        ...(action.day ? [{ label: 'Dia', value: DAY_LABELS[action.day] }] : []),
      ];
    case 'toggle_habit':
      return [
        { label: 'Hábito', value: action.habitTitle ?? action.habitId },
        { label: 'Dia', value: DAY_LABELS[action.day] },
      ];
    case 'create_schedule_block':
      return [
        { label: 'Atividade', value: action.title },
        { label: 'Dia / Hora', value: `${DAY_LABELS[action.day]} às ${action.startTime}` },
        { label: 'Duração', value: `${action.durationSlots * 30} min` },
        { label: 'Categoria', value: action.category },
      ];
    case 'create_dated_milestone':
      return [
        { label: 'Evento', value: action.title },
        ...(action.endDate === action.startDate
          ? [{ label: 'Data', value: formatDateBR(action.startDate) }]
          : [
              { label: 'Início', value: formatDateBR(action.startDate) },
              { label: 'Término', value: formatDateBR(action.endDate) },
            ]),
        {
          label: 'Categoria',
          value: ROUTINE_CATEGORY_LABELS[action.category] ?? action.category,
        },
        ...(action.notes ? [{ label: 'Notas', value: action.notes }] : []),
      ];
    case 'update_performance_goal':
      return [
        { label: 'Meta', value: action.title ?? action.goalId },
        { label: 'Novo progresso', value: String(action.currentValue) },
        { label: 'Status', value: action.status },
      ];
    case 'toggle_plan_item':
      return [
        { label: 'Tipo', value: action.planType === 'ESTUDO' ? 'Estudo' : 'Treino' },
        { label: 'Plano', value: action.planTitle ?? action.planId },
        { label: 'Item', value: action.itemName ?? action.itemId },
      ];
    case 'add_plan_item':
      return [
        { label: 'Tipo', value: action.planType === 'ESTUDO' ? 'Estudo' : 'Treino' },
        { label: 'Atividade', value: action.name },
        { label: 'Detalhes', value: action.details },
        { label: 'Status', value: action.completed ? 'Concluído' : 'Pendente' },
      ];
    case 'update_consistency_target':
      return [
        { label: 'Indicador', value: 'Meta de constância' },
        { label: 'Novo alvo', value: `${action.targetPercent}%` },
      ];
  }
}

export function AssistantChatWorkspace() {
  const {
    isHydrated,
    isCloudSession,
    activeNamespace,
    entitlements,
    financeData,
    routineData,
    selectedMonthKey,
    performancePrefs,
    accountProfile,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    toggleTransactionStatus,
    addGoalMovement,
    addWeeklyTask,
    toggleHabitDay,
    saveScheduleBlock,
    saveDatedMilestone,
    updatePerformanceGoal,
    togglePlanItem,
    addPlanItem,
    addTrainingStudyPlan,
    updatePerformancePrefs,
    undo,
    canUndo,
  } = useLifeOs();

  const canUse = entitlements.can('aiAssistant');

  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [folders, setFolders] = useState<ChatFolder[]>([]);
  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [openMenu, setOpenMenu] = useState<{
    convId: string;
    top: number;
    left: number;
    showFolderPicker: boolean;
    inlineNewFolder: string;
  } | null>(null);
  const [deletedUndo, setDeletedUndo] = useState<{
    conv: ChatConversation;
    wasActive: boolean;
  } | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [editingConvId, setEditingConvId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const mobileDrawer = useAnimatedPresence(sidebarOpen, 220);

  const isEn = accountProfile.language === 'en';
  const chatCanvasRef = useRef<HTMLDivElement>(null);
  const menuPopoverRef = useRef<HTMLDivElement>(null);
  const deletedUndoTimerRef = useRef<number | null>(null);

  // Imagem de compra/comprovante anexada + detecção real de suporte a visão
  const [pendingImage, setPendingImage] = useState<PendingImageAttachment | null>(null);
  const [isPreparingImage, setIsPreparingImage] = useState(false);
  const [composerNotice, setComposerNotice] = useState<string | null>(null);
  const [visionStatus, setVisionStatus] = useState<{
    supportsVision: boolean;
    visionProviderLabel: string | null;
  } | null>(null);

  const supportsVision = isCloudSession ? (visionStatus?.supportsVision ?? true) : false;
  const visionUnavailableHint = isEn
    ? 'Image reading is unavailable on this provider. Enable Gemini, Claude, or OpenRouter in Settings → AI & Automations.'
    : 'Leitura de imagens indisponível neste provedor. Ative Gemini, Claude ou OpenRouter em Configurações → IA & Automações.';

  // Gravação real de áudio (MediaRecorder -> Groq Whisper)
  const audioRecorder = useAudioRecorder({
    language: accountProfile.language === 'en' ? 'en' : 'pt-BR',
    onTranscript: (spoken) => {
      setInput((prev) => {
        const base = prev.trim();
        return base ? `${base} ${spoken}` : spoken;
      });
      textareaRef.current?.focus();
    },
  });

  const [selectedActionIds, setSelectedActionIds] = useState<Record<string, Set<string>>>({});
  const [editingAction, setEditingAction] = useState<{
    msgId: string;
    actionId: string;
    draft: AssistantChatAction;
  } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  // Carrega conversas recentes e pastas do localStorage após hidratação
  useEffect(() => {
    if (!isHydrated) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      const stored = loadConversations(activeNamespace);
      const storedFolders = loadFolders(activeNamespace);
      setConversations(stored);
      setFolders(storedFolders);
      if (stored.length > 0) {
        setActiveId((prev) => prev ?? stored[0].id);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeNamespace, isHydrated]);

  // Consulta suporte real de visão do provedor ativo / fallbacks configurados
  useEffect(() => {
    if (!isHydrated || !isCloudSession) return;
    let cancelled = false;
    void fetch('/api/integrations/ai', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          payload: {
            supportsVision?: boolean;
            visionProviderLabel?: string | null;
            config?: SafeAiConfigDto;
          } | null,
        ) => {
          if (cancelled || !payload) return;
          const supported =
            typeof payload.supportsVision === 'boolean'
              ? payload.supportsVision
              : typeof payload.config?.supportsVision === 'boolean'
                ? payload.config.supportsVision
                : false;
          const label =
            payload.visionProviderLabel ?? payload.config?.visionProviderLabel ?? null;
          setVisionStatus({ supportsVision: supported, visionProviderLabel: label });
        },
      )
      .catch(() => {
        // mantém comportamento seguro se a checagem falhar
      });
    return () => {
      cancelled = true;
    };
  }, [isCloudSession, isHydrated]);

  // Fecha menu ⋮ ao clicar fora ou pressionar Esc
  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuPopoverRef.current?.contains(e.target as Node)) return;
      setOpenMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [openMenu]);

  useEffect(() => {
    return () => {
      if (deletedUndoTimerRef.current) {
        window.clearTimeout(deletedUndoTimerRef.current);
      }
    };
  }, []);

  const handleCanvasPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const el = chatCanvasRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mouse-x', `${Math.round(e.clientX - rect.left)}px`);
    el.style.setProperty('--mouse-y', `${Math.round(e.clientY - rect.top)}px`);
  }, []);

  // Fecha o drawer mobile com Esc
  useEffect(() => {
    if (!sidebarOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSidebarOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sidebarOpen]);

  // Auto-ajuste de altura do textarea (sem scrollbar quando vazio ou 1 linha)
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(el.scrollHeight, 128);
    el.style.height = `${Math.max(40, nextHeight)}px`;
  }, [input]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [activeId, conversations],
  );

  const messages = useMemo(
    () => activeConversation?.messages ?? [],
    [activeConversation],
  );

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending]);

  const persistConversations = useCallback(
    (updater: (prev: ChatConversation[]) => ChatConversation[]) => {
      setConversations((prev) => {
        const next = updater(prev);
        saveConversations(activeNamespace, next);
        return next;
      });
    },
    [activeNamespace],
  );

  const persistFolders = useCallback(
    (updater: (prev: ChatFolder[]) => ChatFolder[]) => {
      setFolders((prev) => {
        const next = updater(prev);
        saveFolders(activeNamespace, next);
        return next;
      });
    },
    [activeNamespace],
  );

  const startNewConversation = () => {
    setActiveId(null);
    setSidebarOpen(false);
    setOpenMenu(null);
    textareaRef.current?.focus();
  };

  const deleteConversation = (id: string) => {
    const target = conversations.find((c) => c.id === id);
    const wasActive = activeId === id;
    setOpenMenu(null);
    persistConversations((prev) => prev.filter((c) => c.id !== id));
    if (wasActive) {
      setActiveId(null);
    }
    if (editingConvId === id) {
      setEditingConvId(null);
      setEditingTitle('');
    }
    if (target) {
      setDeletedUndo({ conv: target, wasActive });
      if (deletedUndoTimerRef.current) {
        window.clearTimeout(deletedUndoTimerRef.current);
      }
      deletedUndoTimerRef.current = window.setTimeout(() => {
        setDeletedUndo(null);
      }, 6000);
    }
  };

  const undoDeleteConversation = () => {
    if (!deletedUndo) return;
    if (deletedUndoTimerRef.current) {
      window.clearTimeout(deletedUndoTimerRef.current);
    }
    const { conv, wasActive } = deletedUndo;
    persistConversations((prev) =>
      prev.some((c) => c.id === conv.id) ? prev : [conv, ...prev],
    );
    if (wasActive) {
      setActiveId(conv.id);
    }
    setDeletedUndo(null);
  };

  const togglePinConversation = (id: string) => {
    setOpenMenu(null);
    persistConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, pinned: !c.pinned } : c)),
    );
  };

  const moveConversationToFolder = (convId: string, folderId: string | null) => {
    setOpenMenu(null);
    persistConversations((prev) =>
      prev.map((c) => (c.id === convId ? { ...c, folderId } : c)),
    );
    if (folderId) {
      setCollapsedFolders((prev) => ({ ...prev, [folderId]: false }));
    }
  };

  const handleCreateFolder = (rawName: string, assignConvId?: string) => {
    const created = createChatFolder(rawName, folders);
    if (!created) return;
    persistFolders((prev) =>
      prev.some((f) => f.id === created.id) ? prev : [...prev, created],
    );
    setCollapsedFolders((prev) => ({ ...prev, [created.id]: false }));
    if (assignConvId) {
      moveConversationToFolder(assignConvId, created.id);
    }
    setNewFolderName('');
    setIsCreatingFolder(false);
  };

  const deleteFolder = (folderId: string) => {
    persistFolders((prev) => prev.filter((f) => f.id !== folderId));
    persistConversations((prev) =>
      prev.map((c) => (c.folderId === folderId ? { ...c, folderId: null } : c)),
    );
  };

  const openConversationMenu = (
    e: React.MouseEvent<HTMLButtonElement>,
    convId: string,
  ) => {
    e.stopPropagation();
    if (openMenu?.convId === convId) {
      setOpenMenu(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 224;
    const menuHeight = 250;
    const left = Math.max(
      8,
      Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8),
    );
    const spaceBelow = window.innerHeight - rect.bottom;
    const top =
      spaceBelow < menuHeight && rect.top > menuHeight
        ? Math.max(8, rect.top - menuHeight - 4)
        : Math.min(window.innerHeight - menuHeight - 8, rect.bottom + 4);

    setOpenMenu({
      convId,
      top,
      left,
      showFolderPicker: false,
      inlineNewFolder: '',
    });
  };

  const organizedSidebar = useMemo(
    () => organizeConversations(conversations, folders),
    [conversations, folders],
  );

  const startRenameConversation = (conv: ChatConversation) => {
    setEditingConvId(conv.id);
    setEditingTitle(conv.title);
  };

  const commitRenameConversation = () => {
    if (!editingConvId) return;
    const cleaned = editingTitle.replace(/\s+/g, ' ').trim().slice(0, 60);
    if (cleaned) {
      const targetId = editingConvId;
      persistConversations((prev) =>
        prev.map((c) => (c.id === targetId ? { ...c, title: cleaned } : c)),
      );
    }
    setEditingConvId(null);
    setEditingTitle('');
  };

  const attachImageFile = async (file: File | undefined) => {
    if (!file) return;
    if (!supportsVision) {
      setComposerNotice(visionUnavailableHint);
      return;
    }

    setComposerNotice(null);
    setIsPreparingImage(true);
    try {
      const prepared = await prepareImageAttachment(file);
      setPendingImage(prepared);
      textareaRef.current?.focus();
    } catch (err) {
      setComposerNotice(
        err instanceof Error ? err.message : 'Não foi possível preparar a imagem.',
      );
    } finally {
      setIsPreparingImage(false);
    }
  };

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    await attachImageFile(file);
  };

  const handleTextareaPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData?.items ?? []);
    const imageItem = items.find((item) => item.type.startsWith('image/'));
    if (!imageItem) return;

    e.preventDefault();
    if (!supportsVision) {
      setComposerNotice(visionUnavailableHint);
      return;
    }
    const file = imageItem.getAsFile();
    if (file) {
      void attachImageFile(file);
    }
  };

  const handleCanvasDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    const hasImageFile = Array.from(e.dataTransfer?.items ?? []).some(
      (item) => item.kind === 'file' && item.type.startsWith('image/'),
    );
    if (hasImageFile) {
      e.preventDefault();
    }
  };

  const handleCanvasDrop = (e: React.DragEvent<HTMLDivElement>) => {
    const files = Array.from(e.dataTransfer?.files ?? []);
    const imageFile = files.find((f) => f.type.startsWith('image/'));
    if (!imageFile) return;

    e.preventDefault();
    if (!supportsVision) {
      setComposerNotice(visionUnavailableHint);
      return;
    }
    void attachImageFile(imageFile);
  };

  const toggleVoiceInput = () => {
    setComposerNotice(null);
    audioRecorder.toggleRecording();
  };

  const sendMessage = async (rawText: string, titleHint?: string) => {
    const text = rawText.trim();
    const attached = pendingImage;
    if ((!text && !attached) || isSending) return;

    if (audioRecorder.isRecording) {
      audioRecorder.cancelRecording();
    }

    setInput('');
    setPendingImage(null);
    setComposerNotice(null);
    setSidebarOpen(false);
    setIsSending(true);

    const nowIso = new Date().toISOString();
    const displayContent = text || 'Foto de compra / comprovante';
    const userMsg: ChatMessage = {
      id: createLocalId('msg'),
      role: 'user',
      content: displayContent,
      createdAt: nowIso,
      ...(attached
        ? {
            imagePreviewUrl: attached.previewUrl,
            hasImageAttachment: true,
          }
        : {}),
    };

    let targetThreadId = activeId;
    const priorHistory: ChatHistoryTurn[] = messages.slice(-8).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    if (!targetThreadId) {
      targetThreadId = createLocalId('chat');
      const uniqueTitle = deduplicateConversationTitle(
        titleHint || (attached && !text ? 'Comprovante' : displayContent),
        conversations.map((c) => c.title),
      );
      const newThread: ChatConversation = {
        id: targetThreadId,
        title: uniqueTitle,
        updatedAt: nowIso,
        messages: [userMsg],
      };
      persistConversations((prev) => [newThread, ...prev]);
      setActiveId(targetThreadId);
    } else {
      const tid = targetThreadId;
      persistConversations((prev) =>
        prev.map((c) =>
          c.id === tid
            ? { ...c, updatedAt: nowIso, messages: [...c.messages, userMsg] }
            : c,
        ),
      );
    }

    try {
      const todayIso = getTodayInTimezone(accountProfile.timezone);
      const clientSnapshot = !isCloudSession
        ? buildCompactChatContext({
            finance: financeData,
            routine: routineData,
            performancePrefs,
            selectedMonthKey,
            todayIso,
            userMessage: text,
          })
        : undefined;

      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: priorHistory,
          selectedMonthKey,
          ...(attached
            ? { imageBase64: attached.base64, mimeType: attached.mimeType }
            : {}),
          ...(clientSnapshot ? { clientSnapshot } : {}),
        }),
      });

      const payload = (await res.json().catch(() => null)) as {
        ok?: boolean;
        reply?: string;
        actions?: ProposedChatAction[];
        insights?: string[];
        period?: MonthPeriod;
        provider?: string;
        providerLabel?: string;
        model?: string;
        mode?: string;
        fallbackUsed?: boolean;
        warning?: string;
        message?: string;
      } | null;

      if (!res.ok || !payload) {
        throw new Error(payload?.message || 'Não foi possível consultar o assistente.');
      }

      const providerLabel =
        payload.providerLabel ||
        PROVIDER_LABELS[payload.provider ?? ''] ||
        'IA';
      const modelName = payload.model || 'auto';

      const assistantMsgId = createLocalId('msg');
      const proposedActions = Array.isArray(payload.actions) ? payload.actions : [];

      if (proposedActions.length > 0) {
        setSelectedActionIds((prev) => ({
          ...prev,
          [assistantMsgId]: new Set(proposedActions.map((a) => a.id)),
        }));
      }

      const assistantMsg: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: payload.reply || 'Pronto! Veja o resumo abaixo.',
        createdAt: new Date().toISOString(),
        insights: Array.isArray(payload.insights) ? payload.insights : [],
        actions: proposedActions,
        ...(payload.period ? { period: payload.period } : {}),
        actionState: proposedActions.length > 0 ? 'pending' : undefined,
        providerBadge: `${providerLabel} · ${modelName}`,
        warning: payload.warning,
      };

      const tid = targetThreadId;
      persistConversations((prev) =>
        prev.map((c) =>
          c.id === tid
            ? { ...c, updatedAt: assistantMsg.createdAt, messages: [...c.messages, assistantMsg] }
            : c,
        ),
      );
    } catch (err) {
      const errorMsg: ChatMessage = {
        id: createLocalId('msg'),
        role: 'assistant',
        content:
          err instanceof Error
            ? `Não foi possível processar sua solicitação: ${err.message}`
            : 'Ocorreu uma falha inesperada ao consultar o assistente.',
        createdAt: new Date().toISOString(),
      };
      const tid = targetThreadId;
      persistConversations((prev) =>
        prev.map((c) =>
          c.id === tid
            ? { ...c, updatedAt: errorMsg.createdAt, messages: [...c.messages, errorMsg] }
            : c,
        ),
      );
    } finally {
      setIsSending(false);
    }
  };

  const toggleActionSelection = (messageId: string, actionId: string) => {
    setSelectedActionIds((prev) => {
      const current = new Set(prev[messageId] ?? []);
      if (current.has(actionId)) current.delete(actionId);
      else current.add(actionId);
      return { ...prev, [messageId]: current };
    });
  };

  const startEditProposedAction = (msgId: string, item: ProposedChatAction) => {
    setEditingAction({
      msgId,
      actionId: item.id,
      draft: { ...item.action },
    });
  };

  const cancelEditProposedAction = () => {
    setEditingAction(null);
  };

  const saveEditedProposedAction = (
    msg: ChatMessage,
    applyImmediately: boolean,
  ) => {
    if (!activeConversation || !editingAction || editingAction.msgId !== msg.id || !msg.actions) {
      return;
    }
    const { actionId, draft } = editingAction;
    const updatedActions: ProposedChatAction[] = msg.actions.map((item) =>
      item.id === actionId
        ? {
            ...item,
            title: deriveEditedActionTitle(draft, item.title),
            action: draft,
          }
        : item,
    );

    const tid = activeConversation.id;
    persistConversations((prev) =>
      prev.map((c) =>
        c.id === tid
          ? {
              ...c,
              messages: c.messages.map((m) =>
                m.id === msg.id ? { ...m, actions: updatedActions } : m,
              ),
            }
          : c,
      ),
    );
    setEditingAction(null);

    if (applyImmediately) {
      const nextSelected = new Set(
        selectedActionIds[msg.id] ?? updatedActions.map((a) => a.id),
      );
      nextSelected.add(actionId);
      setSelectedActionIds((prev) => ({ ...prev, [msg.id]: nextSelected }));
      confirmAndApplyActions({ ...msg, actions: updatedActions }, nextSelected);
    }
  };

  const confirmAndApplyActions = (msg: ChatMessage, overrideSelectedIds?: Set<string>) => {
    if (!activeConversation || !msg.actions || msg.actions.length === 0) return;
    const selectedSet =
      overrideSelectedIds ??
      selectedActionIds[msg.id] ??
      new Set(msg.actions.map((a) => a.id));
    const toApply = msg.actions.filter((a) => selectedSet.has(a.id));
    if (toApply.length === 0) return;

    const monthRec = getMonthRecord(financeData, selectedMonthKey);
    const beforeMetrics = calculateFinanceRouteMetrics(monthRec);
    let surplusDelta = 0;
    const summaryLines: string[] = [];
    let appliedCount = 0;
    let previousConsistencyTarget: number | undefined;
    const deletedTransactions: NewTransactionPayload[] = [];
    const appliedActions: AssistantChatAction[] = [];
    const todayIso = getTodayInTimezone(accountProfile.timezone);

    for (const item of toApply) {
      const act = item.action;
      switch (act.type) {
        case 'create_transaction': {
          const occurrences = expandOccurrences(act, todayIso);
          for (const { date, status } of occurrences) {
            addTransaction({
              kind: act.kind,
              description: act.description,
              category: act.category,
              amount: act.amount,
              paymentMethod: act.paymentMethod,
              date,
              status,
              isPlanned: act.isPlanned,
              isFixed: act.isFixed,
              goalId: act.goalId,
              notes: encodeForecastNote(act.forecast),
            });
            if (date.slice(0, 7) === selectedMonthKey) {
              surplusDelta += act.kind === 'INCOME' ? act.amount : -act.amount;
            }
          }
          if (occurrences.length > 1) {
            summaryLines.push(
              `${act.description}: ${occurrences.length} lançamentos mensais de ${formatBRL(act.amount)}`,
            );
          }
          // Cada lançamento é um passo do Desfazer
          appliedCount += occurrences.length;
          appliedActions.push(act);
          break;
        }
        case 'update_transaction': {
          const existing =
            act.kind === 'INCOME'
              ? monthRec.incomes.find((i) => i.id === act.transactionId)
              : monthRec.expenses.find((e) => e.id === act.transactionId);
          if (!existing) break;
          const existingDate =
            act.kind === 'INCOME'
              ? (existing as { date: string }).date
              : (existing as { dueDate: string }).dueDate;
          if (act.status && act.status !== existing.status) {
            toggleTransactionStatus(act.kind, act.transactionId);
          }
          if (
            act.amount !== undefined ||
            act.date !== undefined ||
            act.description !== undefined ||
            act.category !== undefined ||
            act.isPlanned !== undefined ||
            act.isFixed !== undefined ||
            act.forecast !== undefined
          ) {
            const nextAmount = act.amount ?? existing.amount;
            surplusDelta +=
              act.kind === 'INCOME'
                ? nextAmount - existing.amount
                : existing.amount - nextAmount;
            updateTransaction(act.kind, act.transactionId, {
              amount: nextAmount,
              date: act.date ?? existingDate,
              isPlanned: act.isPlanned ?? existing.isPlanned,
              description: act.description ?? existing.description,
              category: act.category ?? existing.category,
              ...(act.kind === 'EXPENSE' && act.isFixed !== undefined
                ? { isFixed: act.isFixed }
                : {}),
              ...(act.forecast !== undefined
                ? { notes: encodeForecastNote(act.forecast, existing.notes) ?? '' }
                : {}),
            });
          }
          appliedCount += 1;
          appliedActions.push(act);
          break;
        }
        case 'delete_transaction': {
          const existing =
            act.kind === 'INCOME'
              ? monthRec.incomes.find((i) => i.id === act.transactionId)
              : monthRec.expenses.find((e) => e.id === act.transactionId);
          if (!existing) break;
          const existingDate =
            act.kind === 'INCOME'
              ? (existing as { date: string }).date
              : (existing as { dueDate: string }).dueDate;
          deletedTransactions.push({
            kind: act.kind,
            description: existing.description,
            category: existing.category,
            amount: existing.amount,
            paymentMethod: existing.paymentMethod,
            date: existingDate,
            status: existing.status,
            isPlanned: existing.isPlanned,
            isFixed: act.kind === 'EXPENSE' ? Boolean((existing as { isFixed?: boolean }).isFixed) : false,
            goalId: act.kind === 'EXPENSE' ? (existing as { goalId?: string }).goalId : undefined,
            // Ao desfazer, volta para a mesma série sem projetar os meses de novo
            fixedBillId:
              act.kind === 'EXPENSE'
                ? (existing as { fixedBillId?: string }).fixedBillId
                : undefined,
            projectRecurrence: false,
            notes: existing.notes,
          });
          deleteTransaction(act.kind, act.transactionId);
          surplusDelta += act.kind === 'INCOME' ? -existing.amount : existing.amount;
          summaryLines.push(
            `Lançamento excluído: "${existing.description}" (${formatBRL(existing.amount)})`,
          );
          appliedCount += 1;
          appliedActions.push(act);
          break;
        }
        case 'create_goal_movement': {
          const targetGoal = financeData.goals.find((g) => g.id === act.goalId);
          if (!targetGoal) break;
          addGoalMovement({
            goalId: act.goalId,
            monthKey: act.monthKey,
            type: act.movementType,
            amount: act.amount,
            description: act.description,
            paymentMethod: act.paymentMethod,
          });
          const beforeGoal = calculateGoalProgress(targetGoal);
          const nextAcc = Math.max(
            0,
            beforeGoal.accumulated + (act.movementType === 'APORTE' ? act.amount : -act.amount),
          );
          const nextPct =
            beforeGoal.targetAmount > 0
              ? Math.round((nextAcc / beforeGoal.targetAmount) * 1000) / 10
              : 0;
          if (act.monthKey === selectedMonthKey && act.movementType === 'APORTE') {
            surplusDelta -= act.amount;
          }
          summaryLines.push(
            `Meta "${targetGoal.name}": ${formatBRL(nextAcc)} de ${formatBRL(beforeGoal.targetAmount)} (${formatPercent(nextPct)})`,
          );
          appliedCount += 1;
          appliedActions.push(act);
          break;
        }
        case 'create_weekly_task': {
          addWeeklyTask({
            title: act.title,
            category: act.category,
            targetCount: act.targetCount,
            priority: act.priority,
            day: act.day,
          });
          summaryLines.push(`Tarefa semanal adicionada: "${act.title}"`);
          appliedCount += 1;
          appliedActions.push(act);
          break;
        }
        case 'toggle_habit': {
          const habit = routineData.dailyTasks.find((h) => h.id === act.habitId);
          if (!habit) break;
          toggleHabitDay(act.habitId, act.day);
          summaryLines.push(`Hábito "${habit.title}" atualizado em ${DAY_LABELS[act.day]}`);
          appliedCount += 1;
          appliedActions.push(act);
          break;
        }
        case 'create_schedule_block': {
          saveScheduleBlock({
            id: createLocalId('blk'),
            day: act.day,
            startTime: act.startTime,
            durationSlots: act.durationSlots,
            title: act.title,
            category: act.category,
            notes: act.notes,
          });
          summaryLines.push(
            `Bloco agendado: "${act.title}" (${DAY_LABELS[act.day]} ${act.startTime})`,
          );
          appliedCount += 1;
          appliedActions.push(act);
          break;
        }
        case 'create_dated_milestone': {
          const { title, startDate, endDate, category, notes } = act;
          saveDatedMilestone({
            id: createLocalId('ms'),
            title,
            startDate,
            endDate,
            category,
            notes,
          });
          summaryLines.push(`Marco criado: "${act.title}" (${formatDateBR(act.startDate)})`);
          appliedCount += 1;
          appliedActions.push(act);
          break;
        }
        case 'update_performance_goal': {
          const pg = routineData.performanceGoals.find((g) => g.id === act.goalId);
          if (!pg) break;
          updatePerformanceGoal(act.goalId, {
            currentValue: act.currentValue,
            status: act.status,
          });
          summaryLines.push(
            `Meta "${pg.title}" atualizada para ${act.currentValue}/${pg.targetValue} ${pg.unit}`,
          );
          appliedCount += 1;
          appliedActions.push(act);
          break;
        }
        case 'toggle_plan_item': {
          const plan = routineData.trainingAndStudyPlans.find((p) => p.id === act.planId);
          const targetItem = plan?.items.find((i) => i.id === act.itemId);
          if (!plan || !targetItem) break;
          togglePlanItem(act.planId, act.itemId);
          summaryLines.push(
            `${plan.type === 'ESTUDO' ? 'Estudo' : 'Treino'} "${targetItem.name}" marcado em "${plan.title}"`,
          );
          appliedCount += 1;
          appliedActions.push(act);
          break;
        }
        case 'add_plan_item': {
          const existingPlan =
            (act.planId
              ? routineData.trainingAndStudyPlans.find((p) => p.id === act.planId)
              : undefined) ??
            routineData.trainingAndStudyPlans.find((p) =>
              act.planType === 'ESTUDO' ? p.type === 'ESTUDO' : p.type !== 'ESTUDO',
            );
          if (existingPlan) {
            addPlanItem(existingPlan.id, act.name, act.details, act.completed !== false);
            summaryLines.push(
              `${existingPlan.type === 'ESTUDO' ? 'Estudo' : 'Treino'} "${act.name}" salvo em "${existingPlan.title}"`,
            );
          } else {
            const newTitle =
              act.planTitle ||
              (act.planType === 'ESTUDO' ? 'Plano de Estudos' : 'Plano de Treinos');
            addTrainingStudyPlan({
              title: newTitle,
              type: act.planType,
              scheduleDays: ['SEG', 'QUA', 'SEX'],
              durationMinutes: 60,
              focus: act.name,
            });
            summaryLines.push(`Plano "${newTitle}" criado com foco em "${act.name}"`);
          }
          appliedCount += 1;
          appliedActions.push(act);
          break;
        }
        case 'update_consistency_target': {
          previousConsistencyTarget = performancePrefs.consistencyTargetPercent;
          updatePerformancePrefs({ consistencyTargetPercent: act.targetPercent });
          summaryLines.push(
            `Meta de constância atualizada: ${performancePrefs.consistencyTargetPercent}% → ${act.targetPercent}%`,
          );
          appliedCount += 1;
          appliedActions.push(act);
          break;
        }
      }
    }

    if (surplusDelta !== 0 || appliedActions.some((a) => a.type === 'create_transaction')) {
      const nextSurplus = beforeMetrics.surplus + surplusDelta;
      summaryLines.unshift(`Nova sobra em ${monthRec.label}: ${formatBRL(nextSurplus)}`);
    }

    const postMeta = buildPostActionMetadata(appliedActions);

    const tid = activeConversation.id;
    setEditingAction((prev) => (prev?.msgId === msg.id ? null : prev));
    persistConversations((prev) =>
      prev.map((c) =>
        c.id === tid
          ? {
              ...c,
              messages: c.messages.map((m) =>
                m.id === msg.id
                  ? {
                      ...m,
                      actions: msg.actions,
                      actionState: 'applied',
                      appliedOutcome: {
                        appliedCount,
                        summaryLines,
                        links: postMeta.links,
                        followUps: postMeta.followUps,
                        previousConsistencyTarget,
                        ...(deletedTransactions.length > 0 ? { deletedTransactions } : {}),
                        undone: false,
                      },
                    }
                  : m,
              ),
            }
          : c,
      ),
    );
  };

  const dismissActions = (msgId: string) => {
    if (!activeConversation) return;
    const tid = activeConversation.id;
    persistConversations((prev) =>
      prev.map((c) =>
        c.id === tid
          ? {
              ...c,
              messages: c.messages.map((m) =>
                m.id === msgId ? { ...m, actionState: 'dismissed' } : m,
              ),
            }
          : c,
      ),
    );
  };

  const undoMessageActions = (msg: ChatMessage) => {
    if (!activeConversation || !msg.appliedOutcome || msg.appliedOutcome.undone) return;
    const prevTarget = msg.appliedOutcome.previousConsistencyTarget;
    if (prevTarget !== undefined) {
      updatePerformancePrefs({ consistencyTargetPercent: prevTarget });
    }
    const deletedTxs = msg.appliedOutcome.deletedTransactions ?? [];
    if (isCloudSession && deletedTxs.length > 0) {
      // Em sessão na nuvem (Neon), recria os lançamentos excluídos para persistir o Desfazer no banco
      for (const tx of deletedTxs) {
        addTransaction(tx);
      }
      const remainingSteps = Math.max(
        0,
        msg.appliedOutcome.appliedCount -
          deletedTxs.length -
          (prevTarget !== undefined ? 1 : 0),
      );
      for (let i = 0; i < remainingSteps; i++) {
        undo();
      }
    } else {
      const undoableSteps = Math.max(
        0,
        msg.appliedOutcome.appliedCount - (prevTarget !== undefined ? 1 : 0),
      );
      for (let i = 0; i < undoableSteps; i++) {
        undo();
      }
    }
    const tid = activeConversation.id;
    persistConversations((prev) =>
      prev.map((c) =>
        c.id === tid
          ? {
              ...c,
              messages: c.messages.map((m) =>
                m.id === msg.id
                  ? {
                      ...m,
                      actionState: 'pending',
                      appliedOutcome: m.appliedOutcome
                        ? { ...m.appliedOutcome, undone: true }
                        : undefined,
                    }
                  : m,
              ),
            }
          : c,
      ),
    );
  };

  if (!isHydrated) {
    return <AssistantPageSkeleton />;
  }

  if (!canUse) {
    return (
      <main className="w-full px-4 py-6 sm:px-6 lg:px-8">
        <UpgradeNotice feature="aiAssistant" />
      </main>
    );
  }

  const canSend = (input.trim().length > 0 || pendingImage !== null) && !isSending && !isPreparingImage;

  const folderNameById = new Map(folders.map((f) => [f.id, f.name]));

  const renderConversationRow = (
    conv: ChatConversation,
    keyPrefix: string,
    showFolderTag: boolean,
  ) => {
    const active = conv.id === activeId;
    const isEditing = editingConvId === conv.id;
    const isMenuOpen = openMenu?.convId === conv.id;
    const folderLabel =
      showFolderTag && conv.folderId ? folderNameById.get(conv.folderId) : null;

    return (
      <div
        key={`${keyPrefix}-${conv.id}`}
        className={cn(
          'group flex min-h-[38px] items-center gap-1.5 rounded-xl px-2.5 py-1.5 transition-colors',
          active
            ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]',
        )}
      >
        {isEditing ? (
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <input
              type="text"
              value={editingTitle}
              autoFocus
              maxLength={60}
              aria-label={isEn ? 'Rename conversation' : 'Renomear conversa'}
              onChange={(e) => setEditingTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitRenameConversation();
                } else if (e.key === 'Escape') {
                  setEditingConvId(null);
                  setEditingTitle('');
                }
              }}
              onBlur={commitRenameConversation}
              className="min-w-0 flex-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)] focus:outline-none"
            />
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={commitRenameConversation}
              aria-label={isEn ? 'Save name' : 'Salvar nome'}
              className="shrink-0 cursor-pointer rounded-md p-1 text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400"
            >
              <Check className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setEditingConvId(null);
                setEditingTitle('');
              }}
              aria-label={isEn ? 'Cancel rename' : 'Cancelar renomeação'}
              className="shrink-0 cursor-pointer rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                setActiveId(conv.id);
                setSidebarOpen(false);
                setOpenMenu(null);
              }}
              title={conv.title}
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left"
            >
              {conv.pinned && (
                <Pin
                  className="h-3 w-3 shrink-0 text-cyan-600 dark:text-cyan-400"
                  aria-hidden="true"
                />
              )}
              <span className="min-w-0 flex-1 truncate text-xs font-medium">
                {conv.title}
              </span>
              {folderLabel && (
                <span className="hidden max-w-[68px] shrink-0 truncate rounded-md bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[9px] font-medium text-[var(--text-muted)] sm:inline-block">
                  {folderLabel}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={(e) => openConversationMenu(e, conv.id)}
              aria-label={
                isEn
                  ? `Options for ${conv.title}`
                  : `Opções da conversa ${conv.title}`
              }
              aria-haspopup="menu"
              aria-expanded={isMenuOpen}
              className={cn(
                'shrink-0 cursor-pointer rounded-lg p-1 text-[var(--text-muted)] transition-opacity hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]',
                isMenuOpen
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] opacity-100'
                  : 'opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100',
              )}
            >
              <MoreVertical className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    );
  };

  const renderConversationsContent = (isMobile: boolean) => (
    <>
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3.5">
        <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
          {isEn ? 'Conversations' : 'Conversas'}
        </span>
        {isMobile && (
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label={isEn ? 'Close history' : 'Fechar histórico de conversas'}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex items-center gap-2 p-3">
        <Button
          variant="primary"
          size="sm"
          className="h-10 flex-1 justify-center"
          onClick={startNewConversation}
          icon={<MessageSquarePlus className="h-4 w-4" aria-hidden="true" />}
        >
          {isEn ? 'New chat' : 'Nova conversa'}
        </Button>
        <Link
          href="/settings/ai"
          aria-label={isEn ? 'AI settings' : 'Configurar IA'}
          title={isEn ? 'Configure AI provider and key' : 'Configurar provedor e chave de IA'}
          onClick={() => setSidebarOpen(false)}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          <Settings2 className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <div className="scrollbar-none flex-1 space-y-4 overflow-y-auto px-3 pb-4">
        {/* Seção Fixadas */}
        {organizedSidebar.pinned.length > 0 && (
          <div>
            <p className="flex items-center gap-1.5 px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <Pin className="h-3 w-3 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              {isEn ? 'Pinned' : 'Fixadas'}
            </p>
            <div className="space-y-0.5">
              {organizedSidebar.pinned.map((conv) =>
                renderConversationRow(conv, 'pin', true),
              )}
            </div>
          </div>
        )}

        {/* Seção Pastas / Projetos */}
        <div>
          <div className="flex items-center justify-between px-2 pb-1.5">
            <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <Folder className="h-3 w-3" aria-hidden="true" />
              {isEn ? 'Folders / Projects' : 'Pastas / Projetos'}
            </span>
            <button
              type="button"
              onClick={() => setIsCreatingFolder((v) => !v)}
              aria-label={isEn ? 'New folder' : 'Criar pasta'}
              title={isEn ? 'New folder' : 'Criar nova pasta'}
              className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {isCreatingFolder && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleCreateFolder(newFolderName);
              }}
              className="mb-2 space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2"
            >
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  autoFocus
                  maxLength={40}
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder={isEn ? 'Folder name…' : 'Nome da pasta…'}
                  className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)] focus:border-[var(--brand-primary)] focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label={isEn ? 'Create folder' : 'Salvar pasta'}
                  className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#111827] text-white dark:bg-cyan-500 dark:text-slate-950"
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsCreatingFolder(false);
                    setNewFolderName('');
                  }}
                  aria-label={isEn ? 'Cancel' : 'Cancelar'}
                  className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap gap-1">
                {(isEn ? SUGGESTED_FOLDER_NAMES_EN : SUGGESTED_FOLDER_NAMES_PT)
                  .filter((name) => !folders.some((f) => f.name.toLowerCase() === name.toLowerCase()))
                  .map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => handleCreateFolder(suggestion)}
                      className="cursor-pointer rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                    >
                      + {suggestion}
                    </button>
                  ))}
              </div>
            </form>
          )}

          {folders.length === 0 && !isCreatingFolder ? (
            <button
              type="button"
              onClick={() => setIsCreatingFolder(true)}
              className="flex w-full cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-[var(--border-subtle)] px-2.5 py-2 text-[11px] text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              <FolderPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{isEn ? 'Create project folder' : 'Criar pasta de projeto'}</span>
            </button>
          ) : (
            <div className="space-y-1">
              {folders.map((folder) => {
                const items = organizedSidebar.byFolder[folder.id] ?? [];
                const isCollapsed = Boolean(collapsedFolders[folder.id]);
                return (
                  <div key={folder.id} className="space-y-0.5">
                    <div className="group flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]">
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedFolders((prev) => ({
                            ...prev,
                            [folder.id]: !prev[folder.id],
                          }))
                        }
                        aria-expanded={!isCollapsed}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left"
                      >
                        {isCollapsed ? (
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                        )}
                        {isCollapsed ? (
                          <Folder className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" />
                        ) : (
                          <FolderOpen className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" />
                        )}
                        <span className="truncate">{folder.name}</span>
                        <span className="ml-auto font-mono text-[10px] text-[var(--text-muted)]">
                          {items.length}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteFolder(folder.id)}
                        aria-label={
                          isEn ? `Delete folder ${folder.name}` : `Excluir pasta ${folder.name}`
                        }
                        title={
                          isEn
                            ? 'Delete folder (keeps chats)'
                            : 'Excluir pasta (mantém as conversas)'
                        }
                        className="shrink-0 cursor-pointer rounded-md p-1 text-[var(--text-muted)] opacity-100 transition-opacity hover:bg-rose-500/10 hover:text-rose-600 lg:opacity-0 lg:group-hover:opacity-100"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>

                    {!isCollapsed && (
                      <div className="ml-3 space-y-0.5 border-l border-[var(--border-subtle)] pl-2">
                        {items.length === 0 ? (
                          <p className="px-2 py-1 text-[11px] text-[var(--text-muted)]">
                            {isEn ? 'Empty folder' : 'Pasta vazia'}
                          </p>
                        ) : (
                          items.map((conv) => renderConversationRow(conv, `fld-${folder.id}`, false))
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Seção Conversas Recentes */}
        <div>
          <p className="flex items-center gap-1.5 px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            <History className="h-3 w-3" aria-hidden="true" />
            {isEn ? 'Recent chats' : 'Conversas recentes'}
          </p>

          {conversations.length === 0 ? (
            <p className="px-2 py-3 text-xs text-[var(--text-muted)]">
              {isEn ? 'No conversations yet.' : 'Nenhuma conversa ainda.'}
            </p>
          ) : organizedSidebar.recent.length === 0 ? (
            <p className="px-2 py-2 text-[11px] text-[var(--text-muted)]">
              {isEn
                ? 'All chats are pinned or in folders.'
                : 'Todas as conversas estão fixadas ou em pastas.'}
            </p>
          ) : (
            <div className="space-y-0.5">
              {organizedSidebar.recent.map((conv) => renderConversationRow(conv, 'rec', false))}
            </div>
          )}
        </div>
      </div>
    </>
  );

  const activeMenuConv = openMenu
    ? conversations.find((c) => c.id === openMenu.convId) ?? null
    : null;

  return (
    <div className="flex h-[calc(100dvh-4rem-env(safe-area-inset-top)-4.25rem-env(safe-area-inset-bottom))] w-full overflow-hidden md:h-[calc(100dvh-4rem-env(safe-area-inset-top))] animate-fade-in">
      {/* Menu ⋮ em portal (nunca corta na sidebar rolável) */}
      {openMenu &&
        activeMenuConv &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuPopoverRef}
            role="menu"
            style={{ top: openMenu.top, left: openMenu.left }}
            className="fixed z-[75] w-56 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 shadow-[var(--shadow-popover)] animate-fade-in"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => togglePinConversation(activeMenuConv.id)}
              className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
            >
              {activeMenuConv.pinned ? (
                <PinOff className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
              ) : (
                <Pin className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              )}
              <span>
                {activeMenuConv.pinned
                  ? isEn
                    ? 'Unpin'
                    : 'Desafixar'
                  : isEn
                    ? 'Pin to top'
                    : 'Fixar no topo'}
              </span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpenMenu(null);
                startRenameConversation(activeMenuConv);
              }}
              className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
            >
              <Pencil className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
              <span>{isEn ? 'Rename' : 'Renomear'}</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() =>
                setOpenMenu((prev) =>
                  prev ? { ...prev, showFolderPicker: !prev.showFolderPicker } : null,
                )
              }
              className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
            >
              <span className="flex items-center gap-2">
                <FolderInput className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                <span>{isEn ? 'Move to folder' : 'Mover para pasta'}</span>
              </span>
              <ChevronRight
                className={cn(
                  'h-3.5 w-3.5 text-[var(--text-muted)] transition-transform',
                  openMenu.showFolderPicker && 'rotate-90',
                )}
              />
            </button>

            {openMenu.showFolderPicker && (
              <div className="my-1 space-y-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-1.5">
                {activeMenuConv.folderId && (
                  <button
                    type="button"
                    onClick={() => moveConversationToFolder(activeMenuConv.id, null)}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                    <span>{isEn ? 'Remove from folder' : 'Remover da pasta'}</span>
                  </button>
                )}

                {folders.map((folder) => {
                  const isCurrent = activeMenuConv.folderId === folder.id;
                  return (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => moveConversationToFolder(activeMenuConv.id, folder.id)}
                      className={cn(
                        'flex w-full cursor-pointer items-center justify-between gap-1.5 rounded-lg px-2 py-1.5 text-left text-[11px] font-medium transition-colors',
                        isCurrent
                          ? 'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300'
                          : 'text-[var(--text-primary)] hover:bg-[var(--bg-surface)]',
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-1.5 truncate">
                        <Folder className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span className="truncate">{folder.name}</span>
                      </span>
                      {isCurrent && <Check className="h-3 w-3 shrink-0" aria-hidden="true" />}
                    </button>
                  );
                })}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleCreateFolder(openMenu.inlineNewFolder, activeMenuConv.id);
                  }}
                  className="flex items-center gap-1 pt-1"
                >
                  <input
                    type="text"
                    maxLength={40}
                    value={openMenu.inlineNewFolder}
                    onChange={(e) =>
                      setOpenMenu((prev) =>
                        prev ? { ...prev, inlineNewFolder: e.target.value } : null,
                      )
                    }
                    placeholder={isEn ? 'New folder…' : 'Nova pasta…'}
                    className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] text-[var(--text-primary)] focus:border-[var(--brand-primary)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label={isEn ? 'Create and move' : 'Criar e mover'}
                    className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#111827] text-white dark:bg-cyan-500 dark:text-slate-950"
                  >
                    <Check className="h-3 w-3" />
                  </button>
                </form>
              </div>
            )}

            <div className="my-1 border-t border-[var(--border-subtle)]" />

            <button
              type="button"
              role="menuitem"
              onClick={() => deleteConversation(activeMenuConv.id)}
              className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-rose-600 transition-colors hover:bg-rose-500/10 dark:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isEn ? 'Delete' : 'Excluir'}</span>
            </button>
          </div>,
          document.body,
        )}

      {/* Sidebar desktop limpa (>= lg): Fixadas + Pastas + Conversas recentes */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:flex xl:w-72">
        {renderConversationsContent(false)}
      </aside>

      {/* Drawer mobile (< lg) renderizado em portal acima da topbar e bottom nav */}
      {mobileDrawer.shouldRender &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className={cn(
              'fixed inset-0 z-50 flex lg:hidden',
              !mobileDrawer.isVisible && 'pointer-events-none',
            )}
            role="dialog"
            aria-modal="true"
            aria-label="Histórico de conversas"
          >
            <div
              className={cn(
                'fixed inset-0 bg-black/40 backdrop-blur-sm transition-opacity duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]',
                mobileDrawer.isVisible ? 'opacity-100' : 'opacity-0',
              )}
              onClick={() => setSidebarOpen(false)}
              aria-hidden="true"
            />
            <aside
              className={cn(
                'relative z-10 flex h-dvh w-[82vw] max-w-[300px] flex-col rounded-r-2xl border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-2xl',
                'transition-transform duration-[220ms] ease-[cubic-bezier(0.16,1,0.3,1)]',
                mobileDrawer.isVisible ? 'translate-x-0' : '-translate-x-full',
              )}
            >
              {renderConversationsContent(true)}
            </aside>
          </div>,
          document.body,
        )}

      {/* Área Principal de Chat com fundo estilo Hero + brilho interativo que segue o mouse */}
      <div
        ref={chatCanvasRef}
        onPointerMove={handleCanvasPointerMove}
        onDragOver={handleCanvasDragOver}
        onDrop={handleCanvasDrop}
        className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-[var(--bg-app)]"
      >
        {/* Fundo arquitetônico Hero: grid sutil + glow topo + spotlight cyan/emerald no cursor */}
        <div
          aria-hidden="true"
          className="lifin-hero-grid pointer-events-none absolute inset-0 opacity-50 dark:opacity-40"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 left-1/2 h-[320px] w-[640px] -translate-x-1/2 rounded-full bg-gradient-to-b from-cyan-500/12 via-emerald-500/8 to-transparent blur-3xl dark:from-cyan-500/16 dark:via-emerald-500/10"
        />
        <div
          aria-hidden="true"
          className="lifin-assistant-spotlight pointer-events-none absolute inset-0"
        />

        {/* Barra mobile enxuta (< lg): apenas botão de histórico + configurações de IA */}
        <div className="relative z-10 flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-3 backdrop-blur-sm sm:px-6 lg:hidden">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label={isEn ? 'Open conversation history' : 'Abrir histórico de conversas'}
            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl px-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <PanelLeft className="h-4 w-4" aria-hidden="true" />
            <span>{isEn ? 'Conversations' : 'Conversas'}</span>
          </button>

          <Link
            href="/settings/ai"
            aria-label={isEn ? 'AI settings' : 'Configurar IA'}
            title={isEn ? 'Configure AI provider and key' : 'Configurar provedor e chave de IA'}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <Settings2 className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {/* Banner discreto de Desfazer exclusão de conversa */}
        {deletedUndo && (
          <div
            role="status"
            className="relative z-10 mx-auto mt-3 flex w-[calc(100%-2rem)] max-w-md items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-3.5 py-2 text-xs shadow-[var(--shadow-card)] backdrop-blur-sm animate-fade-in"
          >
            <span className="truncate text-[var(--text-secondary)]">
              {isEn ? 'Conversation deleted' : 'Conversa excluída'}:{' '}
              <strong className="font-medium text-[var(--text-primary)]">
                {deletedUndo.conv.title}
              </strong>
            </span>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={undoDeleteConversation}
              icon={<Undo2 className="h-3 w-3" aria-hidden="true" />}
            >
              {isEn ? 'Undo' : 'Desfazer'}
            </Button>
          </div>
        )}

        {/* Lista de mensagens / Estado vazio com sugestões inteligentes */}
        <div
          className="scrollbar-none relative z-10 flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8"
          aria-live="polite"
        >
          {messages.length === 0 ? (
            <div className="mx-auto flex h-full max-w-xl flex-col items-center justify-center py-8 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 text-cyan-600 shadow-[var(--shadow-card)] backdrop-blur-sm dark:text-cyan-400">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </span>
              <h1 className="mt-4 text-xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-2xl">
                {isEn ? 'How can I help?' : 'Como posso ajudar?'}
              </h1>

              <div className="mt-6 flex w-full flex-wrap items-center justify-center gap-2">
                {STARTER_CHIPS.map((chip) => {
                  const Icon = chip.icon;
                  const label = isEn ? chip.labelEn : chip.labelPt;
                  const prompt = isEn ? chip.promptEn : chip.promptPt;
                  return (
                    <button
                      key={chip.labelPt}
                      type="button"
                      disabled={isSending}
                      onClick={() => void sendMessage(prompt, label)}
                      className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/92 px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] shadow-[var(--shadow-card)] backdrop-blur-sm transition-all hover:border-cyan-500/45 hover:bg-[var(--bg-surface)] disabled:opacity-50 sm:text-sm"
                    >
                      <Icon
                        className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400"
                        aria-hidden="true"
                      />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-5">
              {messages.map((msg, msgIdx) => {
                const isUser = msg.role === 'user';
                const isLatestMessage = msgIdx === messages.length - 1;
                const selectedSet =
                  selectedActionIds[msg.id] ??
                  new Set((msg.actions ?? []).map((a) => a.id));
                const summary = summarizeProposals(
                  (msg.actions ?? []).filter((a) => selectedSet.has(a.id)).map((a) => a.action),
                  msg.period ?? null,
                  getTodayInTimezone(accountProfile.timezone),
                );
                const proposalSummary =
                  msg.actionState === 'pending' && shouldShowSummary(summary) ? summary : null;
                const showContextualReplies =
                  !isUser &&
                  isLatestMessage &&
                  !isSending &&
                  (!msg.actions || msg.actions.length === 0 || msg.actionState === 'dismissed');
                const quickReplies = showContextualReplies
                  ? buildContextualQuickReplies(msg.content, isEn)
                  : [];

                return (
                  <div
                    key={msg.id}
                    className={cn(
                      'flex items-start gap-2.5 sm:gap-3',
                      isUser ? 'justify-end' : 'justify-start',
                    )}
                  >
                    {!isUser && (
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-violet-600 dark:text-violet-300">
                        <Bot className="h-4 w-4" aria-hidden="true" />
                      </span>
                    )}

                    <div
                      className={cn(
                        'min-w-0 space-y-3',
                        isUser
                          ? 'max-w-[85%] rounded-2xl bg-[#111827] px-4 py-3 text-sm text-white dark:bg-cyan-500 dark:text-slate-950 sm:max-w-[72%]'
                          : 'max-w-full flex-1',
                      )}
                    >
                      {isUser ? (
                        <div className="space-y-2">
                          {msg.imagePreviewUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={msg.imagePreviewUrl}
                              alt="Comprovante enviado"
                              className="max-h-48 w-auto rounded-xl object-cover"
                            />
                          )}
                          <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                        </div>
                      ) : (
                        <>
                          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] sm:p-5">
                            {msg.warning && (
                              <div className="mb-3 flex items-start gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                                <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                <span>{msg.warning}</span>
                              </div>
                            )}

                            <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--text-primary)]">
                              {msg.content}
                            </p>

                            {msg.insights && msg.insights.length > 0 && (
                              <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[var(--border-subtle)] pt-3">
                                {msg.insights.map((ins) => (
                                  <Badge key={ins} tone="neutral">
                                    {ins}
                                  </Badge>
                                ))}
                              </div>
                            )}

                            {msg.providerBadge && (
                              <p className="mt-3 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                                <Clock className="h-3 w-3" aria-hidden="true" />
                                <span>{msg.providerBadge}</span>
                              </p>
                            )}
                          </div>

                          {/* Card interativo de Prévia → Confirmar → Resultado Real + Desfazer */}
                          {msg.actions && msg.actions.length > 0 && (
                            <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] sm:p-5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <Badge tone="violet">
                                    <Sparkles />
                                    Prévia ({msg.actions.length})
                                  </Badge>
                                  {msg.actionState === 'applied' && (
                                    <Badge tone="emerald">
                                      <CheckCheck />
                                      Salvo
                                    </Badge>
                                  )}
                                  {msg.actionState === 'dismissed' && (
                                    <Badge tone="neutral">Descartado</Badge>
                                  )}
                                </div>
                              </div>

                              <div className="space-y-3">
                                {msg.actions.map((item) => {
                                  const checked = selectedSet.has(item.id);
                                  const details = describeActionDetails(item.action);
                                  const disabled = msg.actionState !== 'pending';
                                  const isEditingThis =
                                    editingAction?.msgId === msg.id &&
                                    editingAction.actionId === item.id;
                                  const draft = isEditingThis ? editingAction.draft : null;

                                  return (
                                    <div
                                      key={item.id}
                                      className={cn(
                                        'rounded-xl border p-3.5 transition-colors',
                                        checked && !disabled
                                          ? 'border-cyan-500/40 bg-[var(--bg-elevated)]/70'
                                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40',
                                        disabled && 'opacity-80',
                                      )}
                                    >
                                      <div className="flex items-start gap-3">
                                        {msg.actionState === 'pending' && (
                                          <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={() => toggleActionSelection(msg.id, item.id)}
                                            aria-label={`Selecionar ação: ${item.title}`}
                                            className="mt-1 h-4 w-4 cursor-pointer rounded accent-cyan-600"
                                          />
                                        )}
                                        <div className="min-w-0 flex-1 space-y-2">
                                          <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                              <Badge tone="cyan">
                                                {CHAT_ACTION_LABELS[item.action.type]}
                                              </Badge>
                                              {item.impact && (
                                                <Badge tone={IMPACT_TONE[item.impact]}>
                                                  Impacto{' '}
                                                  {item.impact === 'medio' ? 'médio' : item.impact}
                                                </Badge>
                                              )}
                                            </div>

                                            {msg.actionState === 'pending' &&
                                              isEditableAction(item.action) &&
                                              !isEditingThis && (
                                                <Button
                                                  type="button"
                                                  variant="ghost"
                                                  size="xs"
                                                  onClick={() =>
                                                    startEditProposedAction(msg.id, item)
                                                  }
                                                  icon={<Pencil className="h-3 w-3" aria-hidden="true" />}
                                                >
                                                  Editar
                                                </Button>
                                              )}
                                          </div>

                                          <p className="text-sm font-medium text-[var(--text-primary)]">
                                            {item.title}
                                          </p>
                                          <p className="text-xs text-[var(--text-muted)]">
                                            {item.rationale}
                                          </p>

                                          {isEditingThis && draft ? (
                                            <div className="space-y-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3">
                                              {draft.type === 'create_transaction' && (
                                                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                                  <div className="sm:col-span-2">
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Descrição
                                                    </label>
                                                    <Input
                                                      inputSize="sm"
                                                      value={draft.description}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            description: e.target.value,
                                                          },
                                                        })
                                                      }
                                                    />
                                                  </div>

                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Valor (R$)
                                                    </label>
                                                    <Input
                                                      inputSize="sm"
                                                      type="number"
                                                      min={0.01}
                                                      step="0.01"
                                                      className="font-mono"
                                                      value={draft.amount}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            amount: Math.max(
                                                              0,
                                                              Number(e.target.value) || 0,
                                                            ),
                                                          },
                                                        })
                                                      }
                                                    />
                                                  </div>

                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Data
                                                    </label>
                                                    <DatePicker
                                                      size="sm"
                                                      value={draft.date}
                                                      onChange={(iso) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            date: iso,
                                                            repeatUntil: normalizeRepeatUntil(
                                                              iso,
                                                              draft.repeatUntil,
                                                            ),
                                                          },
                                                        })
                                                      }
                                                    />
                                                  </div>

                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      {isEn ? 'Repeat monthly until' : 'Repetir todo mês até'}
                                                    </label>
                                                    <Select
                                                      selectSize="sm"
                                                      aria-label={isEn ? 'Repeat monthly until' : 'Repetir todo mês até'}
                                                      value={draft.repeatUntil ?? ''}
                                                      onChange={(e) => {
                                                        const repeatUntil = (e.target.value ||
                                                          undefined) as MonthKey | undefined;
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            repeatUntil,
                                                            isFixed: draft.isFixed && !repeatUntil,
                                                          },
                                                        });
                                                      }}
                                                    >
                                                      <option value="">
                                                        {isEn ? 'Does not repeat' : 'Não repetir'}
                                                      </option>
                                                      {Array.from(
                                                        { length: MAX_REPEAT_MONTHS - 1 },
                                                        (_, i) =>
                                                          shiftMonthKey(
                                                            draft.date.slice(0, 7) as MonthKey,
                                                            i + 1,
                                                          ),
                                                      ).map((key) => (
                                                        <option key={key} value={key}>
                                                          {getMonthLabel(key, accountProfile.language)}
                                                        </option>
                                                      ))}
                                                    </Select>
                                                  </div>

                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      {isEn ? 'Forecast' : 'Previsão'}
                                                    </label>
                                                    <Select
                                                      selectSize="sm"
                                                      aria-label={isEn ? 'Forecast' : 'Previsão'}
                                                      value={draft.forecast ?? ''}
                                                      onChange={(e) => {
                                                        const flag = e.target.value;
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            forecast: isForecastFlag(flag)
                                                              ? flag
                                                              : undefined,
                                                            ...(isForecastFlag(flag)
                                                              ? { status: 'PENDENTE' as const }
                                                              : {}),
                                                          },
                                                        });
                                                      }}
                                                    >
                                                      <option value="">
                                                        {isEn ? 'Confirmed' : 'Confirmado'}
                                                      </option>
                                                      <option value="ESTIMATIVA">
                                                        {getPlanningLabel('ESTIMATIVA', isEn)}
                                                      </option>
                                                      <option value="STANDBY">
                                                        {getPlanningLabel('STANDBY', isEn)}
                                                      </option>
                                                    </Select>
                                                  </div>

                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Tipo
                                                    </label>
                                                    <Select
                                                      selectSize="sm"
                                                      value={draft.kind}
                                                      onChange={(e) => {
                                                        const nextKind = e.target.value as
                                                          | 'INCOME'
                                                          | 'EXPENSE';
                                                        const validCats =
                                                          nextKind === 'INCOME'
                                                            ? INCOME_CATEGORIES
                                                            : EXPENSE_CATEGORIES;
                                                        const nextCat = (
                                                          validCats as readonly string[]
                                                        ).includes(draft.category)
                                                          ? draft.category
                                                          : validCats[0];
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            kind: nextKind,
                                                            category: nextCat as
                                                              | IncomeCategory
                                                              | ExpenseCategory,
                                                          },
                                                        });
                                                      }}
                                                    >
                                                      <option value="EXPENSE">Saída</option>
                                                      <option value="INCOME">Entrada</option>
                                                    </Select>
                                                  </div>

                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Categoria
                                                    </label>
                                                    <Select
                                                      selectSize="sm"
                                                      value={draft.category}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            category: e.target.value as
                                                              | IncomeCategory
                                                              | ExpenseCategory,
                                                          },
                                                        })
                                                      }
                                                    >
                                                      {(draft.kind === 'INCOME'
                                                        ? INCOME_CATEGORIES
                                                        : EXPENSE_CATEGORIES
                                                      ).map((cat) => (
                                                        <option key={cat} value={cat}>
                                                          {cat}
                                                        </option>
                                                      ))}
                                                    </Select>
                                                  </div>

                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Pagamento
                                                    </label>
                                                    <Select
                                                      selectSize="sm"
                                                      value={draft.paymentMethod}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            paymentMethod: e.target
                                                              .value as PaymentMethod,
                                                          },
                                                        })
                                                      }
                                                    >
                                                      {PAYMENT_METHODS.map((pm) => (
                                                        <option key={pm} value={pm}>
                                                          {pm}
                                                        </option>
                                                      ))}
                                                    </Select>
                                                  </div>

                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Status
                                                    </label>
                                                    <Select
                                                      selectSize="sm"
                                                      value={draft.status}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            status: e.target
                                                              .value as TransactionStatus,
                                                            ...(e.target.value === 'PAGO'
                                                              ? { forecast: undefined }
                                                              : {}),
                                                          },
                                                        })
                                                      }
                                                    >
                                                      <option value="PAGO">Pago</option>
                                                      <option value="PENDENTE">Pendente</option>
                                                    </Select>
                                                  </div>
                                                </div>
                                              )}

                                              {draft.type === 'update_transaction' && (
                                                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                                  <div className="sm:col-span-2">
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Descrição
                                                    </label>
                                                    <Input
                                                      inputSize="sm"
                                                      value={draft.description ?? ''}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            description: e.target.value,
                                                          },
                                                        })
                                                      }
                                                    />
                                                  </div>
                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Valor (R$)
                                                    </label>
                                                    <Input
                                                      inputSize="sm"
                                                      type="number"
                                                      min={0.01}
                                                      step="0.01"
                                                      className="font-mono"
                                                      value={draft.amount ?? ''}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            amount: e.target.value
                                                              ? Math.max(0, Number(e.target.value))
                                                              : undefined,
                                                          },
                                                        })
                                                      }
                                                    />
                                                  </div>
                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Data
                                                    </label>
                                                    <DatePicker
                                                      size="sm"
                                                      value={draft.date ?? ''}
                                                      onChange={(iso) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: { ...draft, date: iso },
                                                        })
                                                      }
                                                    />
                                                  </div>
                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Status
                                                    </label>
                                                    <Select
                                                      selectSize="sm"
                                                      value={draft.status ?? 'PAGO'}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            status: e.target
                                                              .value as TransactionStatus,
                                                          },
                                                        })
                                                      }
                                                    >
                                                      <option value="PAGO">Pago</option>
                                                      <option value="PENDENTE">Pendente</option>
                                                    </Select>
                                                  </div>
                                                </div>
                                              )}

                                              {draft.type === 'create_goal_movement' && (
                                                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                                  <div className="sm:col-span-2">
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Descrição
                                                    </label>
                                                    <Input
                                                      inputSize="sm"
                                                      value={draft.description}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            description: e.target.value,
                                                          },
                                                        })
                                                      }
                                                    />
                                                  </div>
                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Tipo
                                                    </label>
                                                    <Select
                                                      selectSize="sm"
                                                      value={draft.movementType}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            movementType: e.target.value as
                                                              | 'APORTE'
                                                              | 'RESGATE'
                                                              | 'PAGAMENTO',
                                                          },
                                                        })
                                                      }
                                                    >
                                                      <option value="APORTE">Aporte</option>
                                                      <option value="RESGATE">Resgate</option>
                                                      <option value="PAGAMENTO">Pagamento</option>
                                                    </Select>
                                                  </div>
                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Valor (R$)
                                                    </label>
                                                    <Input
                                                      inputSize="sm"
                                                      type="number"
                                                      min={0.01}
                                                      step="0.01"
                                                      className="font-mono"
                                                      value={draft.amount}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            amount: Math.max(
                                                              0,
                                                              Number(e.target.value) || 0,
                                                            ),
                                                          },
                                                        })
                                                      }
                                                    />
                                                  </div>
                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Pagamento
                                                    </label>
                                                    <Select
                                                      selectSize="sm"
                                                      value={draft.paymentMethod}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            paymentMethod: e.target
                                                              .value as PaymentMethod,
                                                          },
                                                        })
                                                      }
                                                    >
                                                      {PAYMENT_METHODS.map((pm) => (
                                                        <option key={pm} value={pm}>
                                                          {pm}
                                                        </option>
                                                      ))}
                                                    </Select>
                                                  </div>
                                                </div>
                                              )}

                                              {draft.type === 'create_weekly_task' && (
                                                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                                  <div className="sm:col-span-2">
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Título da tarefa
                                                    </label>
                                                    <Input
                                                      inputSize="sm"
                                                      value={draft.title}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            title: e.target.value,
                                                          },
                                                        })
                                                      }
                                                    />
                                                  </div>
                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Categoria
                                                    </label>
                                                    <Select
                                                      selectSize="sm"
                                                      value={draft.category}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            category: e.target
                                                              .value as RoutineCategoryId,
                                                          },
                                                        })
                                                      }
                                                    >
                                                      {ROUTINE_CATEGORIES.map((cat) => (
                                                        <option key={cat} value={cat}>
                                                          {ROUTINE_CATEGORY_LABELS[cat]}
                                                        </option>
                                                      ))}
                                                    </Select>
                                                  </div>
                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Prioridade
                                                    </label>
                                                    <Select
                                                      selectSize="sm"
                                                      value={draft.priority}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            priority: e.target
                                                              .value as TaskPriority,
                                                          },
                                                        })
                                                      }
                                                    >
                                                      <option value="ALTA">Alta</option>
                                                      <option value="MEDIA">Média</option>
                                                      <option value="BAIXA">Baixa</option>
                                                    </Select>
                                                  </div>
                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Meta na semana
                                                    </label>
                                                    <Input
                                                      inputSize="sm"
                                                      type="number"
                                                      min={1}
                                                      max={21}
                                                      className="font-mono"
                                                      value={draft.targetCount}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            targetCount: Math.max(
                                                              1,
                                                              Number(e.target.value) || 1,
                                                            ),
                                                          },
                                                        })
                                                      }
                                                    />
                                                  </div>
                                                </div>
                                              )}

                                              {draft.type === 'toggle_habit' && (
                                                <div>
                                                  <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                    Dia da semana
                                                  </label>
                                                  <Select
                                                    selectSize="sm"
                                                    value={draft.day}
                                                    onChange={(e) =>
                                                      setEditingAction({
                                                        msgId: msg.id,
                                                        actionId: item.id,
                                                        draft: {
                                                          ...draft,
                                                          day: e.target.value as DayOfWeek,
                                                        },
                                                      })
                                                    }
                                                  >
                                                    {DAYS_OF_WEEK.map((d) => (
                                                      <option key={d} value={d}>
                                                        {DAY_LABELS[d]}
                                                      </option>
                                                    ))}
                                                  </Select>
                                                </div>
                                              )}

                                              {draft.type === 'create_schedule_block' && (
                                                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                                  <div className="sm:col-span-2">
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Título do bloco
                                                    </label>
                                                    <Input
                                                      inputSize="sm"
                                                      value={draft.title}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            title: e.target.value,
                                                          },
                                                        })
                                                      }
                                                    />
                                                  </div>
                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Dia
                                                    </label>
                                                    <Select
                                                      selectSize="sm"
                                                      value={draft.day}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            day: e.target.value as DayOfWeek,
                                                          },
                                                        })
                                                      }
                                                    >
                                                      {DAYS_OF_WEEK.map((d) => (
                                                        <option key={d} value={d}>
                                                          {DAY_LABELS[d]}
                                                        </option>
                                                      ))}
                                                    </Select>
                                                  </div>
                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Início
                                                    </label>
                                                    <Select
                                                      selectSize="sm"
                                                      value={draft.startTime}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            startTime: e.target.value as TimeSlot,
                                                          },
                                                        })
                                                      }
                                                    >
                                                      {TIME_SLOTS_30MIN.map((slot) => (
                                                        <option key={slot} value={slot}>
                                                          {slot}
                                                        </option>
                                                      ))}
                                                    </Select>
                                                  </div>
                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Duração (blocos de 30m)
                                                    </label>
                                                    <Input
                                                      inputSize="sm"
                                                      type="number"
                                                      min={1}
                                                      max={12}
                                                      className="font-mono"
                                                      value={draft.durationSlots}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            durationSlots: Math.max(
                                                              1,
                                                              Math.min(12, Number(e.target.value) || 1),
                                                            ),
                                                          },
                                                        })
                                                      }
                                                    />
                                                  </div>
                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Categoria
                                                    </label>
                                                    <Select
                                                      selectSize="sm"
                                                      value={draft.category}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            category: e.target
                                                              .value as RoutineCategoryId,
                                                          },
                                                        })
                                                      }
                                                    >
                                                      {ROUTINE_CATEGORIES.map((cat) => (
                                                        <option key={cat} value={cat}>
                                                          {ROUTINE_CATEGORY_LABELS[cat]}
                                                        </option>
                                                      ))}
                                                    </Select>
                                                  </div>
                                                </div>
                                              )}

                                              {draft.type === 'create_dated_milestone' && (
                                                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                                  <div className="sm:col-span-2">
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Título do marco
                                                    </label>
                                                    <Input
                                                      inputSize="sm"
                                                      maxLength={120}
                                                      value={draft.title}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: { ...draft, title: e.target.value },
                                                        })
                                                      }
                                                    />
                                                  </div>
                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Início
                                                    </label>
                                                    <DatePicker
                                                      size="sm"
                                                      ariaLabel="Data de início"
                                                      value={draft.startDate}
                                                      onChange={(startDate) =>
                                                        startDate &&
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            startDate,
                                                            endDate:
                                                              draft.endDate === draft.startDate ||
                                                              draft.endDate < startDate
                                                                ? startDate
                                                                : draft.endDate,
                                                          },
                                                        })
                                                      }
                                                    />
                                                  </div>
                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Término
                                                    </label>
                                                    <DatePicker
                                                      size="sm"
                                                      ariaLabel="Data de término"
                                                      value={draft.endDate}
                                                      onChange={(endDate) =>
                                                        endDate &&
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            endDate:
                                                              endDate < draft.startDate
                                                                ? draft.startDate
                                                                : endDate,
                                                          },
                                                        })
                                                      }
                                                    />
                                                  </div>
                                                  <div className="sm:col-span-2">
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Categoria
                                                    </label>
                                                    <Select
                                                      selectSize="sm"
                                                      value={draft.category}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: { ...draft, category: e.target.value },
                                                        })
                                                      }
                                                    >
                                                      {ROUTINE_CATEGORIES.map((cat) => (
                                                        <option key={cat} value={cat}>
                                                          {ROUTINE_CATEGORY_LABELS[cat]}
                                                        </option>
                                                      ))}
                                                    </Select>
                                                  </div>
                                                </div>
                                              )}

                                              {draft.type === 'update_performance_goal' && (
                                                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Valor atual
                                                    </label>
                                                    <Input
                                                      inputSize="sm"
                                                      type="number"
                                                      min={0}
                                                      step="any"
                                                      className="font-mono"
                                                      value={draft.currentValue}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            currentValue: Math.max(
                                                              0,
                                                              Number(e.target.value) || 0,
                                                            ),
                                                          },
                                                        })
                                                      }
                                                    />
                                                  </div>
                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Status
                                                    </label>
                                                    <Select
                                                      selectSize="sm"
                                                      value={draft.status}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            status: e.target.value as GoalStatus,
                                                          },
                                                        })
                                                      }
                                                    >
                                                      <option value="PLANEJADA">Planejada</option>
                                                      <option value="EM_ANDAMENTO">Em andamento</option>
                                                      <option value="CONCLUIDA">Concluída</option>
                                                      <option value="ATRASADA">Atrasada</option>
                                                    </Select>
                                                  </div>
                                                </div>
                                              )}

                                              {draft.type === 'add_plan_item' && (
                                                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Item
                                                    </label>
                                                    <Input
                                                      inputSize="sm"
                                                      value={draft.name}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            name: e.target.value,
                                                          },
                                                        })
                                                      }
                                                    />
                                                  </div>
                                                  <div>
                                                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                      Detalhes
                                                    </label>
                                                    <Input
                                                      inputSize="sm"
                                                      value={draft.details}
                                                      onChange={(e) =>
                                                        setEditingAction({
                                                          msgId: msg.id,
                                                          actionId: item.id,
                                                          draft: {
                                                            ...draft,
                                                            details: e.target.value,
                                                          },
                                                        })
                                                      }
                                                    />
                                                  </div>
                                                </div>
                                              )}

                                              {draft.type === 'update_consistency_target' && (
                                                <div>
                                                  <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                                                    Nova meta de constância (%)
                                                  </label>
                                                  <Input
                                                    inputSize="sm"
                                                    type="number"
                                                    min={10}
                                                    max={100}
                                                    className="font-mono"
                                                    value={draft.targetPercent}
                                                    onChange={(e) =>
                                                      setEditingAction({
                                                        msgId: msg.id,
                                                        actionId: item.id,
                                                        draft: {
                                                          ...draft,
                                                          targetPercent: Math.min(
                                                            100,
                                                            Math.max(10, Number(e.target.value) || 10),
                                                          ),
                                                        },
                                                      })
                                                    }
                                                  />
                                                </div>
                                              )}

                                              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-2.5">
                                                <Button
                                                  type="button"
                                                  variant="ghost"
                                                  size="xs"
                                                  onClick={cancelEditProposedAction}
                                                >
                                                  Cancelar
                                                </Button>
                                                <Button
                                                  type="button"
                                                  variant="outline"
                                                  size="xs"
                                                  onClick={() =>
                                                    saveEditedProposedAction(msg, false)
                                                  }
                                                >
                                                  Salvar prévia
                                                </Button>
                                                <Button
                                                  type="button"
                                                  variant="primary"
                                                  size="xs"
                                                  onClick={() =>
                                                    saveEditedProposedAction(msg, true)
                                                  }
                                                  icon={<Check className="h-3 w-3" aria-hidden="true" />}
                                                >
                                                  Salvar e lançar
                                                </Button>
                                              </div>
                                            </div>
                                          ) : (
                                            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-lg bg-[var(--bg-surface)] px-3 py-2 text-xs sm:grid-cols-3">
                                              {details.map((d) => (
                                                <div key={`${item.id}-${d.label}`}>
                                                  <dt className="text-[10px] font-medium uppercase text-[var(--text-muted)]">
                                                    {d.label}
                                                  </dt>
                                                  <dd className="font-medium text-[var(--text-primary)] tabular-nums">
                                                    {d.value}
                                                  </dd>
                                                </div>
                                              ))}
                                            </dl>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>

                              {/* Total dos lançamentos selecionados, limitado ao período citado */}
                              {proposalSummary && (
                                <div className="space-y-0.5 rounded-xl bg-[var(--bg-elevated)]/60 px-3 py-2 text-xs tabular-nums text-[var(--text-secondary)]">
                                  {describeProposalSummary(proposalSummary, isEn).map((line, i) => (
                                    <p
                                      key={line}
                                      className={cn(
                                        'break-words',
                                        i === 0 && 'font-semibold text-[var(--text-primary)]',
                                      )}
                                    >
                                      {line}
                                    </p>
                                  ))}
                                </div>
                              )}

                              {/* Ações rápidas de confirmação em 1 clique */}
                              {msg.actionState === 'pending' && (
                                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => dismissActions(msg.id)}
                                    icon={<X className="h-3.5 w-3.5" aria-hidden="true" />}
                                  >
                                    {isEn ? 'Decline' : 'Recusar'}
                                  </Button>
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    disabled={selectedSet.size === 0}
                                    onClick={() => confirmAndApplyActions(msg)}
                                    icon={<Check className="h-3.5 w-3.5" aria-hidden="true" />}
                                  >
                                    {isEn
                                      ? `Accept & apply (${selectedSet.size})`
                                      : `Aceitar e enviar (${selectedSet.size})`}
                                  </Button>
                                </div>
                              )}

                              {/* Mini-resumo real pós-ação + links diretos + Desfazer + próximos passos */}
                              {msg.actionState === 'applied' && msg.appliedOutcome && (
                                <div className="space-y-3 rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-3.5">
                                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                    <div className="space-y-1 text-xs text-emerald-800 dark:text-emerald-200">
                                      <p className="flex items-center gap-1.5 font-semibold">
                                        <CheckCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                                        {msg.appliedOutcome.appliedCount}{' '}
                                        {msg.appliedOutcome.appliedCount === 1
                                          ? 'alteração salva com sucesso'
                                          : 'alterações salvas com sucesso'}
                                      </p>
                                      {msg.appliedOutcome.summaryLines.map((line) => (
                                        <p key={line} className="tabular-nums">
                                          · {line}
                                        </p>
                                      ))}
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2">
                                      {msg.appliedOutcome.links?.map((lnk) => (
                                        <Link
                                          key={lnk.href}
                                          href={lnk.href}
                                          className={buttonClasses('secondary', 'sm')}
                                        >
                                          {lnk.label}
                                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                                        </Link>
                                      ))}
                                      {(canUndo ||
                                        msg.appliedOutcome.previousConsistencyTarget !== undefined) &&
                                        !msg.appliedOutcome.undone && (
                                          <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => undoMessageActions(msg)}
                                            icon={<Undo2 className="h-3.5 w-3.5" />}
                                          >
                                            Desfazer
                                          </Button>
                                        )}
                                    </div>
                                  </div>

                                  {msg.appliedOutcome.followUps &&
                                    msg.appliedOutcome.followUps.length > 0 &&
                                    !msg.appliedOutcome.undone && (
                                      <div className="flex flex-wrap items-center gap-1.5 border-t border-emerald-500/20 pt-2.5">
                                        <span className="text-[11px] font-medium text-emerald-900/75 dark:text-emerald-200/80">
                                          Próximo passo:
                                        </span>
                                        {msg.appliedOutcome.followUps.map((chip) => (
                                          <button
                                            key={chip}
                                            type="button"
                                            disabled={isSending}
                                            onClick={() => void sendMessage(chip)}
                                            className="cursor-pointer rounded-full border border-emerald-600/25 bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:border-emerald-500/50 hover:bg-[var(--bg-elevated)] disabled:opacity-50"
                                          >
                                            {chip}
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Chips de ação rápida pós-resposta (1 clique sem redigitar) */}
                          {quickReplies.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              {quickReplies.map((qr) => (
                                <button
                                  key={qr.label}
                                  type="button"
                                  disabled={isSending}
                                  onClick={() => void sendMessage(qr.prompt)}
                                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/92 px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] shadow-2xs backdrop-blur-sm transition-colors hover:border-cyan-500/45 hover:text-[var(--text-primary)] disabled:opacity-50"
                                >
                                  <Sparkles
                                    className="h-3 w-3 shrink-0 text-cyan-600 dark:text-cyan-400"
                                    aria-hidden="true"
                                  />
                                  <span>{qr.label}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    {isUser && (
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                        <User className="h-4 w-4" aria-hidden="true" />
                      </span>
                    )}
                  </div>
                );
              })}

              {isSending && (
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-violet-600 dark:text-violet-300">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  </span>
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs text-[var(--text-muted)]">
                    Analisando…
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Compositor fixo na parte inferior (Imagem + Voz + Texto) */}
        <div className="relative z-10 shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/92 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:px-6 md:pb-3 lg:px-8">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="mx-auto max-w-3xl space-y-2"
          >
            {/* Aviso discreto (microfone / erro de imagem / transcrição / visão indisponível) */}
            {(composerNotice || audioRecorder.error) && (
              <div
                role="status"
                className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200 animate-fade-in"
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>{composerNotice ?? audioRecorder.error}</span>
                  {!supportsVision && composerNotice === visionUnavailableHint && (
                    <Link
                      href="/settings/ai"
                      className="font-semibold underline underline-offset-2 hover:opacity-80"
                    >
                      {isEn ? 'Open AI Settings →' : 'Configurar IA →'}
                    </Link>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setComposerNotice(null);
                    audioRecorder.clearError();
                  }}
                  aria-label="Fechar aviso"
                  className="shrink-0 rounded p-0.5 hover:bg-amber-500/15"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Indicador visual enquanto grava áudio ou transcreve */}
            {audioRecorder.isRecording && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 animate-fade-in"
              >
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-pulse" aria-hidden="true" />
                  <span>Gravando áudio</span>
                  <span className="font-mono tabular-nums text-rose-600 dark:text-rose-300">
                    {audioRecorder.formattedDuration}
                  </span>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={audioRecorder.stopAndTranscribe}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-rose-700"
                  >
                    <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                    Parar e transcrever
                  </button>
                  <button
                    type="button"
                    onClick={audioRecorder.cancelRecording}
                    aria-label="Cancelar gravação"
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-rose-700 hover:bg-rose-500/15 dark:text-rose-300"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {audioRecorder.isTranscribing && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-cyan-500/25 bg-cyan-500/10 px-3 py-2 text-xs font-medium text-cyan-800 dark:text-cyan-200 animate-fade-in"
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Transcrevendo sua fala…</span>
              </div>
            )}

            {/* Miniatura removível da imagem anexada */}
            {pendingImage && (
              <div className="flex items-center gap-2.5 animate-fade-in">
                <div className="relative inline-flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 pr-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={pendingImage.previewUrl}
                    alt={pendingImage.fileName}
                    className="h-12 w-12 rounded-lg object-cover"
                  />
                  <div className="min-w-0 max-w-[180px]">
                    <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                      {pendingImage.fileName}
                    </p>
                    <p className="text-[10px] text-[var(--text-muted)]">
                      Comprovante pronto para leitura
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPendingImage(null)}
                    aria-label="Remover imagem anexada"
                    className="absolute -right-1.5 -top-1.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-[#111827] text-white shadow-sm hover:bg-rose-600 dark:bg-slate-200 dark:text-slate-950"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-end gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 transition-colors focus-within:border-[var(--border-strong)]">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleImageFileChange(e)}
                className="hidden"
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => void handleImageFileChange(e)}
                className="hidden"
              />

              {/* Botão de galeria / imagem */}
              <span
                className="inline-flex shrink-0"
                title={
                  supportsVision
                    ? visionStatus?.visionProviderLabel
                      ? `Enviar imagem da galeria (${visionStatus.visionProviderLabel})`
                      : 'Enviar imagem da galeria'
                    : visionUnavailableHint
                }
              >
                <button
                  type="button"
                  disabled={!supportsVision || isSending || isPreparingImage}
                  onClick={() => {
                    if (!supportsVision) {
                      setComposerNotice(visionUnavailableHint);
                      return;
                    }
                    fileInputRef.current?.click();
                  }}
                  aria-label={
                    supportsVision
                      ? 'Anexar foto de compra ou comprovante'
                      : visionUnavailableHint
                  }
                  className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors',
                    supportsVision
                      ? 'cursor-pointer hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] disabled:opacity-45'
                      : 'cursor-not-allowed opacity-50',
                  )}
                >
                  {isPreparingImage ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <ImagePlus className="h-4.5 w-4.5" aria-hidden="true" />
                  )}
                </button>
              </span>

              {/* Atalho direto para câmera traseira no celular */}
              <span
                className="inline-flex shrink-0 sm:hidden"
                title={supportsVision ? 'Tirar foto com a câmera' : visionUnavailableHint}
              >
                <button
                  type="button"
                  disabled={!supportsVision || isSending || isPreparingImage}
                  onClick={() => {
                    if (!supportsVision) {
                      setComposerNotice(visionUnavailableHint);
                      return;
                    }
                    cameraInputRef.current?.click();
                  }}
                  aria-label={
                    supportsVision
                      ? 'Tirar foto de comprovante com a câmera'
                      : visionUnavailableHint
                  }
                  className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors',
                    supportsVision
                      ? 'cursor-pointer hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] disabled:opacity-45'
                      : 'cursor-not-allowed opacity-50',
                  )}
                >
                  <Camera className="h-4.5 w-4.5" aria-hidden="true" />
                </button>
              </span>

              <label htmlFor="assistant-chat-input" className="sr-only">
                Mensagem para o Assistente IA
              </label>
              <textarea
                id="assistant-chat-input"
                ref={textareaRef}
                rows={1}
                data-no-focus-ring="true"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onPaste={handleTextareaPaste}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage(input);
                  }
                }}
                placeholder="Pergunte ou registre algo..."
                className="scrollbar-none max-h-32 min-h-[40px] flex-1 resize-none border-0 bg-transparent px-1.5 py-2 text-base text-[var(--text-primary)] outline-none ring-0 placeholder:text-[var(--text-muted)] focus:border-0 focus:outline-none focus:ring-0 focus-visible:outline-none md:text-sm"
              />

              {/* Botão de microfone (MediaRecorder -> Groq Whisper) */}
              <button
                type="button"
                disabled={isSending || audioRecorder.isTranscribing}
                onClick={toggleVoiceInput}
                aria-label={
                  audioRecorder.isRecording
                    ? 'Parar e transcrever gravação'
                    : 'Gravar fala por microfone'
                }
                title={
                  audioRecorder.isRecording
                    ? 'Parar e transcrever'
                    : 'Falar por microfone'
                }
                className={cn(
                  'flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl transition-colors disabled:opacity-45',
                  audioRecorder.isRecording
                    ? 'bg-rose-500/15 text-rose-600 animate-pulse dark:text-rose-400'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]',
                )}
              >
                {audioRecorder.isTranscribing ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : audioRecorder.isRecording ? (
                  <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                ) : (
                  <Mic className="h-4.5 w-4.5" aria-hidden="true" />
                )}
              </button>

              {/* Botão enviar */}
              <Button
                type="submit"
                variant="primary"
                size="icon"
                className="h-10 w-10 shrink-0"
                disabled={!canSend}
                aria-label="Enviar mensagem"
                icon={
                  isSending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <SendHorizontal className="h-4 w-4" />
                  )
                }
              />
            </div>

            <p className="hidden text-center text-[11px] text-[var(--text-muted)] sm:block">
              <strong className="font-semibold text-[var(--text-secondary)]">Enter</strong> envia ·{' '}
              <strong className="font-semibold text-[var(--text-secondary)]">Shift+Enter</strong>{' '}
              quebra linha ·{' '}
              {supportsVision
                ? 'Envie fotos de comprovantes ou fale pelo microfone.'
                : 'Fale pelo microfone.'}
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
