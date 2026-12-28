/**
 * Motores de sugestão do Assistente / Planejador IA.
 *
 * - `localAssistantEngine`: heurísticas determinísticas sobre os dados locais
 *   + interpretação de pedidos em linguagem natural (pt-BR). Roda 100% no navegador.
 * - `createRemoteAssistantEngine`: adaptador para um provedor de IA no backend
 *   (ex.: POST /api/assistant/suggest). A resposta passa pela mesma sanitização
 *   (`parseAssistantActions`) e nunca é aplicada sem prévia + confirmação.
 */
import {
  ACTION_FEATURES,
  parseAssistantActions,
  validateAction,
  type ActionContext,
  type AssistantAction,
  type AssistantState,
  type ProposedAction,
  type ProposalSource,
} from './assistantActions';
import { calculateGoalProgress, calculateMonthlySummary } from './calculations';
import { formatBRL } from './format';
import {
  buildMonthKey,
  buildPlannedMonthEntries,
  compareMonthKeys,
  getMonthLabel,
  getMonthRecord,
  monthHasEntries,
  parseMonthKey,
  shiftMonthKey,
} from './months';
import type { FeatureId } from './plans';
import { parseQuickAddInput } from './quickAddParser';
import { normalizeSearchText } from './search';
import type { MonthKey } from '../types/finance';
import { DAYS_OF_WEEK, type DayOfWeek } from '../types/routine';

export interface AssistantInput extends AssistantState, ActionContext {
  selectedMonthKey: MonthKey;
  monthlySavingsTarget: number;
  /** Data de hoje (YYYY-MM-DD) para pedidos como "fiz treino hoje". */
  today: string;
  can: (feature: FeatureId) => boolean;
}

export interface SuggestionResult {
  proposals: ProposedAction[];
  /** Sugestões úteis que exigem uma feature fora do plano atual. */
  locked: Array<{ feature: FeatureId; proposal: ProposedAction }>;
  notes: string[];
  engineId: string;
}

export interface AssistantEngine {
  id: string;
  label: string;
  kind: 'local' | 'remote';
  suggest: (input: AssistantInput, prompt?: string) => Promise<SuggestionResult>;
}

/* -------------------------------- Helpers -------------------------------- */

type Draft = Omit<ProposedAction, 'id' | 'source'>;

function finalize(
  drafts: Draft[],
  source: ProposalSource,
  input: AssistantInput,
  makeId: (prefix: string) => string,
  engineId: string,
  notes: string[] = [],
): SuggestionResult {
  const proposals: ProposedAction[] = [];
  const locked: SuggestionResult['locked'] = [];
  for (const draft of drafts) {
    const proposal: ProposedAction = { ...draft, id: makeId('sug'), source };
    // Referências inválidas (ex.: meta apagada) nunca chegam à UI
    if (validateAction(draft.action, input, input)) continue;
    const feature = ACTION_FEATURES[draft.action.type];
    if (input.can(feature)) proposals.push(proposal);
    else locked.push({ feature, proposal });
  }
  return { proposals, locked, notes, engineId };
}

function counterIds(prefix = 'x') {
  let n = 0;
  return (p: string) => `${p}-${prefix}-${(n += 1)}`;
}

const roundDownTo = (value: number, step: number) => Math.floor(value / step) * step;

export function dayOfWeekFromIso(isoDate: string): DayOfWeek {
  const [y, m, d] = isoDate.split('-').map(Number);
  const js = new Date(Date.UTC(y, (m || 1) - 1, d || 1)).getUTCDay(); // 0 = domingo
  return DAYS_OF_WEEK[(js + 6) % 7];
}

/* ----------------------------- Insights locais ---------------------------- */

