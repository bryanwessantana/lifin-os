import type {
  FinanceYearData,
  MonthKey,
  MonthlyFinanceRecord,
  MonthNumber,
  MonthString,
} from '../types/finance';

export const DEFAULT_TIMEZONE = 'America/Sao_Paulo';

export const MONTH_NAMES_PT: Record<MonthString, string> = {
  '01': 'Janeiro',
  '02': 'Fevereiro',
  '03': 'Março',
  '04': 'Abril',
  '05': 'Maio',
  '06': 'Junho',
  '07': 'Julho',
  '08': 'Agosto',
  '09': 'Setembro',
  '10': 'Outubro',
  '11': 'Novembro',
  '12': 'Dezembro',
};

/**
 * Valida se uma string YYYY-MM-DD representa uma data real de calendário
 * (ex: rejeita 2026-02-31 ou 2026-04-31).
 */
export function isValidIsoDate(isoDate: string): boolean {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;

  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

/**
 * Retorna a data de hoje (YYYY-MM-DD) no fuso horário informado,
 * com fallback seguro para America/Sao_Paulo caso o fuso seja inválido.
 */
export function getTodayInTimezone(
  timezone: string = DEFAULT_TIMEZONE,
  now: Date = new Date(),
): string {
  const formatWithTz = (tz: string) =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);

  try {
    return formatWithTz(timezone || DEFAULT_TIMEZONE);
  } catch {
    try {
      return formatWithTz(DEFAULT_TIMEZONE);
    } catch {
      return now.toISOString().slice(0, 10);
    }
  }
}

/**
 * Retorna a chave do mês atual (YYYY-MM) no fuso horário informado.
 */
export function getCurrentMonthKey(
  timezone: string = DEFAULT_TIMEZONE,
  now: Date = new Date(),
): MonthKey {
  const today = getTodayInTimezone(timezone, now);
  return today.slice(0, 7) as MonthKey;
}

/**
 * Retorna a segunda-feira (YYYY-MM-DD) da semana de uma data ISO qualquer.
 */
export function snapToWeekMonday(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  const dayOfWeek = utc.getUTCDay(); // 0=Dom, 1=Seg, ..., 6=Sab
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  utc.setUTCDate(utc.getUTCDate() + diffToMonday);
  return utc.toISOString().slice(0, 10);
}

/**
 * Formata o intervalo da semana (segunda a domingo) a partir de uma data ISO.
 * Ex.: "2026-12-28" -> "Seg 28 até Dom 3" (pt-BR) ou "Mon 28 to Sun 3" (en).
 */
export function formatWeekRangeLabel(
  isoDate: string,
  language: 'pt-BR' | 'en' = 'pt-BR',
): string {
  const mondayIso = snapToWeekMonday(isoDate);
  if (!isValidIsoDate(mondayIso)) return isoDate;
  const [y, m, d] = mondayIso.split('-').map(Number);
  const monday = new Date(Date.UTC(y, m - 1, d));
  const sunday = new Date(Date.UTC(y, m - 1, d + 6));
  const monDay = monday.getUTCDate();
  const sunDay = sunday.getUTCDate();
  if (language === 'en') {
    return `Mon ${monDay} to Sun ${sunDay}`;
  }
  return `Seg ${monDay} até Dom ${sunDay}`;
}

/**
 * Retorna a segunda-feira (YYYY-MM-DD) da semana corrente no fuso informado.
 */
export function getCurrentWeekStartDate(
  timezone: string = DEFAULT_TIMEZONE,
  now: Date = new Date(),
): string {
  const today = getTodayInTimezone(timezone, now);
  return snapToWeekMonday(today);
}

/**
 * Retorna o rótulo amigável de um MonthKey (ex: "2027-01" -> "Janeiro 2027").
 */
export function formatMonthKeyLabel(monthKey: MonthKey): string {
  const [yearStr, mStr] = monthKey.split('-') as [string, MonthString];
  const name = MONTH_NAMES_PT[mStr] ?? mStr;
  return `${name} ${yearStr}`;
}

/**
 * Garante que exista um MonthlyFinanceRecord para o monthKey informado
 * (ex: ao navegar ou lançar em 2027-01+), criando-o sob demanda sem mutar o original.
 */
export function ensureMonthRecord(
  financeData: FinanceYearData,
  monthKey: MonthKey,
): { data: FinanceYearData; record: MonthlyFinanceRecord } {
  const existing = financeData.months[monthKey];
  if (existing) {
    return { data: financeData, record: existing };
  }

  const [yearStr, mStr] = monthKey.split('-') as [string, MonthString];
  const yearNum = Number(yearStr) || financeData.year;
  const monthNum = (Number(mStr) || 1) as MonthNumber;

  const created: MonthlyFinanceRecord = {
    monthKey,
    year: yearNum,
    month: monthNum,
    label: formatMonthKeyLabel(monthKey),
    incomes: [],
    expenses: [],
  };

  return {
    data: {
      ...financeData,
      months: {
        ...financeData.months,
        [monthKey]: created,
      },
    },
    record: created,
  };
}

/**
 * Lista os anos disponíveis ordenados (inclui anos presentes nos dados, ano atual e próximo ano).
 */
export function getAvailableYears(
  financeData: FinanceYearData,
  timezone: string = DEFAULT_TIMEZONE,
): number[] {
  const currentYear = Number(getTodayInTimezone(timezone).slice(0, 4));
  const years = new Set<number>([
    financeData.year,
    currentYear,
    currentYear + 1,
  ]);

  for (const key of Object.keys(financeData.months)) {
    const y = Number(key.split('-')[0]);
    if (Number.isFinite(y) && y > 1990) {
      years.add(y);
    }
  }

  return Array.from(years).sort((a, b) => a - b);
}
