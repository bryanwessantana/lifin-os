import { createLocalId } from './ids';

export interface ChatFolder {
  id: string;
  name: string;
  createdAt: string;
}

export interface OrganizableConversation {
  id: string;
  title: string;
  updatedAt: string;
  pinned?: boolean;
  folderId?: string | null;
}

export function sanitizeFolderName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, 40);
}

export function createChatFolder(
  rawName: string,
  existing: readonly ChatFolder[],
  nowIso: string = new Date().toISOString(),
): ChatFolder | null {
  const cleaned = sanitizeFolderName(rawName);
  if (!cleaned) return null;
  const duplicate = existing.find((f) => f.name.toLowerCase() === cleaned.toLowerCase());
  if (duplicate) return duplicate;
  return {
    id: createLocalId('fld'),
    name: cleaned,
    createdAt: nowIso,
  };
}

export function organizeConversations<T extends OrganizableConversation>(
  conversations: readonly T[],
  folders: readonly ChatFolder[],
): {
  pinned: T[];
  byFolder: Record<string, T[]>;
  recent: T[];
} {
  const validFolderIds = new Set(folders.map((f) => f.id));
  const sorted = [...conversations].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );

  const pinned: T[] = [];
  const byFolder: Record<string, T[]> = {};
  for (const folder of folders) {
    byFolder[folder.id] = [];
  }
  const recent: T[] = [];

  for (const conv of sorted) {
    const validFolderId =
      conv.folderId && validFolderIds.has(conv.folderId) ? conv.folderId : null;

    if (conv.pinned) {
      pinned.push(conv);
    }

    if (validFolderId) {
      byFolder[validFolderId].push(conv);
    } else if (!conv.pinned) {
      recent.push(conv);
    }
  }

  return { pinned, byFolder, recent };
}

export function buildContextualQuickReplies(
  replyText: string,
  isEn: boolean,
): Array<{ label: string; prompt: string }> {
  const lower = replyText.toLowerCase();

  if (/(gast|despes|fatura|cart[aã]o|d[ií]vid|or[çc]ament|sobra|expense|bill|debt|budget)/.test(lower)) {
    return isEn
      ? [
          {
            label: 'Where to cut costs',
            prompt: 'Analyze my expenses and predict what I can cut to save more.',
          },
          {
            label: 'Plan next month',
            prompt: 'Plan next month for me based on my fixed bills and goals.',
          },
          {
            label: 'Forecast bills & debts',
            prompt: 'Project my credit card bills and potential debts over the next months.',
          },
        ]
      : [
          {
            label: 'Onde cortar gastos',
            prompt: 'Analise meus gastos deste mês e preveja o que pode ser cortado para sobrar mais.',
          },
          {
            label: 'Planejar próximo mês',
            prompt: 'Planejar próximo mês para mim com base nos meus fixos e metas.',
          },
          {
            label: 'Prever dívidas / faturas',
            prompt: 'Projete minhas faturas, contas pendentes e possíveis dívidas nos próximos meses.',
          },
        ];
  }

  if (/(meta|reserv|aporte|invest|goal|saving)/.test(lower)) {
    return isEn
      ? [
          {
            label: 'Plan next month',
            prompt: 'Plan next month for me based on my fixed bills and goals.',
          },
          {
            label: 'Where to cut costs',
            prompt: 'Analyze my expenses and predict what I can cut to fund my goals faster.',
          },
          {
            label: 'Monthly summary',
            prompt: 'Give me an executive financial summary for this month.',
          },
        ]
      : [
          {
            label: 'Planejar próximo mês',
            prompt: 'Planejar próximo mês para mim com base nos meus fixos e metas.',
          },
          {
            label: 'Onde cortar gastos',
            prompt: 'Analise meus gastos e preveja o que posso cortar para acelerar minhas metas.',
          },
          {
            label: 'Resumo do mês',
            prompt: 'Faça um resumo financeiro executivo deste mês com sobra e pendências.',
          },
        ];
  }

  if (/(rotina|h[aá]bit|taref|treino|estud|semana|routine|habit|task)/.test(lower)) {
    return isEn
      ? [
          {
            label: 'Close my day',
            prompt: 'Help me close my day: what is left in habits, tasks, and bills today?',
          },
          {
            label: 'New task',
            prompt: 'Add a priority task to my current week.',
          },
          {
            label: 'Monthly summary',
            prompt: 'Give me an executive financial summary for this month.',
          },
        ]
      : [
          {
            label: 'Fechar meu dia',
            prompt: 'Me ajude a fechar meu dia: o que falta nos hábitos, tarefas e contas de hoje?',
          },
          {
            label: 'Nova tarefa',
            prompt: 'Quero adicionar uma tarefa prioritária na minha semana atual.',
          },
          {
            label: 'Resumo do mês',
            prompt: 'Faça um resumo financeiro executivo deste mês com sobra e pendências.',
          },
        ];
  }

  return isEn
    ? [
        {
          label: 'Plan next month',
          prompt: 'Plan next month for me based on my fixed bills and goals.',
        },
        {
          label: 'Where to cut costs',
          prompt: 'Analyze my expenses and predict what I can cut to save more.',
        },
        {
          label: 'Forecast bills & debts',
          prompt: 'Project my credit card bills and potential debts over the next months.',
        },
      ]
    : [
        {
          label: 'Planejar próximo mês',
          prompt: 'Planejar próximo mês para mim com base nos meus fixos e metas.',
        },
        {
          label: 'Onde cortar gastos',
          prompt: 'Analise meus gastos deste mês e preveja o que pode ser cortado para sobrar mais.',
        },
        {
          label: 'Prever dívidas / faturas',
          prompt: 'Projete minhas faturas, contas pendentes e possíveis dívidas nos próximos meses.',
        },
      ];
}
