/**
 * Camada tipada de ações propostas pela IA.
 *
 * Fluxo: o motor (local ou remoto) propõe `ProposedAction[]` → a UI mostra a
 * prévia (`previewAction`) → o usuário aplica uma ou várias → o contexto chama
 * `applyAssistantActions` (puro) dentro de UMA entrada da pilha de Undo.
 *
 * Tudo que vem de um provedor de IA passa por `parseAssistantActions`
 * (whitelist de tipos/enums/limites) e por `validateAction` (referências
 * existentes) antes de chegar à prévia — nada é aplicado sem confirmação.
 */
import { calculateGoalProgress } from './calculations';
import { formatBRL, formatDateBR } from './format';
import { createLocalId } from './ids';
import {
  buildPlannedMonthEntries,
  getMonthLabel,
  getMonthRecord,
  planMonth,
  type PlanMonthMode,
  type PlanMonthTemplateInput,
} from './months';
import type { FeatureId } from './plans';
import { getDailyCategories } from './routineCategories';
import type {
  ExpenseCategory,
  ExpenseItem,
  FinanceYearData,
  IncomeCategory,
  IncomeItem,
  MonthKey,
  PaymentMethod,
  TransactionStatus,
} from '../types/finance';
import {
  DAY_LABELS,
  DAYS_OF_WEEK,
  type DayOfWeek,
  type GoalStatus,
  type RoutineCategoryId,
  type RoutineWeekData,
  type TaskPriority,
} from '../types/routine';

/* --------------------------------- Enums --------------------------------- */

export const PAYMENT_METHODS: readonly PaymentMethod[] = ['Pix', 'Boleto', 'Débito', 'Crédito', 'VR', 'VT', 'Cofrinho'];
export const INCOME_CATEGORIES: readonly IncomeCategory[] = ['Salário', 'Benefício', '13º Salário', 'Freelance', 'Reembolso', 'Rendimentos', 'Outros'];
export const EXPENSE_CATEGORIES: readonly ExpenseCategory[] = [
  'Dízimo e Ofertas', 'Educação', 'Assinaturas', 'Saúde e Academia', 'Alimentação', 'Suplementos',
  'Transporte', 'Moradia', 'Cartão de Crédito', 'Lazer', 'Reserva / Metas', 'Imprevistos', 'Outros',
];
export const ROUTINE_CATEGORIES: readonly RoutineCategoryId[] = [
  'SONO_DESCANSO', 'ESPIRITUAL', 'TRABALHO', 'ESTUDOS', 'TREINO_SAUDE', 'ROTINA_CASA', 'LAZER_SOCIAL', 'PLANEJAMENTO',
];
const PRIORITIES: readonly TaskPriority[] = ['ALTA', 'MEDIA', 'BAIXA'];
const GOAL_STATUSES: readonly GoalStatus[] = ['EM_ANDAMENTO', 'CONCLUIDA', 'ATRASADA', 'PLANEJADA'];
const PLAN_MODES: readonly PlanMonthMode[] = ['blank', 'copy-recurring', 'template'];
const STATUSES: readonly TransactionStatus[] = ['PAGO', 'PENDENTE'];

const PRIORITY_LABELS: Record<TaskPriority, string> = { ALTA: 'Alta', MEDIA: 'Média', BAIXA: 'Baixa' };
const GOAL_STATUS_LABELS: Record<GoalStatus, string> = {
  EM_ANDAMENTO: 'Em andamento',
  CONCLUIDA: 'Concluída',
  ATRASADA: 'Atrasada',
  PLANEJADA: 'Planejada',
};
const PLAN_MODE_LABELS: Record<PlanMonthMode, string> = {
  blank: 'do zero',
  'copy-recurring': 'copiando recorrências e contas fixas',
  template: 'a partir de template',
};

const MAX_AMOUNT = 10_000_000;
const MAX_TEXT = 120;

/* --------------------------------- Tipos --------------------------------- */

