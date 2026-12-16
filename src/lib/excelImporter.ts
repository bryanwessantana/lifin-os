import ExcelJS from 'exceljs';
import type {
  ExpenseCategory,
  ExpenseItem,
  FinanceYearData,
  FinancialGoal,
  FixedBill,
  GoalCategory,
  GoalMovementType,
  IncomeCategory,
  IncomeItem,
  MonthKey,
  MonthString,
  PaymentMethod,
} from '../types/finance';
import {
  DAYS_OF_WEEK,
  TIME_SLOTS_30MIN,
  type DailyHabit,
  type DayOfWeek,
  type PerformanceGoal,
  type RoutineCategoryId,
  type RoutineWeekData,
  type ScheduleBlock,
  type TimeSlot,
  type WeeklyTask,
} from '../types/routine';
import { ensureMonthRecord, isValidIsoDate } from './dateUtils';
import {
  createEmptyFinanceYearData,
  createEmptyRoutineWeekData,
} from './emptyState';

export interface ExcelImportSummary {
  fileName: string;
  importedAt: string;
  monthsFound: MonthKey[];
  incomesCount: number;
  expensesCount: number;
  fixedBillsCount: number;
  goalsCount: number;
  goalMovementsCount: number;
  routineHabitsCount: number;
  routineTasksCount: number;
  routineBlocksCount: number;
  annualTabsFound: string[];
  warnings: string[];
}

export interface ExcelImportResult {
  financeData: FinanceYearData;
  routineData: RoutineWeekData;
  summary: ExcelImportSummary;
}

const MONTH_SHEET_MAP: Record<string, MonthString> = {
  jan: '01',
  janeiro: '01',
  fev: '02',
  fevereiro: '02',
  feb: '02',
  mar: '03',
  marco: '03',
  abr: '04',
  abril: '04',
  apr: '04',
  mai: '05',
  maio: '05',
  may: '05',
  jun: '06',
  junho: '06',
  jul: '07',
  julho: '07',
  ago: '08',
  agosto: '08',
  aug: '08',
  set: '09',
  setembro: '09',
  sep: '09',
  out: '10',
  outubro: '10',
  oct: '10',
  nov: '11',
  novembro: '11',
  dez: '12',
  dezembro: '12',
  dec: '12',
};

const GOAL_COLORS = ['#10b981', '#6366f1', '#f59e0b', '#06b6d4', '#ec4899'];

function cleanHeader(val: unknown): string {
  return String(val ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function isSummaryOrTotalLabel(val: string): boolean {
  const n = cleanHeader(val);
  if (!n) return false;
  return (
    n === 'total' ||
    n.startsWith('total ') ||
    n.endsWith(' total') ||
    n === 'subtotal' ||
    n.startsWith('subtotal ') ||
    n === 'soma' ||
    n === 'resumo' ||
    n === 'saldo' ||
    n === 'sobra' ||
    n === 'restante'
  );
}

/**
 * Normaliza horários do Excel ("05:00", "5:00" ou fração numérica 0..1 como 0.208333).
 */
export function normalizeExcelTime(value: unknown): TimeSlot | null {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value < 1) {
    const totalMinutes = Math.round(value * 24 * 60);
    const hh = String(Math.floor(totalMinutes / 60) % 24).padStart(2, '0');
    const mm = String(totalMinutes % 60 >= 15 && totalMinutes % 60 < 45 ? 30 : 0).padStart(2, '0');
    const candidate = `${hh}:${mm}`;
    return (TIME_SLOTS_30MIN as readonly string[]).includes(candidate)
      ? (candidate as TimeSlot)
      : null;
  }

  const raw = String(value ?? '').trim();
  const match = raw.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const candidate = `${match[1].padStart(2, '0')}:${match[2]}`;
  return (TIME_SLOTS_30MIN as readonly string[]).includes(candidate)
    ? (candidate as TimeSlot)
    : null;
}

/**
 * Normaliza datas vindas do Excel (serial numérico 1900 ou 1904, Date, "dd/mm/yyyy", "yyyy-mm-dd" ou "-" / vazio),
 * validando datas reais de calendário (ex: rejeita 31/02).
 */
export function normalizeExcelDate(
  value: unknown,
  fallbackMonthKey: MonthKey,
  is1904 = false,
): string {
  const fallback = `${fallbackMonthKey}-01`;
  if (value === null || value === undefined) return fallback;

  if (typeof value === 'number' && Number.isFinite(value)) {
    const minSerial = is1904 ? 1000 : 20000;
    if (value > minSerial) {
      const epochMs = is1904
        ? Date.UTC(1904, 0, 1)
        : Date.UTC(1899, 11, 30);
      const utcMs = epochMs + Math.floor(value) * 86400000;
      const d = new Date(utcMs);
      if (!Number.isNaN(d.getTime())) {
        const candidate = d.toISOString().slice(0, 10);
        return isValidIsoDate(candidate) ? candidate : fallback;
      }
    }
  }

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const candidate = value.toISOString().slice(0, 10);
    return isValidIsoDate(candidate) ? candidate : fallback;
  }

  const raw = String(value).trim();
  if (!raw || raw === '-' || raw === '—') return fallback;

  // yyyy-mm-dd
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return isValidIsoDate(raw) ? raw : fallback;
  }

  // dd/mm/yyyy ou d/m/yyyy ou dd/mm/yy
  const brFull = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (brFull) {
    const dd = brFull[1].padStart(2, '0');
    const mm = brFull[2].padStart(2, '0');
    const yyyy =
      brFull[3].length === 2 ? `20${brFull[3]}` : brFull[3].padStart(4, '0');
    const candidate = `${yyyy}-${mm}-${dd}`;
    return isValidIsoDate(candidate) ? candidate : fallback;
  }

  // dd/mm
  const brShort = raw.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (brShort) {
    const dd = brShort[1].padStart(2, '0');
    const mm = brShort[2].padStart(2, '0');
    const year = fallbackMonthKey.split('-')[0];
    const candidate = `${year}-${mm}-${dd}`;
    return isValidIsoDate(candidate) ? candidate : fallback;
  }

  return fallback;
}