/** Sugestões proativas a partir dos dados (sem pedido do usuário). */
export function generateInsightDrafts(input: AssistantInput): Draft[] {
  const { finance, routine, selectedMonthKey } = input;
  const drafts: Draft[] = [];
  const monthLabel = getMonthLabel(selectedMonthKey);
  const record = getMonthRecord(finance, selectedMonthKey);

  // 1. Contas fixas ativas sem lançamento no mês selecionado
  const presentBills = new Set(record.expenses.map((e) => e.fixedBillId).filter(Boolean));
  const presentNames = new Set(record.expenses.map((e) => normalizeSearchText(e.description)));
  const { year, month } = parseMonthKey(selectedMonthKey);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  finance.fixedBills
    .filter((b) => b.isActive && !presentBills.has(b.id) && !presentNames.has(normalizeSearchText(b.name)))
    .slice(0, 4)
    .forEach((bill) => {
      const day = String(Math.min(Math.max(1, bill.dueDay), lastDay)).padStart(2, '0');
      drafts.push({
        title: `Lançar conta fixa "${bill.name}" em ${monthLabel}`,
        rationale: `Conta fixa ativa sem lançamento neste mês (vence dia ${day}).`,
        impact: 'alto',
        action: {
          type: 'transaction.add',
          kind: 'EXPENSE',
          monthKey: selectedMonthKey,
          description: bill.name,
          category: bill.category,
          amount: bill.defaultAmount,
          date: `${selectedMonthKey}-${day}`,
          paymentMethod: bill.paymentMethod,
          status: 'PENDENTE',
          isPlanned: true,
          isFixed: true,
          fixedBillId: bill.id,
        },
      });
    });

  // 2. Próximo mês ainda não planejado
  const nextKey = shiftMonthKey(selectedMonthKey, 1);
  const nextRecord = finance.months[nextKey];
  if (!monthHasEntries(nextRecord) && !nextRecord?.planned) {
    const preview = buildPlannedMonthEntries(finance, nextKey, { mode: 'copy-recurring', idSeed: 'insight' });
    if (preview.incomes.length + preview.expenses.length > 0) {
      drafts.push({
        title: `Planejar ${getMonthLabel(nextKey)} com as recorrências`,
        rationale: `Copia ${preview.incomes.length} entradas e ${preview.expenses.length} saídas fixas (saldo previsto ${formatBRL(preview.totalIncomes - preview.totalExpenses)}).`,
        impact: 'medio',
        action: { type: 'month.plan', target: nextKey, mode: 'copy-recurring' },
      });
    }
  }

  // 3. Sobra do mês abaixo da meta de aportes → sugere aporte na meta prioritária
  const summary = calculateMonthlySummary(record);
  const contributed = finance.goals
    .flatMap((g) => g.movements)
    .filter((m) => m.monthKey === selectedMonthKey && m.type === 'APORTE')
    .reduce((s, m) => s + m.amount, 0);
  const missing = input.monthlySavingsTarget - contributed;
  const priorityRank = { ALTA: 0, MEDIA: 1, BAIXA: 2 } as const;
  const openGoals = finance.goals
    .filter((g) => !calculateGoalProgress(g).isGoalMet)
    .sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority]);
  const amount = roundDownTo(Math.min(summary.surplus, missing), 10);
  if (openGoals.length > 0 && amount >= 50) {
    const goal = openGoals[0];
    drafts.push({
      title: `Aportar ${formatBRL(amount)} em "${goal.name}"`,
      rationale: `Sobra de ${formatBRL(summary.surplus)} em ${monthLabel} e ${formatBRL(contributed)} aportados de ${formatBRL(input.monthlySavingsTarget)} da meta mensal.`,
      impact: 'alto',
      action: {
        type: 'goal.contribute',
        goalId: goal.id,
        monthKey: selectedMonthKey,
        movementType: 'APORTE',
        amount,
        description: `Aporte sugerido: ${goal.name}`,
        paymentMethod: 'Cofrinho',
      },
    });
  }

  // 4. Meta com prazo inviável pelo ritmo de aportes → sugere novo prazo
  const capacity = Math.max(0, input.monthlySavingsTarget);
  for (const goal of finance.goals) {
    if (!goal.deadlineMonth || capacity <= 0) continue;
    const progress = calculateGoalProgress(goal);
    if (progress.isGoalMet) continue;
    const monthsLeft = compareMonthKeys(goal.deadlineMonth, selectedMonthKey) + 1;
    const needed = monthsLeft > 0 ? progress.remaining / monthsLeft : Infinity;
    if (needed <= capacity * 1.05) continue;
    const newDeadline = shiftMonthKey(selectedMonthKey, Math.ceil(progress.remaining / capacity) - 1);
    if (compareMonthKeys(newDeadline, goal.deadlineMonth) <= 0) continue;
    drafts.push({
      title: `Estender prazo de "${goal.name}" para ${getMonthLabel(newDeadline)}`,
      rationale:
        monthsLeft > 0
          ? `Faltam ${formatBRL(progress.remaining)}: exigiria ${formatBRL(needed)}/mês, acima da meta de aportes (${formatBRL(capacity)}/mês).`
          : `O prazo já passou e ainda faltam ${formatBRL(progress.remaining)}.`,
      impact: 'medio',
      action: { type: 'goal.adjust', goalId: goal.id, deadlineMonth: newDeadline },
    });
    if (drafts.filter((d) => d.action.type === 'goal.adjust').length >= 2) break;
  }

  // 5. Tarefas com contagem completa mas não marcadas como concluídas
  for (const task of routine.weeklyTasks) {
    if (!task.isCompleted && task.completedCount >= task.targetCount && task.targetCount > 0) {
      drafts.push({
        title: `Marcar "${task.title}" como concluída`,
        rationale: `Progresso já está em ${task.completedCount}/${task.targetCount}.`,
        impact: 'baixo',
        action: { type: 'task.complete', taskId: task.id },
      });
    }
  }

  // 6. Metas de performance: atingidas sem status / atrasadas sem plano
  for (const goal of routine.performanceGoals) {
    if (goal.status !== 'CONCLUIDA' && goal.targetValue > 0 && goal.currentValue >= goal.targetValue) {
      drafts.push({
        title: `Concluir meta "${goal.title}"`,
        rationale: `Valor atual (${goal.currentValue} ${goal.unit}) já atingiu o alvo.`,
        impact: 'baixo',
        action: { type: 'performanceGoal.update', goalId: goal.id, status: 'CONCLUIDA' },
      });
    }
  }
  routine.performanceGoals
    .filter((g) => g.status === 'ATRASADA')
    .slice(0, 2)
    .forEach((goal) => {
      const title = `Plano de recuperação: ${goal.title}`;
      if (routine.weeklyTasks.some((t) => t.title === title)) return;
      drafts.push({
        title: `Criar tarefa "${title}"`,
        rationale: `Meta atrasada (${goal.currentValue}/${goal.targetValue} ${goal.unit}). Um bloco semanal ajuda a retomar.`,
        impact: 'medio',
        action: { type: 'task.add', title, category: 'PLANEJAMENTO', targetCount: 1, priority: 'ALTA' },
      });
    });

  // 7. Rotina sem hábito de saúde / sem revisão financeira semanal
  if (!routine.dailyTasks.some((h) => h.category === 'TREINO_SAUDE')) {
    drafts.push({
      title: 'Criar hábito "Movimento 30 min"',
      rationale: 'Nenhum hábito de treino/saúde na rotina. Começar com 3x por semana é sustentável.',
      impact: 'medio',
      action: { type: 'habit.add', title: 'Movimento 30 min', category: 'TREINO_SAUDE', targetDaysPerWeek: 3 },
    });
  }
  const reviewTitle = 'Revisão financeira semanal';
  if (
    input.can('finance') &&
    !routine.weeklyTasks.some((t) => normalizeSearchText(t.title).includes('revisao financeira'))
  ) {
    drafts.push({
      title: `Criar tarefa "${reviewTitle}" no domingo`,
      rationale: 'Conecta Finanças e Rotina: 15 minutos por semana para conferir lançamentos pendentes.',
      impact: 'baixo',
      action: { type: 'task.add', title: reviewTitle, category: 'PLANEJAMENTO', day: 'DOM', targetCount: 1, priority: 'MEDIA' },
    });
  }

  return drafts;
}