export type AssistantAction =
  | {
      type: 'transaction.add';
      kind: 'INCOME' | 'EXPENSE';
      monthKey: MonthKey;
      description: string;
      category: IncomeCategory | ExpenseCategory;
      amount: number;
      date: string;
      paymentMethod: PaymentMethod;
      status: TransactionStatus;
      isPlanned: boolean;
      isFixed?: boolean;
      fixedBillId?: string;
    }
  | {
      type: 'goal.contribute';
      goalId: string;
      monthKey: MonthKey;
      movementType: 'APORTE' | 'RESGATE';
      amount: number;
      description: string;
      paymentMethod: PaymentMethod;
    }
  | { type: 'goal.adjust'; goalId: string; targetAmount?: number; deadlineMonth?: MonthKey }
  | { type: 'month.plan'; target: MonthKey; mode: PlanMonthMode; templateId?: string }
  | {
      type: 'task.add';
      title: string;
      category: RoutineCategoryId;
      day?: DayOfWeek;
      targetCount: number;
      priority: TaskPriority;
    }
  | { type: 'task.complete'; taskId: string }
  | { type: 'habit.add'; title: string; category: RoutineCategoryId; targetDaysPerWeek: number }
  | { type: 'habit.check'; habitId: string; day: DayOfWeek }
  | { type: 'performanceGoal.update'; goalId: string; currentValue?: number; status?: GoalStatus };

export type AssistantActionType = AssistantAction['type'];

export type ProposalSource = 'insight' | 'prompt' | 'remote';

export interface ProposedAction {
  id: string;
  action: AssistantAction;
  /** Frase curta do que será feito. */
  title: string;
  /** Por que a IA está sugerindo. */
  rationale: string;
  source: ProposalSource;
  impact?: 'alto' | 'medio' | 'baixo';
}

export interface AssistantState {
  finance: FinanceYearData;
  routine: RoutineWeekData;
}

export interface NamedMonthTemplate extends PlanMonthTemplateInput {
  id: string;
  name: string;
}

export interface ActionContext {
  monthTemplates?: NamedMonthTemplate[];
  /** Gera IDs das entidades criadas (injetável para testes determinísticos). */
  makeId?: (prefix: string) => string;
}

export const ACTION_FEATURES: Record<AssistantActionType, FeatureId> = {
  'transaction.add': 'finance',
  'goal.contribute': 'goals',
  'goal.adjust': 'goals',
  'month.plan': 'monthPlanning',
  'task.add': 'routine',
  'task.complete': 'routine',
  'habit.add': 'routine',
  'habit.check': 'routine',
  'performanceGoal.update': 'performance',
};

export const ACTION_TYPE_LABELS: Record<AssistantActionType, string> = {
  'transaction.add': 'Lançamento',
  'goal.contribute': 'Meta financeira',
  'goal.adjust': 'Ajuste de meta',
  'month.plan': 'Planejamento',
  'task.add': 'Tarefa',
  'task.complete': 'Tarefa',
  'habit.add': 'Hábito',
  'habit.check': 'Hábito',
  'performanceGoal.update': 'Performance',
};

export function getActionFeature(action: AssistantAction): FeatureId {
  return ACTION_FEATURES[action.type];
}

/* --------------------------- Sanitização (IA) ---------------------------- */

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === 'string' && (list as readonly string[]).includes(v);
const isMonthKey = (v: unknown): v is MonthKey => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const isIsoDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const isAmount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= MAX_AMOUNT;
const cleanText = (v: unknown): string | null => {
  if (typeof v !== 'string') return null;
  // Remove caracteres de controle e espaços extras; limita o tamanho.
  const t = v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return t ? t.slice(0, MAX_TEXT) : null;
};
const cleanId = (v: unknown): string | null =>
  typeof v === 'string' && /^[\w.:-]{1,120}$/.test(v) ? v : null;
const roundMoney = (n: number) => Math.round(n * 100) / 100;

