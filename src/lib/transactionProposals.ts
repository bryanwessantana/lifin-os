import { formatBRL, formatDateBR } from './format';
import {
  foldText,
  formatMonthPeriod,
  isInPeriod,
  listMonths,
  roundMoney,
  type MonthPeriod,
} from './monthPeriods';
import { moveDateToMonth, shiftMonthKey } from './months';
import { RECURRENCE_HORIZON_MONTHS } from './recurrence';
import type { AssistantChatAction } from './assistantChat';
import type { MonthKey, TransactionStatus } from '../types/finance';

export type CreateTransactionAction = Extract<AssistantChatAction, { type: 'create_transaction' }>;

/** Limite de lançamentos mensais gerados por uma única proposta. */
export const MAX_REPEAT_MONTHS = 24;

export interface UnconvertedItem {
  item: string;
  reason: string;
}

const monthOf = (iso: string) => iso.slice(0, 7) as MonthKey;

/** Último mês da repetição, ou `undefined` quando o lançamento é único. */
export function normalizeRepeatUntil(date: string, repeatUntil?: string): MonthKey | undefined {
  const start = monthOf(date);
  if (!repeatUntil || repeatUntil <= start) return undefined;
  const limit = shiftMonthKey(start, MAX_REPEAT_MONTHS - 1);
  return repeatUntil > limit ? limit : (repeatUntil as MonthKey);
}

/** Um item por mês, no mesmo dia (ajustado em meses curtos). Datas futuras ficam pendentes. */
export function expandOccurrences(
  action: CreateTransactionAction,
  todayIso: string,
): Array<{ date: string; status: TransactionStatus }> {
  const until = normalizeRepeatUntil(action.date, action.repeatUntil);
  if (!until) return [{ date: action.date, status: action.status }];
  return listMonths({ start: monthOf(action.date), end: until }).map((key) => {
    const date = moveDateToMonth(action.date, key);
    return { date, status: date > todayIso ? 'PENDENTE' : action.status };
  });
}

/** Datas consideradas nos totais; dentro de um período, Conta Fixa conta também as projeções. */
function countedDates(
  action: CreateTransactionAction,
  period: MonthPeriod | null,
  todayIso: string,
): string[] {
  if (!period || !action.isFixed || action.kind !== 'EXPENSE' || action.repeatUntil) {
    return expandOccurrences(action, todayIso).map((o) => o.date);
  }
  const base = monthOf(action.date);
  const current = monthOf(todayIso);
  const horizon = shiftMonthKey(base > current ? base : current, RECURRENCE_HORIZON_MONTHS);
  const projected = listMonths({ start: base, end: horizon })
    .filter((key) => key === base || key >= current)
    .map((key) => moveDateToMonth(action.date, key));
  // As projeções fora do período são consequência da Conta Fixa, não itens "de fora"
  const inside = projected.filter((date) => isInPeriod(date, period));
  return inside.length > 0 ? inside : [action.date];
}

export interface ProposalSummary {
  period: MonthPeriod | null;
  count: number;
  incomes: number;
  expenses: number;
  estimated: number;
  standby: number;
  /** Lançamentos propostos que não entram na soma por estarem fora do período. */
  outside: Array<{ description: string; amount: number; date: string }>;
}

/** Soma os lançamentos propostos, limitada ao período citado quando houver um. */
export function summarizeProposals(
  actions: readonly AssistantChatAction[],
  period: MonthPeriod | null,
  todayIso: string,
): ProposalSummary {
  const summary: ProposalSummary = {
    period, count: 0, incomes: 0, expenses: 0, estimated: 0, standby: 0, outside: [],
  };
  for (const action of actions) {
    if (action.type !== 'create_transaction') continue;
    for (const date of countedDates(action, period, todayIso)) {
      if (period && !isInPeriod(date, period)) {
        summary.outside.push({ description: action.description, amount: action.amount, date });
        continue;
      }
      summary.count += 1;
      summary[action.kind === 'INCOME' ? 'incomes' : 'expenses'] += action.amount;
      if (action.forecast === 'ESTIMATIVA') summary.estimated += action.amount;
      if (action.forecast === 'STANDBY') summary.standby += action.amount;
    }
  }
  for (const key of ['incomes', 'expenses', 'estimated', 'standby'] as const) {
    summary[key] = roundMoney(summary[key]);
  }
  return summary;
}

/** O total só ajuda quando há período citado ou mais de um lançamento. */
export function shouldShowSummary(summary: ProposalSummary): boolean {
  const total = summary.count + summary.outside.length;
  return total > 1 || (summary.period !== null && total > 0);
}