/* ------------------------ Pedidos em linguagem natural ------------------------ */

const MONTH_WORDS: Array<[RegExp, number]> = [
  [/\bjan(eiro)?\b/, 1], [/\bfev(ereiro)?\b/, 2], [/\bmar(co)?\b/, 3], [/\babr(il)?\b/, 4],
  [/\bmai(o)?\b/, 5], [/\bjun(ho)?\b/, 6], [/\bjul(ho)?\b/, 7], [/\bago(sto)?\b/, 8],
  [/\bset(embro)?\b/, 9], [/\bout(ubro)?\b/, 10], [/\bnov(embro)?\b/, 11], [/\bdez(embro)?\b/, 12],
];

/** "janeiro", "jan 2027", "proximo mes" → MonthKey (próxima ocorrência a partir do mês selecionado). */
export function resolveMonthMention(text: string, from: MonthKey): MonthKey | null {
  const t = normalizeSearchText(text);
  if (/\b(proximo|prox\.?|que vem)\s*mes\b|\bmes que vem\b/.test(t)) return shiftMonthKey(from, 1);
  const found = MONTH_WORDS.find(([re]) => re.test(t));
  if (!found) return null;
  const yearMatch = t.match(/\b(20\d{2})\b/);
  const fromParts = parseMonthKey(from);
  if (yearMatch) return buildMonthKey(Number(yearMatch[1]), found[1]);
  const sameYear = buildMonthKey(fromParts.year, found[1]);
  return compareMonthKeys(sameYear, from) > 0 ? sameYear : buildMonthKey(fromParts.year + 1, found[1]);
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function findByWords<T>(items: T[], getText: (item: T) => string, query: string): T | undefined {
  const q = normalizeSearchText(query);
  const words = q.split(/\s+/).filter((w) => w.length >= 3);
  let best: { item: T; score: number } | undefined;
  for (const item of items) {
    const text = normalizeSearchText(getText(item));
    const score = text === q ? 100 : words.filter((w) => text.includes(w)).length;
    if (score > 0 && (!best || score > best.score)) best = { item, score };
  }
  return best?.item;
}

function parseAmount(text: string): number | null {
  const m = text.match(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?/i);
  if (!m) return null;
  const value = Number(`${m[1].replace(/\./g, '')}.${m[2] ?? '0'}`);
  return Number.isFinite(value) && value > 0 ? value : null;
}

/** Interpreta UMA frase. Retorna rascunhos (pode ser vazio se não entender). */
export function interpretPromptLine(line: string, input: AssistantInput): Draft[] {
  const raw = line.trim();
  if (!raw) return [];
  const t = normalizeSearchText(raw);
  const { finance, routine, selectedMonthKey } = input;

  // Planejar mês: "planejar janeiro", "planeje o próximo mês do zero", "planejar fev com template X"
  if (/\bplanej(ar|e|a)\b|\borcamento de\b/.test(t)) {
    const target = resolveMonthMention(t, selectedMonthKey) ?? shiftMonthKey(selectedMonthKey, 1);
    const template = /\btemplate\b/.test(t)
      ? findByWords(input.monthTemplates ?? [], (tpl) => tpl.name, t.replace(/.*\btemplate\b/, ''))
        ?? input.monthTemplates?.[0]
      : undefined;
    const mode = template ? 'template' : /\b(zero|vazio|em branco)\b/.test(t) ? 'blank' : 'copy-recurring';
    return [
      {
        title: `Planejar ${getMonthLabel(target)}`,
        rationale: `Pedido: "${raw}".`,
        action: { type: 'month.plan', target, mode, templateId: template?.id },
      },
    ];
  }

  // Ajustar meta financeira: "meta reserva para 20000", "ajustar meta viagem prazo dezembro 2027"
  if (/\b(ajust\w*|mudar|alterar)?\s*meta\b/.test(t) && /\b(para|alvo|prazo)\b/.test(t) && finance.goals.length > 0) {
    const goal = findByWords(finance.goals, (g) => g.name, t.replace(/\b(ajustar|mudar|alterar|meta|para|alvo|prazo)\b/g, ' '));
    if (goal) {
      const amount = /\bprazo\b/.test(t) ? null : parseAmount(t);
      const deadline = /\bprazo\b/.test(t) ? resolveMonthMention(t, selectedMonthKey) : null;
      if (amount || deadline) {
        const action: AssistantAction = { type: 'goal.adjust', goalId: goal.id, targetAmount: amount ?? undefined, deadlineMonth: deadline ?? undefined };
        return [{ title: `Ajustar meta "${goal.name}"`, rationale: `Pedido: "${raw}".`, action }];
      }
    }
  }

  // Hábito: "hábito meditar 5x", "criar hábito ler 10 páginas"
  if (/\bhabito\b/.test(t)) {
    const days = Number(t.match(/\b([1-7])\s*x\b/)?.[1] ?? 3);
    const title = capitalize(raw.replace(/^(criar|novo|adicionar)?\s*h[áa]bito(s)?\s*(de)?\s*/i, '').replace(/\b[1-7]\s*x(\s*(por|na)\s*semana)?\b/i, '').trim());
    if (title) {
      const routineGuess = parseQuickAddInput(title, [], []);
      const category = routineGuess?.kind === 'ROUTINE_TASK' ? routineGuess.category : 'TREINO_SAUDE';
      return [{ title: `Criar hábito "${title}" (${days}x/semana)`, rationale: `Pedido: "${raw}".`, action: { type: 'habit.add', title, category, targetDaysPerWeek: days } }];
    }
  }

  // Marcar hábito / concluir tarefa: "fiz treino hoje", "concluir tarefa estudar"
  if (/\b(fiz|feito|marcar|marque|conclui\w*|terminei)\b/.test(t)) {
    const query = t.replace(/\b(fiz|feito|marcar|marque|concluir|conclui|concluida|terminei|tarefa|habito|hoje|o|a)\b/g, ' ');
    const habit = findByWords(routine.dailyTasks, (h) => h.title, query);
    if (habit && !/\btarefa\b/.test(t)) {
      const day = dayOfWeekFromIso(input.today);
      return [{ title: `Marcar "${habit.title}" como feito hoje`, rationale: `Pedido: "${raw}".`, action: { type: 'habit.check', habitId: habit.id, day } }];
    }
    const task = findByWords(routine.weeklyTasks.filter((x) => !x.isCompleted), (x) => x.title, query);
    if (task) {
      return [{ title: `Concluir "${task.title}"`, rationale: `Pedido: "${raw}".`, action: { type: 'task.complete', taskId: task.id } }];
    }
  }

  // Tarefa explícita: "tarefa estudar inglês 3x alta"
  if (/^(criar |nova |adicionar )?tarefa\b/.test(t)) {
    const title = capitalize(raw.replace(/^(criar |nova |adicionar )?tarefa\s*(de)?\s*/i, '').replace(/\b\d+\s*x\b|\b(alta|m[ée]dia|baixa)\b/gi, '').trim());
    if (title) {
      const guess = parseQuickAddInput(title, [], []);
      const priority = /\balta\b/.test(t) ? 'ALTA' : /\bbaixa\b/.test(t) ? 'BAIXA' : 'MEDIA';
      const count = Number(t.match(/\b(\d+)\s*x\b/)?.[1] ?? 1);
      return [
        {
          title: `Criar tarefa "${title}"`,
          rationale: `Pedido: "${raw}".`,
          action: {
            type: 'task.add',
            title,
            category: guess?.kind === 'ROUTINE_TASK' ? guess.category : 'PLANEJAMENTO',
            targetCount: Math.min(50, Math.max(1, count)),
            priority,
          },
        },
      ];
    }
  }

  // Fallback: mesmo parser da captura rápida (gastos, entradas, aportes, rotina)
  const quick = parseQuickAddInput(raw, finance.goals, routine.dailyTasks);
  if (!quick) return [];
  const date = `${selectedMonthKey}-${String(Math.min(28, Number(input.today.slice(8, 10)) || 15)).padStart(2, '0')}`;
  switch (quick.kind) {
    case 'EXPENSE':
    case 'INCOME':
      return [
        {
          title: `${quick.kind === 'INCOME' ? 'Registrar entrada' : 'Registrar gasto'} "${quick.description}" (${formatBRL(quick.amount)})`,
          rationale: `Pedido: "${raw}" · ${quick.category} · ${quick.paymentMethod}.`,
          action: {
            type: 'transaction.add',
            kind: quick.kind,
            monthKey: selectedMonthKey,
            description: quick.description,
            category: quick.category,
            amount: quick.amount,
            date,
            paymentMethod: quick.paymentMethod,
            status: quick.status,
            isPlanned: quick.isPlanned,
            isFixed: false,
          },
        },
      ];
    case 'GOAL_MOVEMENT':
      return [
        {
          title: `${quick.movementType === 'APORTE' ? 'Aportar' : 'Resgatar'} ${formatBRL(quick.amount)} — ${quick.goalName}`,
          rationale: `Pedido: "${raw}".`,
          action: {
            type: 'goal.contribute',
            goalId: quick.goalId,
            monthKey: selectedMonthKey,
            movementType: quick.movementType === 'RESGATE' ? 'RESGATE' : 'APORTE',
            amount: quick.amount,
            description: quick.description,
            paymentMethod: quick.paymentMethod,
          },
        },
      ];
    case 'ROUTINE_TASK':
      if (quick.matchedHabitId) {
        const habit = routine.dailyTasks.find((h) => h.id === quick.matchedHabitId);
        return [
          {
            title: `Marcar "${habit?.title ?? quick.title}" como feito hoje`,
            rationale: `Pedido: "${raw}" corresponde a um hábito existente.`,
            action: { type: 'habit.check', habitId: quick.matchedHabitId, day: dayOfWeekFromIso(input.today) },
          },
        ];
      }
      // Palavra solta sem verbo/valor é ambígua demais para virar tarefa
      if (raw.split(/\s+/).filter((w) => /\p{L}/u.test(w)).length < 2) return [];
      return [
        {
          title: `Criar tarefa "${quick.title}"`,
          rationale: `Pedido: "${raw}".`,
          action: { type: 'task.add', title: quick.title, category: quick.category, targetCount: 1, priority: 'MEDIA' },
        },
      ];
  }
}

/** Divide o pedido em frases (quebra de linha, ";" ou " e depois "). */
export function splitPrompt(prompt: string): string[] {
  return prompt
    .split(/\n|;|\be depois\b|\btambém\b/i)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 10);
}

