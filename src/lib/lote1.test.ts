import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ensureMonthRecord,
  getCurrentMonthKey,
  getCurrentWeekStartDate,
  getTodayInTimezone,
  isValidIsoDate,
} from './dateUtils';
import { createEmptyFinanceYearData, createEmptyRoutineWeekData } from './emptyState';
import {
  mergeExcelImportData,
  normalizeExcelDate,
  normalizeExcelSignedAmount,
  type ExcelImportResult,
} from './excelImporter';
import {
  getNamespaceFromSession,
  loadFinanceData,
  saveFinanceData,
} from './storage';

function createMemoryStorage(throwQuotaOnSet = false): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      if (throwQuotaOnSet) {
        const err = new Error('Quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      }
      map.set(key, value);
    },
  };
}

describe('Date utilities & 2027+ rollover', () => {
  it('computes today, current month, and Monday week start in timezone', () => {
    // 2027-01-03 15:00 UTC is Sunday in America/Sao_Paulo -> Monday is 2026-12-28
    const sundayJan3 = new Date('2027-01-03T15:00:00Z');
    assert.equal(getTodayInTimezone('America/Sao_Paulo', sundayJan3), '2027-01-03');
    assert.equal(getCurrentMonthKey('America/Sao_Paulo', sundayJan3), '2027-01');
    assert.equal(
      getCurrentWeekStartDate('America/Sao_Paulo', sundayJan3),
      '2026-12-28',
    );

    // Invalid timezone falls back safely without throwing
    assert.equal(getTodayInTimezone('Invalid/Zone', sundayJan3), '2027-01-03');
  });

  it('validates real calendar dates and ensures future month records', () => {
    assert.equal(isValidIsoDate('2026-02-28'), true);
    assert.equal(isValidIsoDate('2026-02-31'), false);
    assert.equal(isValidIsoDate('2026-04-31'), false);
    assert.equal(isValidIsoDate('2028-02-29'), true);

    const base = createEmptyFinanceYearData(2026);
    assert.equal(base.months['2027-01'], undefined);
    const { data, record } = ensureMonthRecord(base, '2027-01');
    assert.equal(record.label, 'Janeiro 2027');
    assert.ok(data.months['2027-01']);
  });
});

describe('Excel importer Lote 1 fixes', () => {
  it('parses pt-BR thousands without comma and negative refunds', () => {
    assert.equal(normalizeExcelSignedAmount('1.250'), 1250);
    assert.equal(normalizeExcelSignedAmount('R$ 12.500'), 12500);
    assert.equal(normalizeExcelSignedAmount('(150,00)'), -150);
    assert.equal(normalizeExcelSignedAmount('-250.50'), -250.5);
  });

  it('rejects invalid calendar dates like 31/02 and supports 1904 date system', () => {
    assert.equal(normalizeExcelDate('31/02', '2026-02'), '2026-02-01');
    assert.equal(normalizeExcelDate('31/04/2026', '2026-04'), '2026-04-01');
    // 1904-01-01 + 1462 days = 1908-01-02
    const date1904 = normalizeExcelDate(1462, '2026-01', true);
    assert.equal(isValidIsoDate(date1904), true);
  });

  it('merges imported data without wiping manual entries or future months', () => {
    let existingFin = createEmptyFinanceYearData(2026);
    existingFin = ensureMonthRecord(existingFin, '2027-01').data;
    existingFin.months['2027-01'].incomes.push({
      id: 'manual-2027',
      monthKey: '2027-01',
      description: 'Salário Jan 2027',
      category: 'Salário',
      amount: 5000,
      date: '2027-01-05',
      paymentMethod: 'Pix',
      status: 'PAGO',
      isPlanned: true,
    });

    const existingRout = createEmptyRoutineWeekData();
    const importedFin = createEmptyFinanceYearData(2026);
    importedFin.months['2026-12'].expenses.push({
      id: 'imp-1',
      monthKey: '2026-12',
      description: 'Mercado',
      category: 'Alimentação',
      amount: 300,
      dueDate: '2026-12-05',
      paymentMethod: 'VR',
      status: 'PAGO',
      isPlanned: true,
      isFixed: false,
    });

    const imported: ExcelImportResult = {
      financeData: importedFin,
      routineData: createEmptyRoutineWeekData(),
      summary: {
        fileName: 'teste.xlsx',
        importedAt: '2026-12-07T12:00:00Z',
        monthsFound: ['2026-12'],
        incomesCount: 0,
        expensesCount: 1,
        fixedBillsCount: 0,
        goalsCount: 0,
        goalMovementsCount: 0,
        routineHabitsCount: 0,
        routineTasksCount: 0,
        routineBlocksCount: 0,
        annualTabsFound: [],
        warnings: [],
      },
    };

    const merged = mergeExcelImportData(existingFin, existingRout, imported, 'merge');
    assert.equal(merged.financeData.months['2027-01'].incomes.length, 1);
    assert.equal(merged.financeData.months['2026-12'].expenses.length, 1);

    // Re-importing same data in merge mode must not duplicate Mercado
    const mergedTwice = mergeExcelImportData(
      merged.financeData,
      merged.routineData,
      imported,
      'merge',
    );
    assert.equal(mergedTwice.financeData.months['2026-12'].expenses.length, 1);
  });
});

describe('Resilient namespaced storage', () => {
  it('isolates data by account namespace, handles corrupted JSON, and reports quota errors', () => {
    const store = createMemoryStorage(false);
    const nsAlice = getNamespaceFromSession({
      mode: 'oauth',
      email: 'Alice@Example.com',
      isAuthenticated: true,
    });
    const nsDemo = getNamespaceFromSession({
      mode: 'demo',
      email: 'demo@lifin.local',
      isAuthenticated: true,
    });

    assert.equal(nsAlice, 'alice@example.com');
    assert.equal(nsDemo, 'demo');

    const aliceFin = createEmptyFinanceYearData(2026);
    aliceFin.months['2026-12'].incomes.push({
      id: 'a1',
      monthKey: '2026-12',
      description: 'Receita Alice',
      category: 'Salário',
      amount: 7000,
      date: '2026-12-05',
      paymentMethod: 'Pix',
      status: 'PAGO',
      isPlanned: true,
    });
    assert.equal(saveFinanceData(aliceFin, nsAlice, store).ok, true);

    // Demo namespace remains isolated and empty
    assert.equal(loadFinanceData(nsDemo, 2026, store).months['2026-12'].incomes.length, 0);
    assert.equal(loadFinanceData(nsAlice, 2026, store).months['2026-12'].incomes.length, 1);

    // Corrupted JSON falls back safely
    store.setItem(`lifin-os:v2:ns:${nsDemo}:finance`, '{corrupted_json');
    assert.equal(loadFinanceData(nsDemo, 2026, store).year, 2026);

    // QuotaExceededError returns ok: false with clear error message
    const fullStore = createMemoryStorage(true);
    const writeRes = saveFinanceData(aliceFin, nsAlice, fullStore);
    assert.equal(writeRes.ok, false);
    assert.ok(writeRes.error?.includes('Armazenamento local cheio'));
  });
});
