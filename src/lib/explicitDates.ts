import { isValidIsoDate } from './dateUtils';

const MONTHS: Record<string, number> = {
  janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6,
  julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12,
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
  july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
};
const MONTH_RE = Object.keys(MONTHS).join('|');

const RECURRENCE_RE =
  /\b(tod[oa]s?|cada|semanal\w*|diari\w*|recorrent\w*|every|weekly|daily)\b/;

function normalize(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function toIso(year: number, month: number, day: number): string | null {
  const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return isValidIsoDate(iso) ? iso : null;
}

function addDays(iso: string, days: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + days * 864e5).toISOString().slice(0, 10);
}

/** Sem ano informado, usa a próxima ocorrência da data a partir de hoje. */
function resolveDate(
  day: string,
  month: number,
  year: string | undefined,
  todayIso: string,
): string | null {
  if (year) return toIso(Number(year.length === 2 ? `20${year}` : year), month, Number(day));
  const currentYear = Number(todayIso.slice(0, 4));
  const thisYear = toIso(currentYear, month, Number(day));
  return thisYear && thisYear >= todayIso
    ? thisYear
    : toIso(currentYear + 1, month, Number(day));
}

export interface ExplicitDates {
  /** Datas ISO na ordem em que aparecem, sem repetição. */
  dates: string[];
  /** As duas datas formam um período ("de 10/03 a 15/03"). */
  isRange: boolean;
  /** Texto sem as datas encontradas. */
  rest: string;
}

/** Encontra datas específicas em texto livre (pt-BR e inglês). */
export function extractExplicitDates(text: string, todayIso: string): ExplicitDates {
  // Comprimento preservado (NFC → sem acento) para recortar o texto original
  const source = text.normalize('NFC');
  let masked = [...source].map((ch) => normalize(ch).padEnd(ch.length).slice(0, ch.length)).join('');
  const found: Array<{ start: number; end: number; dates: string[]; range: boolean }> = [];

  const collect = (re: RegExp, resolve: (m: string[]) => Array<string | null>) => {
    masked = masked.replace(re, (...args) => {
      const match = args[0] as string;
      const offset = args.find((a) => typeof a === 'number') as number;
      const dates = resolve(args as string[]).filter((d): d is string => d !== null);
      if (dates.length === 0) return match;
      found.push({
        start: offset,
        end: offset + match.length,
        dates,
        range: dates.length === 2,
      });
      return '\0'.repeat(match.length);
    });
  };

  collect(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (m) => [toIso(+m[1], +m[2], +m[3])]);
  collect(/(?<![\d/])(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?![\d/])/g, (m) =>
    m[0] === '24/7' ? [] : [resolveDate(m[1], +m[2], m[3], todayIso)],
  );
  const monthName = `(${MONTH_RE})(?:,?\\s+(?:de\\s+)?(\\d{4}))?\\b`;
  collect(
    new RegExp(`\\b(\\d{1,2})\\s*(?:a|ate|to|-)\\s*(\\d{1,2})\\s+(?:de\\s+)?${monthName}`, 'g'),
    (m) => [
      resolveDate(m[1], MONTHS[m[3]], m[4], todayIso),
      resolveDate(m[2], MONTHS[m[3]], m[4], todayIso),
    ],
  );
  collect(new RegExp(`\\b(\\d{1,2})[ºo]?\\s+(?:de\\s+)?${monthName}`, 'g'), (m) => [
    resolveDate(m[1], MONTHS[m[2]], m[3], todayIso),
  ]);
  collect(
    new RegExp(`\\b(${MONTH_RE})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`, 'g'),
    (m) => [resolveDate(m[2], MONTHS[m[1]], m[3], todayIso)],
  );
  collect(/\bdepois de amanha\b/g, () => [addDays(todayIso, 2)]);
  collect(/\b(?:amanha|tomorrow)\b/g, () => [addDays(todayIso, 1)]);

  found.sort((a, b) => a.start - b.start);
  const dates = [...new Set(found.flatMap((f) => f.dates))];
  let isRange = dates.length === 2 && found.length === 1 && found[0].range;
  if (dates.length === 2 && found.length === 2) {
    const between = masked.slice(found[0].end, found[1].start).trim();
    isRange =
      /^(?:a|ao|ate|ate o dia|to|until|through|-|–)$/.test(between) ||
      (/^(?:e|and)$/.test(between) &&
        /\b(?:entre|between)\b[^\0]*$/.test(masked.slice(0, found[0].start)));
  }

  let rest = source;
  for (const f of [...found].reverse()) rest = `${rest.slice(0, f.start)} ${rest.slice(f.end)}`;
  return { dates, isRange, rest: rest.replace(/\s+/g, ' ').trim() };
}

/** Indica se o texto fala de algo que se repete ("toda terça", "semanal"). */
export function mentionsRecurrence(text: string): boolean {
  return RECURRENCE_RE.test(normalize(text));
}

/** Garante `end >= start`: um período sem ano pode virar o ano ("28/12 a 03/01"). */
export function toDateRange({ dates, isRange }: ExplicitDates): { start: string; end: string } {
  const [start, second] = dates;
  if (!isRange || !second) return { start, end: start };
  if (second >= start) return { start, end: second };
  const nextYear = `${Number(start.slice(0, 4)) + 1}${second.slice(4)}`;
  return { start, end: isValidIsoDate(nextYear) ? nextYear : start };
}