/** Valida a forma de UMA ação vinda de fora (ex.: resposta de um LLM). */
export function sanitizeAction(raw: unknown): AssistantAction | null {
  if (!isObj(raw)) return null;
  switch (raw.type) {
    case 'transaction.add': {
      const kind = raw.kind === 'INCOME' || raw.kind === 'EXPENSE' ? raw.kind : null;
      const description = cleanText(raw.description);
      if (!kind || !description || !isMonthKey(raw.monthKey) || !isAmount(raw.amount)) return null;
      const categories: readonly string[] = kind === 'INCOME' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
      const category = categories.includes(raw.category as string) ? (raw.category as IncomeCategory | ExpenseCategory) : 'Outros';
      const date = isIsoDate(raw.date) && raw.date.startsWith(raw.monthKey) ? raw.date : `${raw.monthKey}-05`;
      return {
        type: 'transaction.add',
        kind,
        monthKey: raw.monthKey,
        description,
        category,
        amount: roundMoney(raw.amount),
        date,
        paymentMethod: oneOf(PAYMENT_METHODS, raw.paymentMethod) ? raw.paymentMethod : 'Pix',
        status: oneOf(STATUSES, raw.status) ? raw.status : 'PENDENTE',
        isPlanned: raw.isPlanned !== false,
        isFixed: kind === 'EXPENSE' ? raw.isFixed === true : undefined,
        fixedBillId: cleanId(raw.fixedBillId) ?? undefined,
      };
    }
    case 'goal.contribute': {
      const goalId = cleanId(raw.goalId);
      if (!goalId || !isMonthKey(raw.monthKey) || !isAmount(raw.amount)) return null;
      const movementType = raw.movementType === 'RESGATE' ? 'RESGATE' : 'APORTE';
      return {
        type: 'goal.contribute',
        goalId,
        monthKey: raw.monthKey,
        movementType,
        amount: roundMoney(raw.amount),
        description: cleanText(raw.description) ?? (movementType === 'APORTE' ? 'Aporte sugerido' : 'Resgate sugerido'),
        paymentMethod: oneOf(PAYMENT_METHODS, raw.paymentMethod) ? raw.paymentMethod : 'Cofrinho',
      };
    }
    case 'goal.adjust': {
      const goalId = cleanId(raw.goalId);
      const targetAmount = isAmount(raw.targetAmount) ? roundMoney(raw.targetAmount) : undefined;
      const deadlineMonth = isMonthKey(raw.deadlineMonth) ? raw.deadlineMonth : undefined;
      if (!goalId || (targetAmount === undefined && deadlineMonth === undefined)) return null;
      return { type: 'goal.adjust', goalId, targetAmount, deadlineMonth };
    }
    case 'month.plan': {
      if (!isMonthKey(raw.target) || !oneOf(PLAN_MODES, raw.mode)) return null;
      const templateId = cleanId(raw.templateId) ?? undefined;
      if (raw.mode === 'template' && !templateId) return null;
      return { type: 'month.plan', target: raw.target, mode: raw.mode, templateId };
    }
    case 'task.add': {
      const title = cleanText(raw.title);
      if (!title) return null;
      const target = typeof raw.targetCount === 'number' && Number.isInteger(raw.targetCount) ? raw.targetCount : 1;
      return {
        type: 'task.add',
        title,
        category: oneOf(ROUTINE_CATEGORIES, raw.category) ? raw.category : 'PLANEJAMENTO',
        day: oneOf(DAYS_OF_WEEK, raw.day) ? raw.day : undefined,
        targetCount: Math.min(50, Math.max(1, target)),
        priority: oneOf(PRIORITIES, raw.priority) ? raw.priority : 'MEDIA',
      };
    }
    case 'task.complete': {
      const taskId = cleanId(raw.taskId);
      return taskId ? { type: 'task.complete', taskId } : null;
    }
    case 'habit.add': {
      const title = cleanText(raw.title);
      if (!title) return null;
      const days = typeof raw.targetDaysPerWeek === 'number' && Number.isInteger(raw.targetDaysPerWeek) ? raw.targetDaysPerWeek : 3;
      return {
        type: 'habit.add',
        title,
        category: oneOf(ROUTINE_CATEGORIES, raw.category) ? raw.category : 'TREINO_SAUDE',
        targetDaysPerWeek: Math.min(7, Math.max(1, days)),
      };
    }
    case 'habit.check': {
      const habitId = cleanId(raw.habitId);
      return habitId && oneOf(DAYS_OF_WEEK, raw.day) ? { type: 'habit.check', habitId, day: raw.day } : null;
    }
    case 'performanceGoal.update': {
      const goalId = cleanId(raw.goalId);
      const currentValue =
        typeof raw.currentValue === 'number' && Number.isFinite(raw.currentValue) && raw.currentValue >= 0 && raw.currentValue <= MAX_AMOUNT
          ? raw.currentValue
          : undefined;
      const status = oneOf(GOAL_STATUSES, raw.status) ? raw.status : undefined;
      if (!goalId || (currentValue === undefined && status === undefined)) return null;
      return { type: 'performanceGoal.update', goalId, currentValue, status };
    }
    default:
      return null;
  }
}

