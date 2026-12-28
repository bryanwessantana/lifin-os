'use client';

import {
  ArrowRight,
  Bot,
  Check,
  CheckCheck,
  CircleAlert,
  Clock,
  Cpu,
  History,
  ImagePlus,
  Loader2,
  MessageSquarePlus,
  Mic,
  PanelLeft,
  Pencil,
  SendHorizontal,
  Settings2,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  User,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { UpgradeNotice } from '@/components/plans/FeatureGate';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button, buttonClasses } from '@/components/ui/Button';
import { AssistantPageSkeleton } from '@/components/ui/PageSkeletons';
import { useLifeOs } from '@/context/LifeOsContext';
import {
  ALLOWED_CHAT_IMAGE_MIMES,
  buildCompactChatContext,
  buildPostActionMetadata,
  CHAT_ACTION_LABELS,
  deduplicateConversationTitle,
  MAX_CHAT_IMAGE_BYTES,
  type AssistantChatAction,
  type ChatHistoryTurn,
  type ChatImageMimeType,
  type PostActionLink,
  type ProposedChatAction,
} from '@/lib/assistantChat';
import { calculateGoalProgress } from '@/lib/calculations';
import { cn } from '@/lib/cn';
import { getTodayInTimezone } from '@/lib/dateUtils';
import { formatBRL, formatDateBR, formatPercent } from '@/lib/format';
import { createLocalId } from '@/lib/ids';
import { calculateFinanceRouteMetrics } from '@/lib/metrics';
import { getMonthLabel, getMonthRecord } from '@/lib/months';
import type { SafeAiConfigDto } from '@/lib/server/aiConfig';
import { useAnimatedPresence } from '@/lib/useAnimatedPresence';
import { DAY_LABELS } from '@/types/routine';

const STARTER_CHIPS: Array<{ label: string; prompt: string }> = [
  {
    label: 'Resumo do mês',
    prompt: 'Faça um resumo financeiro executivo deste mês com sobra, pendências e pontos de atenção.',
  },
  {
    label: 'Fechar meu dia',
    prompt: 'Me ajude a fechar meu dia: o que falta nos hábitos, tarefas e contas de hoje?',
  },
  {
    label: 'Minhas metas',
    prompt: 'Como estão minhas metas financeiras e de performance? Quanto falta e quanto posso aportar este mês?',
  },
  {
    label: 'Nova tarefa',
    prompt: 'Quero adicionar uma tarefa prioritária na minha semana atual.',
  },
];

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
  actionState?: 'pending' | 'applied' | 'dismissed';
  appliedOutcome?: AppliedOutcome;
  providerBadge?: string;
  warning?: string;
}