/**
 * Normaliza valores monetários preservando o sinal (suporta pt-BR "1.250", "R$ 1.250,50", "(150,00)", "-150").
 */
export function normalizeExcelSignedAmount(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
  }

  const raw = String(value ?? '').trim();
  if (!raw || raw === '-' || raw === '—' || raw.startsWith('#')) return 0;

  let isNegative = false;
  let cleaned = raw.replace(/r\$\s*/gi, '').replace(/\s+/g, '');

  if (cleaned.startsWith('(') && cleaned.endsWith(')')) {
    isNegative = true;
    cleaned = cleaned.slice(1, -1);
  }
  if (cleaned.startsWith('-')) {
    isNegative = true;
    cleaned = cleaned.slice(1);
  } else if (cleaned.startsWith('+')) {
    cleaned = cleaned.slice(1);
  }

  // Se tiver vírgula e ponto: 1.250,50 -> 1250.50
  if (cleaned.includes(',') && cleaned.includes('.')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (cleaned.includes(',')) {
    cleaned = cleaned.replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    // Formato pt-BR sem vírgula: "1.250" ou "12.500.000" -> remove separadores de milhar
    cleaned = cleaned.replace(/\./g, '');
  }

  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) return 0;
  const rounded = Math.round(parsed * 100) / 100;
  return isNegative ? -Math.abs(rounded) : rounded;
}

/**
 * Normaliza valores monetários positivos (>= 0).
 */
export function normalizeExcelAmount(value: unknown): number {
  const signed = normalizeExcelSignedAmount(value);
  return signed > 0 ? signed : 0;
}

export function normalizePaymentMethod(value: unknown): PaymentMethod {
  const norm = cleanHeader(value);
  if (norm.includes('vr') || norm.includes('refeicao')) return 'VR';
  if (norm.includes('vt') || norm.includes('transporte')) return 'VT';
  if (norm.includes('cred')) return 'Crédito';
  if (norm.includes('deb')) return 'Débito';
  if (norm.includes('bol')) return 'Boleto';
  if (norm.includes('cofr') || norm.includes('reserv') || norm.includes('caix')) {
    return 'Cofrinho';
  }
  return 'Pix';
}

export function normalizeBooleanFlag(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value === 1;
  const norm = cleanHeader(value);
  return (
    norm === 'sim' ||
    norm === 's' ||
    norm === 'pago' ||
    norm === 'ok' ||
    norm === 'true' ||
    norm === 'x' ||
    norm === '1' ||
    norm === 'planejado' ||
    norm === 'yes'
  );
}

function inferIncomeCategory(name: string): IncomeCategory {
  const n = cleanHeader(name);
  if (n.includes('13')) return '13º Salário';
  if (n.includes('sal')) return 'Salário';
  if (n.includes('vr') || n.includes('vt') || n.includes('benef')) return 'Benefício';
  if (n.includes('freela')) return 'Freelance';
  if (n.includes('reemb')) return 'Reembolso';
  if (n.includes('rend')) return 'Rendimentos';
  return 'Outros';
}

function inferExpenseCategory(rawCat: string): ExpenseCategory {
  const n = cleanHeader(rawCat);
  if (n.includes('dizim') || n.includes('jejum') || n.includes('ofert')) {
    return 'Dízimo e Ofertas';
  }
  if (n.includes('educ') || n.includes('byu') || n.includes('alura') || n.includes('curso')) {
    return 'Educação';
  }
  if (n.includes('assin') || n.includes('icloud') || n.includes('cel')) {
    return 'Assinaturas';
  }
  if (n.includes('acad') || n.includes('karat') || n.includes('saude')) {
    return 'Saúde e Academia';
  }
  if (n.includes('supl')) return 'Suplementos';
  if (n.includes('alim') || n.includes('merc') || n.includes('comida')) {
    return 'Alimentação';
  }
  if (n.includes('transp') || n.includes('uber') || n.includes('cnh')) {
    return 'Transporte';
  }
  if (n.includes('morad') || n.includes('alug') || n.includes('casa')) {
    return 'Moradia';
  }
  if (n.includes('cart')) return 'Cartão de Crédito';
  if (n.includes('laz')) return 'Lazer';
  if (n.includes('reserv') || n.includes('meta') || n.includes('invest')) {
    return 'Reserva / Metas';
  }
  if (n.includes('imprev')) return 'Imprevistos';
  return 'Outros';
}