/**
 * Converte a resposta bruta de um provedor de IA em propostas tipadas.
 * Itens malformados ou com tipos desconhecidos são descartados (contados em `rejected`).
 */
export function parseAssistantActions(
  raw: unknown,
  makeId: (prefix: string) => string = createLocalId,
): { proposals: ProposedAction[]; rejected: number } {
  const list = Array.isArray(raw) ? raw : isObj(raw) && Array.isArray(raw.proposals) ? raw.proposals : [];
  const proposals: ProposedAction[] = [];
  let rejected = 0;
  for (const item of list.slice(0, 25)) {
    const action = isObj(item) ? sanitizeAction(item.action ?? item) : null;
    if (!action) {
      rejected += 1;
      continue;
    }
    const obj = item as Record<string, unknown>;
    proposals.push({
      id: makeId('ai'),
      action,
      title: cleanText(obj.title) ?? ACTION_TYPE_LABELS[action.type],
      rationale: cleanText(obj.rationale) ?? 'Sugerido pelo provedor de IA.',
      source: 'remote',
      impact: obj.impact === 'alto' || obj.impact === 'medio' || obj.impact === 'baixo' ? obj.impact : undefined,
    });
  }
  return { proposals, rejected: rejected + Math.max(0, list.length - 25) };
}

/* ------------------------- Validação de referências ----------------------- */

/** Erro legível se a ação não puder ser aplicada ao estado atual. */
export function validateAction(action: AssistantAction, state: AssistantState, ctx: ActionContext = {}): string | null {
  const { finance, routine } = state;
  switch (action.type) {
    case 'transaction.add':
      return action.date.startsWith(action.monthKey) ? null : 'A data não pertence ao mês do lançamento.';
    case 'goal.contribute': {
      const goal = finance.goals.find((g) => g.id === action.goalId);
      if (!goal) return 'Meta financeira não encontrada.';
      if (action.movementType === 'RESGATE' && calculateGoalProgress(goal).accumulated < action.amount) {
        return 'Saldo da meta insuficiente para o resgate.';
      }
      return null;
    }
    case 'goal.adjust':
      return finance.goals.some((g) => g.id === action.goalId) ? null : 'Meta financeira não encontrada.';
    case 'month.plan':
      if (action.mode === 'template' && !ctx.monthTemplates?.some((t) => t.id === action.templateId)) {
        return 'Template de mês não encontrado.';
      }
      return null;
    case 'task.add':
    case 'habit.add':
      return null;
    case 'task.complete': {
      const task = routine.weeklyTasks.find((t) => t.id === action.taskId);
      if (!task) return 'Tarefa não encontrada.';
      return task.isCompleted ? 'A tarefa já está concluída.' : null;
    }
    case 'habit.check': {
      const habit = routine.dailyTasks.find((h) => h.id === action.habitId);
      if (!habit) return 'Hábito não encontrado.';
      return habit.days[action.day] ? 'O hábito já está marcado nesse dia.' : null;
    }
    case 'performanceGoal.update':
      return routine.performanceGoals.some((g) => g.id === action.goalId) ? null : 'Meta de performance não encontrada.';
  }
}

/* -------------------------------- Prévia --------------------------------- */

export interface PreviewChange {
  label: string;
  before?: string;
  after: string;
}

export interface ActionPreview {
  verb: string;
  summary: string;
  changes: PreviewChange[];
  error: string | null;
}