interface ChatConversation {
  id: string;
  title: string;
  updatedAt: string;
  messages: ChatMessage[];
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

const THREADS_KEY_PREFIX = 'lifin-os:assistant-chat:v1:';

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

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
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

function describeActionDetails(action: AssistantChatAction): Array<{ label: string; value: string }> {
  switch (action.type) {
    case 'create_transaction':
      return [
        { label: 'Tipo', value: action.kind === 'INCOME' ? 'Entrada' : 'Saída' },
        { label: 'Valor', value: formatBRL(action.amount) },
        { label: 'Categoria', value: action.category },
        { label: 'Pagamento', value: action.paymentMethod },
        { label: 'Data', value: formatDateBR(action.date) },
        { label: 'Status', value: action.status === 'PAGO' ? 'Pago' : 'Pendente' },
      ];
    case 'update_transaction': {
      const rows: Array<{ label: string; value: string }> = [
        { label: 'Tipo', value: action.kind === 'INCOME' ? 'Entrada' : 'Saída' },
      ];
      if (action.description) rows.push({ label: 'Descrição', value: action.description });
      if (action.amount !== undefined) rows.push({ label: 'Novo valor', value: formatBRL(action.amount) });
      if (action.status) rows.push({ label: 'Status', value: action.status === 'PAGO' ? 'Pago' : 'Pendente' });
      if (action.date) rows.push({ label: 'Data', value: formatDateBR(action.date) });
      if (action.category) rows.push({ label: 'Categoria', value: action.category });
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
    toggleTransactionStatus,
    addGoalMovement,
    addWeeklyTask,
    toggleHabitDay,
    saveScheduleBlock,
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
  const [activeId, setActiveId] = useState<string | null>(null);
  const [editingConvId, setEditingConvId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const mobileDrawer = useAnimatedPresence(sidebarOpen, 220);

  // Imagem de compra/comprovante anexada
  const [pendingImage, setPendingImage] = useState<PendingImageAttachment | null>(null);
  const [isPreparingImage, setIsPreparingImage] = useState(false);
  const [composerNotice, setComposerNotice] = useState<string | null>(null);

  // Entrada por microfone (Web Speech API)
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const speechBaseInputRef = useRef('');

  const [activeModelInfo, setActiveModelInfo] = useState<{
    providerLabel: string;
    model: string;
    mode: string;
    fallbackUsed?: boolean;
  } | null>(null);
  const [selectedActionIds, setSelectedActionIds] = useState<Record<string, Set<string>>>({});

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Carrega conversas recentes do localStorage após hidratação
  useEffect(() => {
    if (!isHydrated) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      const stored = loadConversations(activeNamespace);
      setConversations(stored);
      if (stored.length > 0) {
        setActiveId((prev) => prev ?? stored[0].id);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeNamespace, isHydrated]);

  // Busca provedor e modelo ativos configurados no servidor
  useEffect(() => {
    if (!isHydrated || !isCloudSession) return;
    let cancelled = false;
    void fetch('/api/integrations/ai', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { config?: SafeAiConfigDto } | null) => {
        if (cancelled || !payload?.config) return;
        const cfg = payload.config;
        setActiveModelInfo((prev) =>
          prev ?? {
            providerLabel: PROVIDER_LABELS[cfg.provider] ?? cfg.provider,
            model: cfg.activeModel || cfg.model,
            mode: cfg.status === 'connected' ? cfg.mode : 'local',
            fallbackUsed: false,
          },
        );
      })
      .catch(() => {
        // mantém fallback discreto
      });
    return () => {
      cancelled = true;
    };
  }, [isCloudSession, isHydrated]);

  // Fecha o drawer mobile com Esc
  useEffect(() => {
    if (!sidebarOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSidebarOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sidebarOpen]);

  // Encerra reconhecimento de voz ao desmontar
  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort?.();
      } catch {
        // ignore
      }
    };
  }, []);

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

  const startNewConversation = () => {
    setActiveId(null);
    setSidebarOpen(false);
    textareaRef.current?.focus();
  };

  const deleteConversation = (id: string) => {
    persistConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeId === id) {
      setActiveId(null);
    }
    if (editingConvId === id) {
      setEditingConvId(null);
      setEditingTitle('');
    }
  };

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

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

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

  const toggleVoiceInput = () => {
    setComposerNotice(null);

    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setComposerNotice(
        'Ditado por voz não suportado neste navegador. Digite ou envie uma foto.',
      );
      return;
    }

    try {
      const recognition = new Ctor();
      recognition.lang = accountProfile.language === 'en' ? 'en-US' : 'pt-BR';
      recognition.continuous = false;
      recognition.interimResults = true;
      speechBaseInputRef.current = input.trim();

      recognition.onresult = (event) => {
        const parts: string[] = [];
        for (let i = 0; i < event.results.length; i++) {
          const transcript = event.results[i]?.[0]?.transcript;
          if (transcript) parts.push(transcript);
        }
        const spoken = parts.join(' ').trim();
        const prefix = speechBaseInputRef.current;
        setInput(prefix ? `${prefix} ${spoken}` : spoken);
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setComposerNotice('Permissão de microfone negada. Libere o microfone no navegador.');
        } else if (event.error && event.error !== 'no-speech' && event.error !== 'aborted') {
          setComposerNotice('Não foi possível transcrever o áudio agora. Tente novamente.');
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
      setComposerNotice('Não foi possível iniciar o microfone neste dispositivo.');
    }
  };