function inferGoalCategory(name: string): GoalCategory {
  const n = cleanHeader(name);
  if (n.includes('emerg') || n.includes('reserv')) return 'Segurança';
  if (n.includes('cumorah') || n.includes('miss')) return 'Missão / Propósito';
  if (n.includes('cnh') || n.includes('carro')) return 'Mobilidade';
  if (n.includes('educ') || n.includes('byu')) return 'Educação';
  if (n.includes('previd') || n.includes('cdb') || n.includes('invest')) {
    return 'Patrimônio';
  }
  return 'Patrimônio';
}

function classifyGoalFromExpense(rawName: string): {
  isGoal: boolean;
  goalKey: string;
  goalDisplayName: string;
  movementType: GoalMovementType;
} {
  const n = cleanHeader(rawName);
  const isWithdraw = n.includes('resg') || n.includes('saq');
  const movementType: GoalMovementType = isWithdraw ? 'RESGATE' : 'APORTE';

  if (n.includes('emerg') || n.includes('reserva')) {
    return {
      isGoal: true,
      goalKey: 'reserva de emergencia',
      goalDisplayName: 'Reserva de Emergência',
      movementType,
    };
  }
  if (n.includes('cumorah')) {
    return {
      isGoal: true,
      goalKey: 'meta cumorah',
      goalDisplayName: 'Meta Cumorah',
      movementType,
    };
  }
  if (n.includes('cdb')) {
    return {
      isGoal: true,
      goalKey: 'cdb',
      goalDisplayName: 'CDB',
      movementType,
    };
  }
  if (n.includes('previd')) {
    return {
      isGoal: true,
      goalKey: 'previdencia social',
      goalDisplayName: 'Previdência Social',
      movementType,
    };
  }
  if (n === 'metas' || n === 'meta' || n.includes('invest') || n.includes('cofrinho')) {
    return {
      isGoal: true,
      goalKey: n,
      goalDisplayName: rawName.trim(),
      movementType,
    };
  }

  return {
    isGoal: false,
    goalKey: '',
    goalDisplayName: '',
    movementType: 'APORTE',
  };
}

function resolveMonthSheetKey(sheetName: string, year: number): MonthKey | null {
  const norm = cleanHeader(sheetName).replace(/\d+/g, '').trim();
  const firstWord = norm.split(/[\s\-_]+/)[0];
  const mCode = MONTH_SHEET_MAP[firstWord] ?? MONTH_SHEET_MAP[norm];
  if (!mCode) return null;
  return `${year}-${mCode}`;
}

interface DetectedTable {
  kind: 'ENTRADAS' | 'GASTOS' | 'CONTAS_FIXAS' | 'RESERVAS';
  headerRow: number;
  cols: Record<string, number>;
  minCol: number;
  maxCol: number;
}

function detectTablesInSheet(matrix: unknown[][]): DetectedTable[] {
  const tables: DetectedTable[] = [];

  for (let r = 0; r < matrix.length; r++) {
    const row = matrix[r] ?? [];
    for (let c = 0; c < row.length; c++) {
      const h = cleanHeader(row[c]);
      if (!h) continue;

      // Verifica janela de até 5 colunas à direita para identificar cabeçalho de tabela
      const windowHeaders: { col: number; text: string }[] = [];
      for (let k = c; k < Math.min(row.length, c + 6); k++) {
        const txt = cleanHeader(row[k]);
        if (txt) windowHeaders.push({ col: k, text: txt });
      }

      const findCol = (names: string[]) =>
        windowHeaders.find((w) => names.some((n) => w.text === n || w.text.includes(n)))
          ?.col;

      // 1. GASTOS: CATEGORIA + PAGAMENTO + VALOR
      if (h === 'categoria' || h === 'gastos') {
        const colCat = findCol(['categoria', 'nome', 'descricao']);
        const colPay = findCol(['pagamento', 'forma']);
        const colVal = findCol(['valor']);
        const colDate = findCol(['data']);
        const colPaid = findCol(['pago', 'status']);

        if (colCat !== undefined && colPay !== undefined && colVal !== undefined) {
          const cols: Record<string, number> = {
            categoria: colCat,
            pagamento: colPay,
            valor: colVal,
          };
          if (colDate !== undefined) cols.data = colDate;
          if (colPaid !== undefined) cols.pago = colPaid;

          const colNums = Object.values(cols);
          tables.push({
            kind: 'GASTOS',
            headerRow: r,
            cols,
            minCol: Math.min(...colNums),
            maxCol: Math.max(...colNums),
          });
          c = Math.max(...colNums);
          continue;
        }
      }

      // 2. CONTAS FIXAS / RESERVAS / ENTRADAS começam com NOME (ou DESCRICAO)
      if (h === 'nome' || h === 'descricao') {
        const colVal = findCol(['valor']);
        if (colVal === undefined) continue;

        const colDate = findCol(['data']);
        const colPlanned = findCol(['planejado', 'plan']);
        const colType = findCol(['tipo']);

        if (colType !== undefined) {
          const cols: Record<string, number> = {
            nome: c,
            tipo: colType,
            valor: colVal,
          };
          if (colDate !== undefined) cols.data = colDate;
          const colNums = Object.values(cols);
          tables.push({
            kind: 'RESERVAS',
            headerRow: r,
            cols,
            minCol: Math.min(...colNums),
            maxCol: Math.max(...colNums),
          });
          c = Math.max(...colNums);
          continue;
        }

        if (colPlanned !== undefined) {
          const cols: Record<string, number> = {
            nome: c,
            planejado: colPlanned,
            valor: colVal,
          };
          if (colDate !== undefined) cols.data = colDate;
          const colNums = Object.values(cols);
          tables.push({
            kind: 'CONTAS_FIXAS',
            headerRow: r,
            cols,
            minCol: Math.min(...colNums),
            maxCol: Math.max(...colNums),
          });
          c = Math.max(...colNums);
          continue;
        }

        // ENTRADAS: NOME + VALOR (+ DATA) sem TIPO nem PLANEJADO
        const cols: Record<string, number> = { nome: c, valor: colVal };
        if (colDate !== undefined) cols.data = colDate;
        const colNums = Object.values(cols);
        tables.push({
          kind: 'ENTRADAS',
          headerRow: r,
          cols,
          minCol: Math.min(...colNums),
          maxCol: Math.max(...colNums),
        });
        c = Math.max(...colNums);
      }
    }
  }

  return tables;
}

