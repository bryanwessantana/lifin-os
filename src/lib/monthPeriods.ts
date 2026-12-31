import { getActiveForecast, type ForecastFlag } from './forecast';
import { getMonthShortName, shiftMonthKey } from './months';
import type { FinanceYearData, MonthKey, MonthString, TransactionStatus } from '../types/finance';

/** Intervalo de meses, com início e fim inclusos. */
export interface MonthPeriod {
  start: MonthKey;
  end: MonthKey;
}

const MONTH_NAMES: Record<string, number> = {
  janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6,
  julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12,
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
  july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
  jan: 1, fev: 2, feb: 2, mar: 3, abr: 4, apr: 4, mai: 5, jun: 6,
  jul: 7, ago: 8, aug: 8, set: 9, sep: 9, out: 10, oct: 10, nov: 11, dez: 12, dec: 12,
};
const NAME = `(${Object.keys(MONTH_NAMES).sort((a, b) => b.length - a.length).join('|')})\\b\\.?`;
// Ano com dois dígitos só depois de barra, para não confundir com valores ("jan a abr 50 reais")
const YEAR = '(?:\\s*/\\s*(20\\d{2}|\\d{2})(?!\\d)|,?\\s+(?:de\\s+|of\\s+)?(20[2-9]\\d)(?!\\d))?';
const SEPARATOR = '\\s*(?:-|–|—|\\ba\\b|\\bate\\b|\\bto\\b|\\bthrough\\b|\\buntil\\b)\\s*';

const NAMED_RANGE = new RegExp(`\\b${NAME}${YEAR}${SEPARATOR}${NAME}${YEAR}`, 'g');
const BETWEEN_RANGE = new RegExp(
  `\\b(?:entre|between)\\s+${NAME}${YEAR}\\s+(?:e|and)\\s+${NAME}${YEAR}`,
  'g',
);
const NUMERIC_RANGE = new RegExp(
  `(?<![\\d/])(0?[1-9]|1[0-2])/(20\\d{2})${SEPARATOR}(0?[1-9]|1[0-2])/(20\\d{2})(?![\\d/])`,
  'g',
);
const SINGLE_MONTH = new RegExp(
  `(?<!\\d[ºo]?\\s*(?:de\\s+)?)\\b${NAME}(?:\\s*/\\s*(20\\d{2})|\\s+(?:de\\s+)?(20[2-9]\\d))(?!\\d)`,
  'g',
);
const PAST_RE = /\b(gastei|paguei|recebi|gastamos|foi|foram|entrou|spent|paid|received)\b/;

/** Minúsculas sem acento, preservando o comprimento para recortar o texto original. */
export function foldText(text: string): string {
  return [...text.normalize('NFC')]
    .map((ch) => {
      const base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      return base.length === ch.length ? base : ch;
    })
    .join('');
}

const toKey = (year: number, month: number) =>
  `${year}-${String(month).padStart(2, '0')}` as MonthKey;

const toYear = (raw: string | undefined) =>
  raw ? Number(raw.length === 2 ? `20${raw}` : raw) : undefined;

function resolvePeriod(
  startMonth: number,
  startYear: number | undefined,
  endMonth: number,
  endYear: number | undefined,
  todayIso: string,
  isPast: boolean,
): MonthPeriod {
  const wraps = startMonth > endMonth ? 1 : 0;
  if (startYear === undefined && endYear === undefined) {
    const current = todayIso.slice(0, 7);
    const year = Number(todayIso.slice(0, 4));
    if (isPast) {
      startYear = toKey(year, startMonth) <= current ? year : year - 1;
    } else {
      startYear = toKey(year + wraps, endMonth) >= current ? year : year + 1;
    }
  }
  const start = startYear ?? endYear! - wraps;
  return { start: toKey(start, startMonth), end: toKey(endYear ?? start + wraps, endMonth) };
}

/**
 * Período de meses citado no texto ("Jan–Abr/2027", "de janeiro a abril", "01/2027 a 04/2027").
 * Um mês isolado só conta com ano ("agosto de 2027"). Retorna `null` se não houver período
 * ou se houver mais de um, porque não dá para saber qual vale.
 */