export function previewAction(action: AssistantAction, state: AssistantState, ctx: ActionContext = {}): ActionPreview {
  const error = validateAction(action, state, ctx);
  const { finance, routine } = state;

  switch (action.type) {
    case 'transaction.add': {
      const isIncome = action.kind === 'INCOME';
      return {
        verb: isIncome ? 'Adicionar entrada' : 'Adicionar saída',
        summary: `${action.description} · ${formatBRL(action.amount)}`,
        changes: [
          { label: 'Mês', after: getMonthLabel(action.monthKey) },
          { label: 'Categoria', after: action.category },
          { label: isIncome ? 'Data' : 'Vencimento', after: formatDateBR(action.date) },
          { label: 'Pagamento', after: `${action.paymentMethod} · ${action.status === 'PAGO' ? 'Pago' : 'Pendente'}` },
          ...(action.isFixed ? [{ label: 'Tipo', after: 'Conta fixa' }] : []),
        ],
        error,
      };
    }
    case 'goal.contribute': {
      const goal = finance.goals.find((g) => g.id === action.goalId);
      const progress = goal ? calculateGoalProgress(goal) : null;
      const delta = action.movementType === 'APORTE' ? action.amount : -action.amount;
      return {
        verb: action.movementType === 'APORTE' ? 'Aportar na meta' : 'Resgatar da meta',
        summary: `${goal?.name ?? 'Meta'} · ${formatBRL(action.amount)}`,
        changes: progress
          ? [
              { label: 'Saldo', before: formatBRL(progress.accumulated), after: formatBRL(Math.max(0, progress.accumulated + delta)) },
              ...(action.movementType === 'APORTE'
                ? [{ label: 'Saída vinculada', after: `Reserva / Metas em ${getMonthLabel(action.monthKey)}` }]
                : []),
            ]
          : [],
        error,
      };
    }
    case 'goal.adjust': {
      const goal = finance.goals.find((g) => g.id === action.goalId);
      const changes: PreviewChange[] = [];
      if (action.targetAmount !== undefined) {
        changes.push({ label: 'Alvo', before: goal ? formatBRL(goal.targetAmount) : undefined, after: formatBRL(action.targetAmount) });
      }
      if (action.deadlineMonth) {
        changes.push({
          label: 'Prazo',
          before: goal?.deadlineMonth ? getMonthLabel(goal.deadlineMonth) : 'Sem prazo',
          after: getMonthLabel(action.deadlineMonth),
        });
      }
      return { verb: 'Ajustar meta', summary: goal?.name ?? 'Meta', changes, error };
    }
    case 'month.plan': {
      const template = ctx.monthTemplates?.find((t) => t.id === action.templateId);
      const plan = buildPlannedMonthEntries(finance, action.target, {
        mode: action.mode,
        template,
        idSeed: 'preview',
      });
      const existing = finance.months[action.target];
      const existingCount = existing ? existing.incomes.length + existing.expenses.length : 0;
      return {
        verb: 'Planejar mês',
        summary: `${getMonthLabel(action.target)} ${PLAN_MODE_LABELS[action.mode]}${template ? ` (${template.name})` : ''}`,
        changes: [
          { label: 'Entradas previstas', after: `${plan.incomes.length} · ${formatBRL(plan.totalIncomes)}` },
          { label: 'Saídas previstas', after: `${plan.expenses.length} · ${formatBRL(plan.totalExpenses)}` },
          ...(existingCount > 0 ? [{ label: 'Lançamentos atuais', after: `${existingCount} mantidos` }] : []),
        ],
        error,
      };
    }
    case 'task.add':
      return {
        verb: 'Criar tarefa',
        summary: action.title,
        changes: [
          { label: 'Categoria', after: routine.categories[action.category]?.label ?? action.category },
          { label: 'Meta', after: `${action.targetCount}x na semana` },
          { label: 'Prioridade', after: PRIORITY_LABELS[action.priority] },
          ...(action.day ? [{ label: 'Dia', after: DAY_LABELS[action.day] }] : []),
        ],
        error,
      };
    case 'task.complete': {
      const task = routine.weeklyTasks.find((t) => t.id === action.taskId);
      return {
        verb: 'Concluir tarefa',
        summary: task?.title ?? 'Tarefa',
        changes: task
          ? [{ label: 'Progresso', before: `${task.completedCount}/${task.targetCount}`, after: `${task.targetCount}/${task.targetCount} · concluída` }]
          : [],
        error,
      };
    }
    case 'habit.add':
      return {
        verb: 'Criar hábito',
        summary: action.title,
        changes: [
          { label: 'Categoria', after: getDailyCategories(routine)[action.category]?.label ?? action.category },
          { label: 'Meta', after: `${action.targetDaysPerWeek}x por semana` },
        ],
        error,
      };
    case 'habit.check': {
      const habit = routine.dailyTasks.find((h) => h.id === action.habitId);
      return {
        verb: 'Marcar hábito',
        summary: habit?.title ?? 'Hábito',
        changes: [{ label: DAY_LABELS[action.day], before: 'Não feito', after: 'Feito' }],
        error,
      };
    }
    case 'performanceGoal.update': {
      const goal = routine.performanceGoals.find((g) => g.id === action.goalId);
      const changes: PreviewChange[] = [];
      if (action.currentValue !== undefined) {
        changes.push({
          label: goal?.metricLabel ?? 'Valor',
          before: goal ? `${goal.currentValue} ${goal.unit}` : undefined,
          after: `${action.currentValue} ${goal?.unit ?? ''}`.trim(),
        });
      }
      if (action.status) {
        changes.push({ label: 'Status', before: goal ? GOAL_STATUS_LABELS[goal.status] : undefined, after: GOAL_STATUS_LABELS[action.status] });
      }
      return { verb: 'Atualizar meta de performance', summary: goal?.title ?? 'Meta', changes, error };
    }
  }
}