function parseRoutineSheet(
  matrix: unknown[][],
  routine: RoutineWeekData,
): { habitsCount: number; tasksCount: number; blocksCount: number } {
  let habitsCount = 0;
  let tasksCount = 0;
  let blocksCount = 0;

  const dayLettersMon = ['m', 't', 'w', 't', 'f', 's', 's'];
  const dayLettersSun = ['s', 'm', 't', 'w', 't', 'f', 's'];
  const dayPt = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];

  for (let r = 0; r < matrix.length; r++) {
    const row = matrix[r] ?? [];
    const normRow = row.map(cleanHeader);

    // 1. Detectar tabela de Daily Tasks em qualquer coluna (M T W T F S S, S M T W T F S ou SEG..DOM)
    for (let c = 1; c <= normRow.length - 7; c++) {
      const slice7 = normRow.slice(c, c + 7);
      const isMonEn = slice7.every((v, i) => v === dayLettersMon[i]);
      const isSunEn = slice7.every((v, i) => v === dayLettersSun[i]);
      const isPt = slice7.every((v, i) => v === dayPt[i]);

      if (isMonEn || isSunEn || isPt) {
        // Encontra a coluna do título do hábito à esquerda de `c`
        let titleCol = c - 1;
        for (let back = c - 1; back >= Math.max(0, c - 4); back--) {
          if (normRow[back].length > 0) {
            titleCol = back;
            break;
          }
        }

        for (let rr = r + 1; rr < matrix.length; rr++) {
          const dataRow = matrix[rr] ?? [];
          const title = String(dataRow[titleCol] ?? '').trim();
          if (!title) break;
          if (isSummaryOrTotalLabel(title)) break;

          const days = {} as Record<DayOfWeek, boolean>;
          if (isSunEn) {
            // S M T W T F S -> DOM é índice 0, SEG..SAB são 1..6
            days.DOM = normalizeBooleanFlag(dataRow[c]);
            days.SEG = normalizeBooleanFlag(dataRow[c + 1]);
            days.TER = normalizeBooleanFlag(dataRow[c + 2]);
            days.QUA = normalizeBooleanFlag(dataRow[c + 3]);
            days.QUI = normalizeBooleanFlag(dataRow[c + 4]);
            days.SEX = normalizeBooleanFlag(dataRow[c + 5]);
            days.SAB = normalizeBooleanFlag(dataRow[c + 6]);
          } else {
            DAYS_OF_WEEK.forEach((d, idx) => {
              days[d] = normalizeBooleanFlag(dataRow[c + idx]);
            });
          }

          const habit: DailyHabit = {
            id: `dh-imp-${rr}-${c}`,
            order: routine.dailyTasks.length + 1,
            title,
            category: 'TREINO_SAUDE',
            targetDaysPerWeek: 7,
            days,
          };
          routine.dailyTasks.push(habit);
          habitsCount++;
        }
        break;
      }
    }

    // 2. Detectar Weekly Tasks em qualquer coluna
    for (let c = 0; c < normRow.length; c++) {
      const h = normRow[c];
      if (
        h === 'weekly tasks' ||
        h === 'tarefas semanais' ||
        h === 'metas da semana' ||
        h === 'weekly'
      ) {
        for (let rr = r + 1; rr < matrix.length; rr++) {
          const dataRow = matrix[rr] ?? [];
          const title = String(dataRow[c] ?? '').trim();
          if (!title) break;
          if (isSummaryOrTotalLabel(title)) break;

          const doneFlag =
            normalizeBooleanFlag(dataRow[c + 1]) ||
            normalizeBooleanFlag(dataRow[c + 2]);
          const task: WeeklyTask = {
            id: `wt-imp-${rr}-${c}`,
            title,
            category: 'PLANEJAMENTO',
            targetCount: 1,
            completedCount: doneFlag ? 1 : 0,
            progressPercent: doneFlag ? 100 : 0,
            isCompleted: doneFlag,
            priority: 'MEDIA',
          };
          routine.weeklyTasks.push(task);
          tasksCount++;
        }
      }
    }

    // 3. Detectar linhas de horário (05:00..22:30 ou fração numérica do Excel na col 0 ou 1)
    const timeCol0 = normalizeExcelTime(row[0]);
    const timeCol1 = timeCol0 ? null : normalizeExcelTime(row[1]);
    const timeSlot = timeCol0 ?? timeCol1;
    const baseDayCol = timeCol0 ? 1 : 2;

    if (timeSlot) {
      DAYS_OF_WEEK.forEach((day, idx) => {
        const cellTitle = String(row[baseDayCol + idx] ?? '').trim();
        if (!cellTitle || cellTitle === '-') return;
        const cat: RoutineCategoryId = cleanHeader(cellTitle).includes('trab')
          ? 'TRABALHO'
          : cleanHeader(cellTitle).includes('estud') ||
              cleanHeader(cellTitle).includes('byu') ||
              cleanHeader(cellTitle).includes('alura')
            ? 'ESTUDOS'
            : cleanHeader(cellTitle).includes('treino') ||
                cleanHeader(cellTitle).includes('acad') ||
                cleanHeader(cellTitle).includes('karat')
              ? 'TREINO_SAUDE'
              : 'ROTINA_CASA';

        const block: ScheduleBlock = {
          id: `blk-imp-${r}-${day}`,
          day,
          startTime: timeSlot,
          durationSlots: 1,
          title: cellTitle,
          category: cat,
        };
        routine.blocks.push(block);
        blocksCount++;
      });
    }
  }

  return { habitsCount, tasksCount, blocksCount };
}