/** Linhas de texto do resumo, usadas na resposta e na prévia. */
export function describeProposalSummary(summary: ProposalSummary, isEn = false): string[] {
  const { period, count, incomes, expenses, estimated, standby, outside } = summary;
  const lines: string[] = [];
  const parts = [
    ...(expenses > 0 || incomes === 0
      ? [`${isEn ? 'expenses' : 'saídas'} ${formatBRL(expenses)}`]
      : []),
    ...(incomes > 0 ? [`${isEn ? 'income' : 'entradas'} ${formatBRL(incomes)}`] : []),
  ];
  const where = period
    ? `${isEn ? 'Total for' : 'Total em'} ${formatMonthPeriod(period, isEn ? 'en' : 'pt-BR')}`
    : isEn
      ? 'Proposed total'
      : 'Total proposto';
  const noun = isEn
    ? count === 1 ? 'entry' : 'entries'
    : count === 1 ? 'lançamento' : 'lançamentos';
  lines.push(`${where}: ${parts.join(' · ')} (${count} ${noun})`);

  const pending = [
    ...(estimated > 0 ? [`${formatBRL(estimated)} ${isEn ? 'estimated' : 'em estimativa'}`] : []),
    ...(standby > 0 ? [`${formatBRL(standby)} ${isEn ? 'on standby' : 'em standby'}`] : []),
  ];
  if (pending.length > 0) {
    lines.push(`${isEn ? 'Includes' : 'Inclui'} ${pending.join(isEn ? ' and ' : ' e ')}`);
  }
  if (outside.length > 0) {
    const listed = outside
      .slice(0, 5)
      .map((o) => `${o.description} (${formatDateBR(o.date)}, ${formatBRL(o.amount)})`);
    if (outside.length > 5) listed.push(isEn ? `${outside.length - 5} more` : `mais ${outside.length - 5}`);
    lines.push(
      `${isEn ? 'Outside the period, not included' : 'Fora do período, não somado'}: ${listed.join('; ')}`,
    );
  }
  return lines;
}

/* ----------------------- Leitura da mensagem do usuário ----------------------- */

const NUMBER = '\\d+(?:[.,]\\d+)*';
const MONTHLY_MARK =
  '(?:/\\s*mes\\b|/\\s*month\\b|(?:por|ao|todo|cada|a cada|em cada)\\s+mes\\b|mensa(?:l|is|lmente)\\b|(?:per|a|every|each)\\s+month\\b|monthly\\b)';
const MONTHLY_AMOUNT_RE = new RegExp(`(${NUMBER})\\s*(?:reais\\s*|brl\\s*)?${MONTHLY_MARK}`, 'g');

/** "1.200,50", "1,200.50", "1.200" e "50" viram número. */
export function parseMoney(raw: string): number {
  const decimal = raw.match(/[.,](\d{1,2})$/);
  const integer = (decimal ? raw.slice(0, -decimal[0].length) : raw).replace(/[.,]/g, '');
  return Number(decimal ? `${integer}.${decimal[1]}` : integer);
}

export function mentionsMonthly(message: string): boolean {
  return new RegExp(MONTHLY_MARK).test(foldText(message));
}

/** Remove "por mês", "mensal" etc., para interpretar o restante como um lançamento comum. */
export function stripMonthlyMark(text: string): string {
  const source = text.normalize('NFC');
  const match = foldText(source).match(new RegExp(MONTHLY_MARK));
  if (!match || match.index === undefined) return source;
  return `${source.slice(0, match.index)} ${source.slice(match.index + match[0].length)}`;
}

/**
 * Desfaz a consolidação: se o usuário deu um valor mensal para o período e o modelo propôs
 * um único lançamento (com o valor mensal ou com a soma dos meses), repete mês a mês.
 */
export function splitConsolidated(
  action: CreateTransactionAction,
  message: string,
  period: MonthPeriod | null,
): CreateTransactionAction {
  if (!period || period.start === period.end || action.repeatUntil) return action;
  if (!isInPeriod(action.date, period)) return action;
  const months = listMonths(period).length;
  const monthly = [...foldText(message).matchAll(MONTHLY_AMOUNT_RE)].map((m) => parseMoney(m[1]));
  const amount = monthly.find(
    (value) => value === action.amount || roundMoney(value * months) === action.amount,
  );
  if (!amount) return action;
  return {
    ...action,
    amount,
    date: moveDateToMonth(action.date, period.start),
    repeatUntil: normalizeRepeatUntil(`${period.start}-01`, period.end),
    isFixed: false,
  };
}