  const sendMessage = async (rawText: string, titleHint?: string) => {
    const text = rawText.trim();
    const attached = pendingImage;
    if ((!text && !attached) || isSending) return;

    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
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
      setActiveModelInfo({
        providerLabel,
        model: modelName,
        mode: payload.mode || 'managed',
        fallbackUsed: Boolean(payload.fallbackUsed),
      });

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

  const confirmAndApplyActions = (msg: ChatMessage) => {
    if (!activeConversation || !msg.actions || msg.actions.length === 0) return;
    const selectedSet =
      selectedActionIds[msg.id] ?? new Set(msg.actions.map((a) => a.id));
    const toApply = msg.actions.filter((a) => selectedSet.has(a.id));
    if (toApply.length === 0) return;

    const monthRec = getMonthRecord(financeData, selectedMonthKey);
    const beforeMetrics = calculateFinanceRouteMetrics(monthRec);
    let surplusDelta = 0;
    const summaryLines: string[] = [];
    let appliedCount = 0;
    let previousConsistencyTarget: number | undefined;
    const appliedActions: AssistantChatAction[] = [];

    for (const item of toApply) {
      const act = item.action;
      switch (act.type) {
        case 'create_transaction': {
          addTransaction({
            kind: act.kind,
            description: act.description,
            category: act.category,
            amount: act.amount,
            paymentMethod: act.paymentMethod,
            date: act.date,
            status: act.status,
            isPlanned: act.isPlanned,
            isFixed: act.isFixed,
            goalId: act.goalId,
          });
          if (act.date.slice(0, 7) === selectedMonthKey) {
            surplusDelta += act.kind === 'INCOME' ? act.amount : -act.amount;
          }
          appliedCount += 1;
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
            act.isFixed !== undefined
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
            });
          }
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
    persistConversations((prev) =>
      prev.map((c) =>
        c.id === tid
          ? {
              ...c,
              messages: c.messages.map((m) =>
                m.id === msg.id
                  ? {
                      ...m,
                      actionState: 'applied',
                      appliedOutcome: {
                        appliedCount,
                        summaryLines,
                        links: postMeta.links,
                        followUps: postMeta.followUps,
                        previousConsistencyTarget,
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
    const undoableSteps = Math.max(
      0,
      msg.appliedOutcome.appliedCount - (prevTarget !== undefined ? 1 : 0),
    );
    for (let i = 0; i < undoableSteps; i++) {
      undo();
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

  const activeProviderDisplay = activeModelInfo
    ? `${activeModelInfo.providerLabel} · ${activeModelInfo.model}`
    : isCloudSession
      ? 'Conectando…'
      : 'Motor local';

  const canSend = (input.trim().length > 0 || pendingImage !== null) && !isSending && !isPreparingImage;

  const renderConversationsContent = (isMobile: boolean) => (
    <>
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3.5">
        <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
          Conversas
        </span>
        {isMobile && (
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Fechar histórico de conversas"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="p-3">
        <Button
          variant="primary"
          size="sm"
          className="h-10 w-full justify-center"
          onClick={startNewConversation}
          icon={<MessageSquarePlus className="h-4 w-4" aria-hidden="true" />}
        >
          Nova conversa
        </Button>
      </div>

      <div className="scrollbar-none flex-1 overflow-y-auto px-3 pb-4">
        <p className="flex items-center gap-1.5 px-2 pb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          <History className="h-3 w-3" aria-hidden="true" />
          Conversas recentes
        </p>

        {conversations.length === 0 ? (
          <p className="px-2 py-4 text-xs text-[var(--text-muted)]">
            Nenhuma conversa ainda.
          </p>
        ) : (
          <div className="space-y-1">
            {conversations.map((conv) => {
              const active = conv.id === activeId;
              const isEditing = editingConvId === conv.id;
              return (
                <div
                  key={conv.id}
                  className={cn(
                    'group flex min-h-[40px] items-center gap-1 rounded-xl px-2.5 py-1.5 transition-colors',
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
                        aria-label="Renomear conversa"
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
                        aria-label="Salvar nome da conversa"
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
                        aria-label="Cancelar renomeação"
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
                        }}
                        title={conv.title}
                        className="min-w-0 flex-1 cursor-pointer truncate text-left text-xs font-medium"
                      >
                        {conv.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => startRenameConversation(conv)}
                        aria-label={`Renomear conversa ${conv.title}`}
                        title="Renomear"
                        className="shrink-0 cursor-pointer rounded-md p-1.5 text-[var(--text-muted)] opacity-100 transition-opacity hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteConversation(conv.id)}
                        aria-label={`Excluir conversa ${conv.title}`}
                        title="Excluir"
                        className="shrink-0 cursor-pointer rounded-md p-1.5 text-[var(--text-muted)] opacity-100 transition-opacity hover:bg-rose-500/10 hover:text-rose-600 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );

  return (
    <div className="flex h-[calc(100dvh-4rem-4.25rem-env(safe-area-inset-bottom))] w-full overflow-hidden md:h-[calc(100dvh-4rem)] animate-fade-in">
      {/* Sidebar desktop limpa (>= lg): apenas Nova conversa + Conversas recentes */}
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

      {/* Área Principal de Chat */}
      <div className="flex min-w-0 flex-1 flex-col bg-[var(--bg-app)]">
        {/* Topo interno minimalista (1 linha compacta) */}
        <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Abrir histórico de conversas"
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] lg:hidden"
            >
              <PanelLeft className="h-4 w-4" aria-hidden="true" />
            </button>

            <Badge
              tone={activeModelInfo?.fallbackUsed ? 'amber' : 'neutral'}
              className="max-w-[220px] truncate font-mono sm:max-w-md"
              title={
                activeModelInfo?.fallbackUsed
                  ? `Fallback automático ativo: ${activeProviderDisplay}`
                  : activeProviderDisplay
              }
            >
              <Cpu className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{activeProviderDisplay}</span>
            </Badge>
          </div>

          <Link
            href="/settings/ai"
            aria-label="Configurar IA"
            title="Configurar provedor e chave de IA"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <Settings2 className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {/* Lista de mensagens / Estado vazio minimalista */}
        <div
          className="scrollbar-none flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8"
          aria-live="polite"
        >
          {messages.length === 0 ? (
            <div className="mx-auto flex h-full max-w-md flex-col items-center justify-center py-8 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-violet-600 shadow-[var(--shadow-card)] dark:text-violet-300">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </span>
              <h1 className="mt-4 text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                Como posso ajudar?
              </h1>

              <div className="mt-6 grid w-full grid-cols-2 gap-2.5">
                {STARTER_CHIPS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    disabled={isSending}
                    onClick={() => void sendMessage(chip.prompt, chip.label)}
                    className="flex min-h-[44px] cursor-pointer items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-center text-xs font-medium text-[var(--text-primary)] shadow-[var(--shadow-card)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] disabled:opacity-50 sm:text-sm"
                  >
                    <span className="truncate">{chip.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-5">
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                const selectedSet =
                  selectedActionIds[msg.id] ??
                  new Set((msg.actions ?? []).map((a) => a.id));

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
                                          <p className="text-sm font-medium text-[var(--text-primary)]">
                                            {item.title}
                                          </p>
                                          <p className="text-xs text-[var(--text-muted)]">
                                            {item.rationale}
                                          </p>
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
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>

                              {/* Ações de confirmação */}
                              {msg.actionState === 'pending' && (
                                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => dismissActions(msg.id)}
                                  >
                                    Descartar
                                  </Button>
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    disabled={selectedSet.size === 0}
                                    onClick={() => confirmAndApplyActions(msg)}
                                    icon={<Check className="h-3.5 w-3.5" />}
                                  >
                                    Confirmar e salvar ({selectedSet.size})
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
        <div className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-3 sm:px-6 lg:px-8">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="mx-auto max-w-3xl space-y-2"
          >
            {/* Aviso discreto (microfone não suportado / erro de imagem) */}
            {composerNotice && (
              <div
                role="status"
                className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200 animate-fade-in"
              >
                <span>{composerNotice}</span>
                <button
                  type="button"
                  onClick={() => setComposerNotice(null)}
                  aria-label="Fechar aviso"
                  className="shrink-0 rounded p-0.5 hover:bg-amber-500/15"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Indicador visual enquanto grava voz */}
            {isListening && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 animate-fade-in"
              >
                <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" aria-hidden="true" />
                <span>Ouvindo… fale agora e toque novamente para parar.</span>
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
                accept="image/jpeg,image/png,image/webp,image/*"
                onChange={(e) => void handleImageFileChange(e)}
                className="hidden"
              />

              {/* Botão de imagem / câmera */}
              <button
                type="button"
                disabled={isSending || isPreparingImage}
                onClick={() => fileInputRef.current?.click()}
                aria-label="Anexar foto de compra ou comprovante"
                title="Enviar foto de compra ou comprovante"
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] disabled:opacity-45"
              >
                {isPreparingImage ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <ImagePlus className="h-4.5 w-4.5" aria-hidden="true" />
                )}
              </button>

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
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage(input);
                  }
                }}
                placeholder="Pergunte ou registre algo..."
                className="scrollbar-none max-h-32 min-h-[40px] flex-1 resize-none border-0 bg-transparent px-1.5 py-2 text-sm text-[var(--text-primary)] outline-none ring-0 placeholder:text-[var(--text-muted)] focus:border-0 focus:outline-none focus:ring-0 focus-visible:outline-none"
              />

              {/* Botão de microfone (Web Speech API) */}
              <button
                type="button"
                disabled={isSending}
                onClick={toggleVoiceInput}
                aria-label={isListening ? 'Parar gravação de voz' : 'Falar por microfone'}
                title={isListening ? 'Parar gravação' : 'Ditar por microfone'}
                className={cn(
                  'flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl transition-colors disabled:opacity-45',
                  isListening
                    ? 'bg-rose-500/15 text-rose-600 animate-pulse dark:text-rose-400'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]',
                )}
              >
                {isListening ? (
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
              Enter envia · Shift+Enter quebra linha · Envie fotos de comprovantes ou fale pelo microfone.
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