export const MAX_IMPORT_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

function unwrapExcelJsCellValue(val: ExcelJS.CellValue): unknown {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) return val;
  if (typeof val === 'object') {
    if ('result' in val) {
      return val.result ?? '';
    }
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((r) => r.text).join('');
    }
    if ('text' in val) {
      return val.text ?? '';
    }
    if ('error' in val) {
      return val.error ?? '';
    }
  }
  return val;
}

function worksheetToMatrix(worksheet: ExcelJS.Worksheet): unknown[][] {
  const matrix: unknown[][] = [];
  const rowCount = worksheet.rowCount;
  const colCount = worksheet.columnCount;

  for (let r = 1; r <= rowCount; r++) {
    const row = worksheet.getRow(r);
    const arr: unknown[] = [];
    for (let c = 1; c <= colCount; c++) {
      arr.push(unwrapExcelJsCellValue(row.getCell(c).value));
    }
    matrix.push(arr);
  }
  return matrix;
}

/**
 * Faz o parse completo da planilha financeira (.xlsx)
 * retornando dados financeiros, rotina e resumo estruturado.
 */
export async function parseFinanceWorkbook(
  buffer: ArrayBuffer | Uint8Array,
  fileName = 'Finanças.xlsx',
): Promise<ExcelImportResult> {
  const byteLength =
    buffer instanceof ArrayBuffer ? buffer.byteLength : buffer.byteLength;
  if (byteLength > MAX_IMPORT_FILE_BYTES) {
    throw new Error(
      `O arquivo "${fileName}" excede o limite máximo de 10 MB para importação local.`,
    );
  }

  const workbook = new ExcelJS.Workbook();
  const arrayBuffer =
    buffer instanceof ArrayBuffer
      ? buffer
      : buffer.buffer.slice(
          buffer.byteOffset,
          buffer.byteOffset + buffer.byteLength,
        );
  await workbook.xlsx.load(arrayBuffer as ArrayBuffer);

  const is1904 = Boolean(workbook.properties?.date1904);
  const year = 2026;
  const financeData = createEmptyFinanceYearData(year);
  const routineData = createEmptyRoutineWeekData();

  const goalsByName = new Map<string, FinancialGoal>();
  const fixedBillsByName = new Map<string, FixedBill>();

  const monthsFound: MonthKey[] = [];
  const annualTabsFound: string[] = [];
  const warnings: string[] = [];
  let incomesCount = 0;
  let expensesCount = 0;
  let goalMovementsCount = 0;
  let routineHabitsCount = 0;
  let routineTasksCount = 0;
  let routineBlocksCount = 0;

  for (const sheet of workbook.worksheets) {
    const sheetName = sheet.name;
    const matrix = worksheetToMatrix(sheet);

    // 1. Aba de Rotina
    const normSheet = cleanHeader(sheetName);
    if (normSheet === 'routine' || normSheet === 'rotina') {
      const counts = parseRoutineSheet(matrix, routineData);
      routineHabitsCount += counts.habitsCount;
      routineTasksCount += counts.tasksCount;
      routineBlocksCount += counts.blocksCount;
      continue;
    }

    // 2. Abas Anuais (2026-2030)
    if (/^20(2[6-9]|30)$/.test(normSheet)) {
      annualTabsFound.push(sheetName);
      // Extrai eventuais metas anuais listadas
      for (let r = 0; r < matrix.length; r++) {
        const row = matrix[r] ?? [];
        const label = String(row[0] ?? '').trim();
        const target = normalizeExcelAmount(row[1]);
        const current = normalizeExcelAmount(row[2]);
        if (label && target > 0 && !cleanHeader(label).includes('meta')) {
          const perfGoal: PerformanceGoal = {
            id: `pg-imp-${sheetName}-${r}`,
            title: `${label} (${sheetName})`,
            area: 'FINANCAS',
            metricLabel: 'Progresso anual',
            currentValue: current,
            targetValue: target,
            unit: 'BRL',
            deadline: `${sheetName}-12-31`,
            status: current >= target ? 'CONCLUIDA' : 'EM_ANDAMENTO',
          };
          routineData.performanceGoals.push(perfGoal);
        }
      }
      continue;
    }

    // 3. Abas Mensais (Jan..Dez)
    const monthKey = resolveMonthSheetKey(sheetName, year);
    if (!monthKey) continue;

    if (!monthsFound.includes(monthKey)) {
      monthsFound.push(monthKey);
    }

    const monthRecord = financeData.months[monthKey];
    const tables = detectTablesInSheet(matrix);
    const hasGastosTable = tables.some((t) => t.kind === 'GASTOS');

    const monthFixedChecklist: {
      billKey: string;
      billId: string;
      isPlanned: boolean;
    }[] = [];

    const getOrCreateGoal = (goalKey: string, displayName: string, seedAmount: number) => {
      if (!goalsByName.has(goalKey)) {
        const idx = goalsByName.size;
        goalsByName.set(goalKey, {
          id: `goal-imp-${idx + 1}`,
          name: displayName,
          category: inferGoalCategory(displayName),
          targetAmount: Math.max(seedAmount * 10, 5000),
          initialBalance: 0,
          priority: idx === 0 ? 'ALTA' : 'MEDIA',
          color: GOAL_COLORS[idx % GOAL_COLORS.length],
          movements: [],
        });
      }
      return goalsByName.get(goalKey)!;
    };

    // Passagem 1: ENTRADAS e CONTAS_FIXAS (para montar checklist de fixas antes dos gastos)
    for (const tbl of tables) {
      if (tbl.kind !== 'ENTRADAS' && tbl.kind !== 'CONTAS_FIXAS') continue;

      for (let r = tbl.headerRow + 1; r < matrix.length; r++) {
        const row = matrix[r] ?? [];
        let hasAnyContent = false;
        for (let col = tbl.minCol; col <= tbl.maxCol; col++) {
          if (String(row[col] ?? '').trim() !== '') {
            hasAnyContent = true;
            break;
          }
        }
        if (!hasAnyContent) break;

        if (tbl.kind === 'ENTRADAS') {
          const name = String(row[tbl.cols.nome] ?? '').trim();
          const amount = normalizeExcelAmount(row[tbl.cols.valor]);
          if (!name || amount <= 0) continue;
          if (isSummaryOrTotalLabel(name)) break;

          const date = normalizeExcelDate(
            tbl.cols.data !== undefined ? row[tbl.cols.data] : undefined,
            monthKey,
            is1904,
          );

          const inc: IncomeItem = {
            id: `inc-${monthKey}-imp-${r}-${tbl.minCol}`,
            monthKey,
            description: name,
            category: inferIncomeCategory(name),
            amount,
            date,
            paymentMethod: 'Pix',
            status: 'PAGO',
            isPlanned: true,
          };
          monthRecord.incomes.push(inc);
          incomesCount++;
        } else if (tbl.kind === 'CONTAS_FIXAS') {
          const name = String(row[tbl.cols.nome] ?? '').trim();
          const amount = normalizeExcelAmount(row[tbl.cols.valor]);
          if (!name || amount <= 0) continue;

          const isPlanned = normalizeBooleanFlag(row[tbl.cols.planejado]);
          const dueDate = normalizeExcelDate(
            tbl.cols.data !== undefined ? row[tbl.cols.data] : undefined,
            monthKey,
            is1904,
          );

          const billKey = cleanHeader(name);
          if (!fixedBillsByName.has(billKey)) {
            fixedBillsByName.set(billKey, {
              id: `fb-imp-${fixedBillsByName.size + 1}`,
              name,
              category: inferExpenseCategory(name),
              defaultAmount: amount,
              dueDay: Number(dueDate.split('-')[2]) || 10,
              paymentMethod: 'Pix',
              isActive: true,
            });
          }

          const billId = fixedBillsByName.get(billKey)!.id;
          monthFixedChecklist.push({ billKey, billId, isPlanned });

          // Só cria ExpenseItem a partir de Contas Fixas se NÃO houver tabela GASTOS no mês
          if (!hasGastosTable) {
            monthRecord.expenses.push({
              id: `exp-fix-${monthKey}-imp-${r}-${tbl.minCol}`,
              monthKey,
              description: name,
              category: inferExpenseCategory(name),
              amount,
              dueDate,
              paidDate: dueDate,
              paymentMethod: 'Pix',
              status: 'PAGO',
              isPlanned,
              isFixed: true,
              fixedBillId: billId,
            });
            expensesCount++;
          }
        }
      }
    }

    // Passagem 2: GASTOS (fonte de verdade das saídas do mês) e RESERVAS
    for (const tbl of tables) {
      if (tbl.kind !== 'GASTOS' && tbl.kind !== 'RESERVAS') continue;

      for (let r = tbl.headerRow + 1; r < matrix.length; r++) {
        const row = matrix[r] ?? [];
        let hasAnyContent = false;
        for (let col = tbl.minCol; col <= tbl.maxCol; col++) {
          if (String(row[col] ?? '').trim() !== '') {
            hasAnyContent = true;
            break;
          }
        }
        if (!hasAnyContent) break;

        if (tbl.kind === 'GASTOS') {
          const catRaw = String(row[tbl.cols.categoria] ?? '').trim();
          const signedAmount = normalizeExcelSignedAmount(row[tbl.cols.valor]);
          if (!catRaw || signedAmount === 0) continue;
          if (isSummaryOrTotalLabel(catRaw)) break;

          const paymentMethod = normalizePaymentMethod(
            row[tbl.cols.pagamento],
          );
          const dueDate = normalizeExcelDate(
            tbl.cols.data !== undefined ? row[tbl.cols.data] : undefined,
            monthKey,
            is1904,
          );
          const isPaid =
            tbl.cols.pago !== undefined
              ? normalizeBooleanFlag(row[tbl.cols.pago])
              : true;

          if (signedAmount < 0) {
            monthRecord.incomes.push({
              id: `inc-refund-${monthKey}-imp-${r}-${tbl.minCol}`,
              monthKey,
              description: `Estorno: ${catRaw}`,
              category: 'Reembolso',
              amount: Math.abs(signedAmount),
              date: dueDate,
              paymentMethod,
              status: isPaid ? 'PAGO' : 'PENDENTE',
              isPlanned: false,
            });
            incomesCount++;
            warnings.push(
              `${monthRecord.label}: "${catRaw}" (${signedAmount}) importado como Reembolso.`,
            );
            continue;
          }

          const amount = signedAmount;

          const normDesc = cleanHeader(catRaw);
          const matchedFixed = monthFixedChecklist.find(
            (f) =>
              f.billKey === normDesc ||
              normDesc.includes(f.billKey) ||
              f.billKey.includes(normDesc),
          );

          const goalMatch = classifyGoalFromExpense(catRaw);
          let linkedGoalId: string | undefined;
          let linkedMovId: string | undefined;

          if (goalMatch.isGoal) {
            const goal = getOrCreateGoal(
              goalMatch.goalKey,
              goalMatch.goalDisplayName,
              amount,
            );
            linkedGoalId = goal.id;
            linkedMovId = `mov-gasto-${monthKey}-${r}-${tbl.minCol}`;
            goal.movements.push({
              id: linkedMovId,
              goalId: goal.id,
              monthKey,
              date: dueDate,
              type: goalMatch.movementType,
              amount,
              description: `${catRaw} (${monthRecord.label})`,
              paymentMethod,
            });
            goalMovementsCount++;
          }

          const exp: ExpenseItem = {
            id: `exp-${monthKey}-imp-${r}-${tbl.minCol}`,
            monthKey,
            description: catRaw,
            category: goalMatch.isGoal
              ? 'Reserva / Metas'
              : inferExpenseCategory(catRaw),
            amount,
            dueDate,
            paidDate: isPaid ? dueDate : undefined,
            paymentMethod,
            status: isPaid ? 'PAGO' : 'PENDENTE',
            isPlanned: matchedFixed ? matchedFixed.isPlanned : true,
            isFixed: Boolean(matchedFixed),
            fixedBillId: matchedFixed?.billId,
            goalId: linkedGoalId,
            goalMovementId: linkedMovId,
          };
          monthRecord.expenses.push(exp);
          expensesCount++;
        } else if (tbl.kind === 'RESERVAS') {
          const name = String(row[tbl.cols.nome] ?? '').trim();
          const signedAmount = normalizeExcelSignedAmount(row[tbl.cols.valor]);
          if (!name || signedAmount === 0) continue;

          const amount = Math.abs(signedAmount);
          const rawType = cleanHeader(row[tbl.cols.tipo]);
          const movType: GoalMovementType =
            signedAmount < 0 || rawType.includes('resg') || rawType.includes('saq')
              ? 'RESGATE'
              : rawType.includes('pag') || rawType.includes('uso')
                ? 'PAGAMENTO'
                : 'APORTE';

          const movDate = normalizeExcelDate(
            tbl.cols.data !== undefined ? row[tbl.cols.data] : undefined,
            monthKey,
            is1904,
          );

          const goalMatch = classifyGoalFromExpense(name);
          const goalKey = goalMatch.isGoal ? goalMatch.goalKey : cleanHeader(name);
          const displayName = goalMatch.isGoal ? goalMatch.goalDisplayName : name;

          const goal = getOrCreateGoal(goalKey, displayName, amount);

          // Evita duplicar movimento se Gastos já registrou o mesmo aporte/resgate no mês
          const alreadyFromGastos = goal.movements.some(
            (m) =>
              m.monthKey === monthKey &&
              m.type === movType &&
              Math.abs(m.amount - amount) < 0.01,
          );

          if (!alreadyFromGastos) {
            const movId = `mov-${monthKey}-imp-${r}-${tbl.minCol}`;
            goal.movements.push({
              id: movId,
              goalId: goal.id,
              monthKey,
              date: movDate,
              type: movType,
              amount,
              description: `${movType === 'APORTE' ? 'Aporte' : movType === 'RESGATE' ? 'Resgate' : 'Pagamento'} (${monthRecord.label})`,
              paymentMethod: movType === 'APORTE' ? 'Cofrinho' : 'Pix',
            });
            goalMovementsCount++;
          }
        }
      }
    }
  }

  financeData.fixedBills = Array.from(fixedBillsByName.values());
  financeData.goals = Array.from(goalsByName.values());

  return {
    financeData,
    routineData,
    summary: {
      fileName,
      importedAt: new Date().toISOString(),
      monthsFound,
      incomesCount,
      expensesCount,
      fixedBillsCount: financeData.fixedBills.length,
      goalsCount: financeData.goals.length,
      goalMovementsCount,
      routineHabitsCount,
      routineTasksCount,
      routineBlocksCount,
      annualTabsFound,
      warnings,
    },
  };
}