const CURRENCIES: Array<{ code: string; before: string; after: string }> = [
  { code: 'USD', before: 'us\\$|u\\$|usd', after: 'usd|dolar(?:es)?|dollars?' },
  { code: 'EUR', before: '€|eur', after: '€|eur|euros?' },
  { code: 'GBP', before: '£|gbp', after: 'gbp|libras?' },
];

/** Valores em moeda estrangeira sem conversão para BRL informada na mensagem. */
export function findForeignAmounts(message: string): Array<{ code: string; amount: number }> {
  const text = foldText(message);
  if (/\b(cambio|cotacao|exchange rate)\b/.test(text)) return [];
  const found: Array<{ code: string; amount: number }> = [];
  for (const { code, before, after } of CURRENCIES) {
    const re = new RegExp(
      `(?<![a-z])(?:${before})\\s*(${NUMBER})|(?<![\\d.,])(${NUMBER})\\s*(?:${after})(?![a-z])`,
      'g',
    );
    for (const m of text.matchAll(re)) {
      // "USD 50 (R$ 280)": o próprio usuário já converteu
      const tail = text.slice(m.index + m[0].length, m.index + m[0].length + 20);
      if (/^\s*(?:\(|=|~|≈|,|ou|or|cerca de)*\s*r\$/.test(tail)) continue;
      const amount = parseMoney(m[1] ?? m[2]);
      if (!found.some((f) => f.code === code && f.amount === amount)) found.push({ code, amount });
    }
  }
  return found;
}

/** Valores que o usuário informou explicitamente em reais ("R$ 50", "50 reais"). */
export function mentionsBrlAmount(message: string, amount: number): boolean {
  const re = new RegExp(`(?<!u|us)r\\$\\s*(${NUMBER})|(${NUMBER})\\s*(?:reais|brl)\\b`, 'g');
  return [...foldText(message).matchAll(re)].some((m) => parseMoney(m[1] ?? m[2]) === amount);
}

const SENTENCE_RE = /[^\n.!?]*(?:[.!?](?=\S)[^\n.!?]*)*[.!?]?[ \t]*\n*/g;
const TOTAL_RE = /\b(total|totais|totaliza\w*|soma|somam|somando|somados)\b/;

/**
 * Remove da resposta frases com um total que não confere com os valores conhecidos. O total
 * correto é calculado pelo app e acrescentado depois.
 */
export function dropWrongTotals(reply: string, knownAmounts: ReadonlySet<number>): string {
  return (reply.match(SENTENCE_RE) ?? [])
    .filter((sentence) => {
      const text = foldText(sentence);
      if (!TOTAL_RE.test(text)) return true;
      const values = [...text.matchAll(new RegExp(`r\\$\\s*(${NUMBER})`, 'g'))];
      return values.every((m) => knownAmounts.has(parseMoney(m[1])));
    })
    .join('')
    .trim();
}

/** Todos os números de um objeto (ex.: contexto financeiro enviado ao modelo). */
export function collectAmounts(value: unknown, into: Set<number> = new Set()): Set<number> {
  if (typeof value === 'number') into.add(roundMoney(value));
  else if (value && typeof value === 'object') {
    for (const child of Object.values(value)) collectAmounts(child, into);
  }
  return into;
}

/** Valores que a resposta pode citar como total sem contradizer a prévia. */
export function knownProposalAmounts(
  actions: readonly AssistantChatAction[],
  summary: ProposalSummary,
  todayIso: string,
): Set<number> {
  const known = new Set([
    summary.incomes,
    summary.expenses,
    summary.estimated,
    summary.standby,
    roundMoney(summary.incomes - summary.expenses),
  ]);
  const byMonth = new Map<string, number>();
  for (const action of actions) {
    if (action.type !== 'create_transaction') continue;
    const dates = countedDates(action, summary.period, todayIso);
    known.add(action.amount);
    known.add(roundMoney(action.amount * dates.length));
    for (const date of dates) {
      const key = `${action.kind}:${date.slice(0, 7)}`;
      byMonth.set(key, (byMonth.get(key) ?? 0) + action.amount);
    }
  }
  for (const value of byMonth.values()) known.add(roundMoney(value));
  return known;
}

export function describeUnconverted(items: readonly UnconvertedItem[]): string {
  return items.length === 0
    ? ''
    : `Não virou lançamento financeiro:\n${items.map((u) => `• ${u.item}: ${u.reason}`).join('\n')}`;
}