/* ------------------------------- Engines -------------------------------- */

export function suggestLocally(
  input: AssistantInput,
  prompt?: string,
  makeId: (prefix: string) => string = counterIds('local'),
): SuggestionResult {
  if (prompt && prompt.trim()) {
    const lines = splitPrompt(prompt);
    const drafts: Draft[] = [];
    const notUnderstood: string[] = [];
    for (const line of lines) {
      const res = interpretPromptLine(line, input);
      if (res.length === 0) notUnderstood.push(line);
      drafts.push(...res);
    }
    const notes = notUnderstood.map((l) => `Não entendi: "${l}". Tente "gastei 40 uber", "planejar janeiro" ou "hábito ler 5x".`);
    return finalize(drafts, 'prompt', input, makeId, 'local', notes);
  }
  const result = finalize(generateInsightDrafts(input), 'insight', input, makeId, 'local');
  if (result.proposals.length === 0 && result.locked.length === 0) {
    result.notes.push('Tudo em dia por aqui: nenhuma sugestão automática no momento.');
  }
  return result;
}

export const localAssistantEngine: AssistantEngine = {
  id: 'local',
  label: 'Motor local (simulado)',
  kind: 'local',
  suggest: async (input, prompt) =>
    suggestLocally(input, prompt, (p) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`),
};

/** Resumo compacto do estado enviado a um provedor remoto (sem histórico completo). */
export function buildAssistantContextSummary(input: AssistantInput) {
  const record = getMonthRecord(input.finance, input.selectedMonthKey);
  const summary = calculateMonthlySummary(record);
  const allow = (f: FeatureId) => input.can(f);
  return {
    selectedMonthKey: input.selectedMonthKey,
    today: input.today,
    allowedActionTypes: Object.entries(ACTION_FEATURES).filter(([, f]) => allow(f)).map(([t]) => t),
    finance: allow('finance')
      ? {
          month: { totalIncomes: summary.totalIncomes, totalExpenses: summary.totalExpenses, surplus: summary.surplus },
          fixedBills: input.finance.fixedBills.filter((b) => b.isActive).map((b) => ({ id: b.id, name: b.name, amount: b.defaultAmount, dueDay: b.dueDay })),
          goals: input.finance.goals.map((g) => {
            const p = calculateGoalProgress(g);
            return { id: g.id, name: g.name, target: g.targetAmount, accumulated: p.accumulated, deadlineMonth: g.deadlineMonth };
          }),
          monthlySavingsTarget: input.monthlySavingsTarget,
        }
      : undefined,
    routine: allow('routine')
      ? {
          tasks: input.routine.weeklyTasks.map((t) => ({ id: t.id, title: t.title, done: t.isCompleted, progress: `${t.completedCount}/${t.targetCount}` })),
          habits: input.routine.dailyTasks.map((h) => ({ id: h.id, title: h.title, targetDaysPerWeek: h.targetDaysPerWeek })),
        }
      : undefined,
    performance: allow('performance')
      ? input.routine.performanceGoals.map((g) => ({ id: g.id, title: g.title, current: g.currentValue, target: g.targetValue, status: g.status }))
      : undefined,
    monthTemplates: (input.monthTemplates ?? []).map((t) => ({ id: t.id, name: t.name })),
  };
}

/**
 * Adaptador para um provedor de IA no backend. O endpoint recebe
 * `{ prompt, context }` e devolve `{ proposals: [{ action, title, rationale }] }`.
 */
export function createRemoteAssistantEngine(
  endpoint: string,
  fetchImpl: typeof fetch = (...args) => fetch(...args),
): AssistantEngine {
  return {
    id: 'remote',
    label: 'Provedor de IA (backend)',
    kind: 'remote',
    suggest: async (input, prompt) => {
      const res = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: prompt ?? null, context: buildAssistantContextSummary(input) }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? `Provedor respondeu ${res.status}`);
      }
      const { proposals, rejected } = parseAssistantActions(await res.json());
      const drafts: Draft[] = proposals.map((p) => ({ title: p.title, rationale: p.rationale, impact: p.impact, action: p.action }));
      const result = finalize(drafts, 'remote', input, counterIds('remote'), 'remote');
      if (rejected > 0) result.notes.push(`${rejected} sugestão(ões) do provedor descartada(s) por formato inválido.`);
      return result;
    },
  };
}