export function extractMonthPeriod(
  text: string,
  todayIso: string,
): (MonthPeriod & { rest: string }) | null {
  const source = text.normalize('NFC');
  const folded = foldText(source);
  const isPast = PAST_RE.test(folded);
  const collect = (re: RegExp, toPeriod: (m: RegExpMatchArray) => MonthPeriod) =>
    [...folded.matchAll(re)].map((m) => ({ period: toPeriod(m), index: m.index, length: m[0].length }));

  const fromNames = (m: RegExpMatchArray) =>
    resolvePeriod(
      MONTH_NAMES[m[1]], toYear(m[2] ?? m[3]), MONTH_NAMES[m[4]], toYear(m[5] ?? m[6]),
      todayIso, isPast,
    );
  let found = [
    ...collect(NAMED_RANGE, fromNames),
    ...collect(BETWEEN_RANGE, fromNames),
    ...collect(NUMERIC_RANGE, (m) => ({ start: toKey(+m[2], +m[1]), end: toKey(+m[4], +m[3]) })),
  ];
  if (found.length === 0) {
    found = collect(SINGLE_MONTH, (m) => {
      const key = toKey(Number(m[2] ?? m[3]), MONTH_NAMES[m[1]]);
      return { start: key, end: key };
    });
  }
  found = found.filter(({ period }) => period.end >= period.start);
  if (new Set(found.map(({ period }) => `${period.start}:${period.end}`)).size !== 1) return null;

  let rest = source;
  for (const { index, length } of [...found].sort((a, b) => b.index - a.index)) {
    rest = `${rest.slice(0, index)} ${rest.slice(index + length)}`;
  }
  return { ...found[0].period, rest: rest.replace(/\s+/g, ' ').trim() };
}

export function isInPeriod(date: string, period: MonthPeriod): boolean {
  const key = date.slice(0, 7);
  return key >= period.start && key <= period.end;
}

export function listMonths({ start, end }: MonthPeriod, max = 120): MonthKey[] {
  const months: MonthKey[] = [];
  for (let key = start; key <= end && months.length < max; key = shiftMonthKey(key, 1)) {
    months.push(key);
  }
  return months;
}

/** "Jan–Abr/2027", "Nov/2026–Fev/2027" ou "Mar/2027". */
export function formatMonthPeriod({ start, end }: MonthPeriod, lang?: 'pt-BR' | 'en'): string {
  const name = (key: MonthKey) => getMonthShortName(key.slice(5) as MonthString, lang);
  const [startYear, endYear] = [start.slice(0, 4), end.slice(0, 4)];
  if (start === end) return `${name(start)}/${startYear}`;
  return startYear === endYear
    ? `${name(start)}–${name(end)}/${endYear}`
    : `${name(start)}/${startYear}–${name(end)}/${endYear}`;
}

export interface PeriodSummary extends MonthPeriod {
  totalIncomes: number;
  totalExpenses: number;
  balance: number;
  /** Parcelas de `totalExpenses` ainda não confirmadas. */
  estimatedExpenses: number;
  standbyExpenses: number;
  byMonth: Array<{ monthKey: MonthKey; incomes: number; expenses: number }>;
  /** Maiores lançamentos do período (lista limitada). */
  topTransactions: Array<{
    kind: 'INCOME' | 'EXPENSE';
    description: string;
    amount: number;
    date: string;
    status: TransactionStatus;
    forecast?: ForecastFlag;
  }>;
}

export const roundMoney = (value: number) => Math.round(value * 100) / 100;

/** Totais já salvos, calculados somente com os meses do período. */
export function buildPeriodSummary(
  finance: FinanceYearData,
  { start, end }: MonthPeriod,
): PeriodSummary {
  const items: PeriodSummary['topTransactions'] = [];
  const sum = (kind: 'INCOME' | 'EXPENSE', filter: (i: (typeof items)[number]) => boolean) =>
    roundMoney(
      items.filter((i) => i.kind === kind && filter(i)).reduce((acc, i) => acc + i.amount, 0),
    );

  const months = listMonths({ start, end });
  const byMonth = months.map((monthKey) => {
    const record = finance.months[monthKey];
    const toItem = (kind: 'INCOME' | 'EXPENSE', date: string, tx: {
      description: string; amount: number; status: TransactionStatus; notes?: string;
    }) => {
      const forecast = getActiveForecast(tx);
      items.push({
        kind,
        description: tx.description,
        amount: tx.amount,
        date,
        status: tx.status,
        ...(forecast ? { forecast } : {}),
      });
      return tx.amount;
    };
    const incomes = (record?.incomes ?? []).reduce((a, i) => a + toItem('INCOME', i.date, i), 0);
    const expenses = (record?.expenses ?? []).reduce(
      (a, e) => a + toItem('EXPENSE', e.dueDate, e),
      0,
    );
    return { monthKey, incomes: roundMoney(incomes), expenses: roundMoney(expenses) };
  });

  const totalIncomes = sum('INCOME', () => true);
  const totalExpenses = sum('EXPENSE', () => true);
  return {
    start,
    end,
    totalIncomes,
    totalExpenses,
    balance: roundMoney(totalIncomes - totalExpenses),
    estimatedExpenses: sum('EXPENSE', (i) => i.forecast === 'ESTIMATIVA'),
    standbyExpenses: sum('EXPENSE', (i) => i.forecast === 'STANDBY'),
    byMonth,
    topTransactions: [...items].sort((a, b) => b.amount - a.amount).slice(0, 20),
  };
}