/* -------------------------------- Aplicar -------------------------------- */

function applyOne(state: AssistantState, action: AssistantAction, ctx: Required<Pick<ActionContext, 'makeId'>> & ActionContext): AssistantState {
  const { finance, routine } = state;
  const makeId = ctx.makeId;

  switch (action.type) {
    case 'transaction.add': {
      const rec = getMonthRecord(finance, action.monthKey);
      let next = rec;
      if (action.kind === 'INCOME') {
        const item: IncomeItem = {
          id: makeId('inc'),
          monthKey: action.monthKey,
          description: action.description,
          category: action.category as IncomeCategory,
          amount: action.amount,
          date: action.date,
          paymentMethod: action.paymentMethod,
          status: action.status,
          isPlanned: action.isPlanned,
        };
        next = { ...rec, incomes: [...rec.incomes, item] };
      } else {
        const item: ExpenseItem = {
          id: makeId('exp'),
          monthKey: action.monthKey,
          description: action.description,
          category: action.category as ExpenseCategory,
          amount: action.amount,
          dueDate: action.date,
          paidDate: action.status === 'PAGO' ? action.date : undefined,
          paymentMethod: action.paymentMethod,
          status: action.status,
          isPlanned: action.isPlanned,
          isFixed: action.isFixed ?? false,
          fixedBillId: action.fixedBillId,
        };
        next = { ...rec, expenses: [...rec.expenses, item] };
      }
      return { ...state, finance: { ...finance, months: { ...finance.months, [action.monthKey]: next } } };
    }

    case 'goal.contribute': {
      const goal = finance.goals.find((g) => g.id === action.goalId)!;
      const movId = makeId('mov');
      const date = `${action.monthKey}-05`;
      let months = finance.months;
      if (action.movementType === 'APORTE') {
        const rec = getMonthRecord(finance, action.monthKey);
        const expense: ExpenseItem = {
          id: makeId('exp-mov'),
          monthKey: action.monthKey,
          description: action.description,
          category: 'Reserva / Metas',
          amount: action.amount,
          dueDate: date,
          paidDate: date,
          paymentMethod: action.paymentMethod,
          status: 'PAGO',
          isPlanned: true,
          isFixed: false,
          goalId: goal.id,
          goalMovementId: movId,
        };
        months = { ...months, [action.monthKey]: { ...rec, expenses: [...rec.expenses, expense] } };
      }
      return {
        ...state,
        finance: {
          ...finance,
          months,
          goals: finance.goals.map((g) =>
            g.id !== goal.id
              ? g
              : {
                  ...g,
                  movements: [
                    ...g.movements,
                    {
                      id: movId,
                      goalId: g.id,
                      monthKey: action.monthKey,
                      date,
                      type: action.movementType,
                      amount: action.amount,
                      description: action.description,
                      paymentMethod: action.paymentMethod,
                    },
                  ],
                },
          ),
        },
      };
    }

    case 'goal.adjust':
      return {
        ...state,
        finance: {
          ...finance,
          goals: finance.goals.map((g) =>
            g.id !== action.goalId
              ? g
              : {
                  ...g,
                  targetAmount: action.targetAmount ?? g.targetAmount,
                  deadlineMonth: action.deadlineMonth ?? g.deadlineMonth,
                },
          ),
        },
      };

    case 'month.plan': {
      const template = ctx.monthTemplates?.find((t) => t.id === action.templateId);
      return {
        ...state,
        finance: planMonth(finance, action.target, { mode: action.mode, template, idSeed: makeId('plan') }),
      };
    }

    case 'task.add':
      return {
        ...state,
        routine: {
          ...routine,
          weeklyTasks: [
            ...routine.weeklyTasks,
            {
              id: makeId('wt'),
              title: action.title,
              category: action.category,
              day: action.day,
              targetCount: action.targetCount,
              completedCount: 0,
              progressPercent: 0,
              isCompleted: false,
              priority: action.priority,
            },
          ],
        },
      };

    case 'task.complete':
      return {
        ...state,
        routine: {
          ...routine,
          weeklyTasks: routine.weeklyTasks.map((t) =>
            t.id === action.taskId
              ? { ...t, isCompleted: true, completedCount: t.targetCount, progressPercent: 100 }
              : t,
          ),
        },
      };

    case 'habit.add':
      return {
        ...state,
        routine: {
          ...routine,
          dailyTasks: [
            ...routine.dailyTasks,
            {
              id: makeId('dh'),
              order: routine.dailyTasks.length + 1,
              title: action.title,
              category: action.category,
              targetDaysPerWeek: action.targetDaysPerWeek,
              days: { SEG: false, TER: false, QUA: false, QUI: false, SEX: false, SAB: false, DOM: false },
            },
          ],
        },
      };

    case 'habit.check':
      return {
        ...state,
        routine: {
          ...routine,
          dailyTasks: routine.dailyTasks.map((h) =>
            h.id === action.habitId ? { ...h, days: { ...h.days, [action.day]: true } } : h,
          ),
        },
      };

    case 'performanceGoal.update':
      return {
        ...state,
        routine: {
          ...routine,
          performanceGoals: routine.performanceGoals.map((g) =>
            g.id === action.goalId
              ? { ...g, currentValue: action.currentValue ?? g.currentValue, status: action.status ?? g.status }
              : g,
          ),
        },
      };
  }
}