/**
 * Mescla (modo 'merge') ou substitui (modo 'replace') os dados importados com o estado atual,
 * preservando lançamentos manuais, meses futuros e evitando duplicatas.
 */
export function mergeExcelImportData(
  currentFinance: FinanceYearData,
  currentRoutine: RoutineWeekData,
  imported: ExcelImportResult,
  mode: 'merge' | 'replace' = 'merge',
): { financeData: FinanceYearData; routineData: RoutineWeekData } {
  if (mode === 'replace') {
    return {
      financeData: imported.financeData,
      routineData:
        imported.summary.routineHabitsCount > 0 ||
        imported.summary.routineTasksCount > 0 ||
        imported.summary.routineBlocksCount > 0
          ? imported.routineData
          : currentRoutine,
    };
  }

  // Modo MERGE: preserva dados existentes e adiciona apenas itens novos
  let nextFinance: FinanceYearData = {
    ...currentFinance,
    fixedBills: [...currentFinance.fixedBills],
    months: { ...currentFinance.months },
    goals: currentFinance.goals.map((g) => ({ ...g, movements: [...g.movements] })),
  };

  // Mesclar Contas Fixas
  const existingBillKeys = new Set(
    nextFinance.fixedBills.map((b) => cleanHeader(b.name)),
  );
  for (const bill of imported.financeData.fixedBills) {
    if (!existingBillKeys.has(cleanHeader(bill.name))) {
      nextFinance.fixedBills.push(bill);
      existingBillKeys.add(cleanHeader(bill.name));
    }
  }

  // Mesclar Metas e Movimentações
  for (const impGoal of imported.financeData.goals) {
    const existingGoal = nextFinance.goals.find(
      (g) => cleanHeader(g.name) === cleanHeader(impGoal.name),
    );
    if (!existingGoal) {
      nextFinance.goals.push(impGoal);
    } else {
      for (const mov of impGoal.movements) {
        const dup = existingGoal.movements.some(
          (m) =>
            m.monthKey === mov.monthKey &&
            m.type === mov.type &&
            Math.abs(m.amount - mov.amount) < 0.01 &&
            m.date === mov.date,
        );
        if (!dup) {
          existingGoal.movements.push(mov);
        }
      }
    }
  }

  // Mesclar Meses (Entradas & Saídas) preservando lançamentos manuais e meses futuros
  for (const [mKey, impRecord] of Object.entries(imported.financeData.months) as [
    MonthKey,
    FinanceYearData['months'][MonthKey],
  ][]) {
    const ensured = ensureMonthRecord(nextFinance, mKey);
    nextFinance = ensured.data;
    const curRecord = nextFinance.months[mKey];

    const nextIncomes = [...curRecord.incomes];
    for (const inc of impRecord.incomes) {
      const dup = nextIncomes.some(
        (x) =>
          cleanHeader(x.description) === cleanHeader(inc.description) &&
          Math.abs(x.amount - inc.amount) < 0.01 &&
          x.date === inc.date,
      );
      if (!dup) {
        nextIncomes.push(inc);
      }
    }

    const nextExpenses = [...curRecord.expenses];
    for (const exp of impRecord.expenses) {
      const dup = nextExpenses.some(
        (x) =>
          cleanHeader(x.description) === cleanHeader(exp.description) &&
          Math.abs(x.amount - exp.amount) < 0.01 &&
          x.dueDate === exp.dueDate,
      );
      if (!dup) {
        nextExpenses.push(exp);
      }
    }

    nextFinance.months[mKey] = {
      ...curRecord,
      incomes: nextIncomes,
      expenses: nextExpenses,
    };
  }

  // Mesclar Rotina
  const nextRoutine: RoutineWeekData = {
    ...currentRoutine,
    weeklyTasks: [...currentRoutine.weeklyTasks],
    dailyTasks: [...currentRoutine.dailyTasks],
    blocks: [...currentRoutine.blocks],
  };

  for (const wt of imported.routineData.weeklyTasks) {
    if (
      !nextRoutine.weeklyTasks.some(
        (x) => cleanHeader(x.title) === cleanHeader(wt.title),
      )
    ) {
      nextRoutine.weeklyTasks.push(wt);
    }
  }

  for (const dh of imported.routineData.dailyTasks) {
    if (
      !nextRoutine.dailyTasks.some(
        (x) => cleanHeader(x.title) === cleanHeader(dh.title),
      )
    ) {
      nextRoutine.dailyTasks.push({
        ...dh,
        order: nextRoutine.dailyTasks.length + 1,
      });
    }
  }

  for (const blk of imported.routineData.blocks) {
    if (
      !nextRoutine.blocks.some(
        (x) => x.day === blk.day && x.startTime === blk.startTime,
      )
    ) {
      nextRoutine.blocks.push(blk);
    }
  }

  return { financeData: nextFinance, routineData: nextRoutine };
}