export interface ApplyResult {
  state: AssistantState;
  results: Array<{ id: string; ok: boolean; error?: string }>;
  appliedCount: number;
}

/**
 * Aplica as propostas em ordem, de forma pura. Cada uma é revalidada contra o
 * estado já atualizado pelas anteriores; as inválidas são puladas com o motivo.
 */
export function applyAssistantActions(
  state: AssistantState,
  proposals: ProposedAction[],
  ctx: ActionContext = {},
): ApplyResult {
  const fullCtx = { ...ctx, makeId: ctx.makeId ?? createLocalId };
  let current = state;
  const results: ApplyResult['results'] = [];
  for (const proposal of proposals) {
    const error = validateAction(proposal.action, current, ctx);
    if (error) {
      results.push({ id: proposal.id, ok: false, error });
      continue;
    }
    current = applyOne(current, proposal.action, fullCtx);
    results.push({ id: proposal.id, ok: true });
  }
  return { state: current, results, appliedCount: results.filter((r) => r.ok).length };
}

/** Rótulo da entrada de Undo para uma aplicação da IA. */
export function describeApplication(proposals: ProposedAction[]): string {
  if (proposals.length === 1) return `IA: ${proposals[0].title}`;
  return `IA: ${proposals.length} sugestões aplicadas`;
}
