import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import ExcelJS from 'exceljs';
import {
  calculateGoalsMonthAndTotal,
  calculateMonthlySummary,
} from './calculations';
import {
  MAX_IMPORT_FILE_BYTES,
  normalizeExcelAmount,
  normalizeExcelDate,
  parseFinanceWorkbook,
} from './excelImporter';

function appendSheetFromAoa(
  wb: ExcelJS.Workbook,
  name: string,
  rows: unknown[][],
) {
  const ws = wb.addWorksheet(name);
  for (const row of rows) {
    ws.addRow(row);
  }
}

describe('Excel normalizers', () => {
  it('normalizes Excel serial numbers, BR dates, ISO dates, and empty fallbacks', () => {
    // 46023 -> 2026-01-01
    assert.equal(normalizeExcelDate(46023, '2026-01'), '2026-01-01');
    assert.equal(normalizeExcelDate('15/03/2026', '2026-03'), '2026-03-15');
    assert.equal(normalizeExcelDate('2026-04-10', '2026-04'), '2026-04-10');
    assert.equal(normalizeExcelDate('-', '2026-05'), '2026-05-01');
    assert.equal(normalizeExcelDate('', '2026-06'), '2026-06-01');
  });

  it('normalizes Brazilian currency strings, numbers, dashes, and formula errors', () => {
    assert.equal(normalizeExcelAmount('R$ 1.250,50'), 1250.5);
    assert.equal(normalizeExcelAmount('4200,75'), 4200.75);
    assert.equal(normalizeExcelAmount(350), 350);
    assert.equal(normalizeExcelAmount('-'), 0);
    assert.equal(normalizeExcelAmount('#REF!'), 0);
    assert.equal(normalizeExcelAmount(''), 0);
  });
});

describe('Finance workbook parser', () => {
  it('avoids Contas Fixas duplication and links goal items in December-like tab', async () => {
    const wb = new ExcelJS.Workbook();

    // Aba Dez com Entradas, Gastos, Contas Fixas (checklist) e Reservas & Investimentos
    const dezRows = [
      [
        'NOME',
        'VALOR',
        'DATA',
        '',
        'CATEGORIA',
        'PAGAMENTO',
        'DATA',
        'VALOR',
        'PAGO',
        '',
        'NOME',
        'PLANEJADO',
        'VALOR',
        'DATA',
        '',
        'NOME',
        'TIPO',
        'VALOR',
        'DATA',
      ],
      [
        'Salário',
        4947.6,
        '05/12/2026',
        '',
        'Dízimo',
        'Pix',
        '05/12/2026',
        420,
        'SIM',
        '',
        'Dízimo',
        'SIM',
        420,
        '05/12/2026',
        '',
        'Reserva de Emergência',
        'Aporte',
        600,
        '06/12/2026',
      ],
      [
        '13º Salário',
        1800,
        '18/12/2026',
        '',
        'Alimentação',
        'VR',
        '10/12/2026',
        3697.6,
        'SIM',
        '',
        'BYU-Pathway',
        'SIM',
        310,
        '10/12/2026',
        '',
        'Meta Cumorah',
        'Aporte',
        300,
        '12/12/2026',
      ],
      [
        'TOTAL',
        6747.6,
        '',
        '',
        'BYU-Pathway',
        'Crédito',
        '10/12/2026',
        310,
        'NÃO',
        '',
        '',
        '',
        0,
        '',
        '',
        '',
        '',
        0,
        '',
      ],
      [
        '',
        0,
        '-',
        '',
        'Reserva de Emergência',
        'Cofrinho',
        '06/12/2026',
        600,
        'SIM',
        '',
        '',
        '',
        0,
        '',
        '',
        '',
        '',
        0,
        '',
      ],
      [
        '',
        0,
        '-',
        '',
        'CDB',
        'Pix',
        '15/12/2026',
        400,
        'SIM',
        '',
        '',
        '',
        0,
        '',
        '',
        '',
        '',
        0,
        '',
      ],
      [
        '',
        0,
        '-',
        '',
        'Previdência Social',
        'Débito',
        '20/12/2026',
        250,
        'SIM',
        '',
        '',
        '',
        0,
        '',
        '',
        '',
        '',
        0,
        '',
      ],
      [
        '',
        0,
        '',
        '',
        'TOTAL',
        '',
        '',
        5677.6,
        '',
        '',
        '',
        '',
        0,
        '',
        '',
        '',
        '',
        0,
        '',
      ],
    ];
    appendSheetFromAoa(wb, 'Dez', dezRows);

    // Aba Routine com Daily Tasks deslocadas para coluna 2 e horário numérico do Excel (5/24 = 05:00)
    const routineRows = [
      ['', 'Daily Tasks', 'M', 'T', 'W', 'T', 'F', 'S', 'S'],
      ['', 'Escrituras', 'X', 'X', 'X', 'X', 'X', 'X', 'X'],
      ['', 'Água 3L', 'X', 'X', '', 'X', '', '', ''],
      [],
      ['', 'Weekly Tasks', 'Feito'],
      ['', 'Estudar Next.js', 'SIM'],
      ['', 'Treino Push/Pull/Legs', 'NÃO'],
      [],
      [5 / 24, 'Acordar & Mobilidade', 'Acordar', 'Acordar', 'Acordar', 'Acordar', 'Acordar', 'Descanso', 'Descanso'],
    ];
    appendSheetFromAoa(wb, 'Routine', routineRows);

    const out = (await wb.xlsx.writeBuffer()) as ArrayBuffer;
    const result = await parseFinanceWorkbook(out, 'Finanças - Bryan.xlsx');

    assert.deepEqual(result.summary.monthsFound, ['2026-12']);
    assert.equal(result.summary.incomesCount, 2);

    // Entradas = 6747.60, Saídas = 5677.60, Sobra = 1070.00 (linhas TOTAL ignoradas!)
    const dez = result.financeData.months['2026-12'];
    const dezSummary = calculateMonthlySummary(dez);
    assert.equal(dez.expenses.length, 6);
    assert.equal(dezSummary.totalIncomes, 6747.6);
    assert.equal(dezSummary.totalExpenses, 5677.6);
    assert.equal(dezSummary.surplus, 1070);

    // Dízimo e BYU devem estar marcados como isFixed = true a partir do checklist de Contas Fixas
    const dizimo = dez.expenses.find((e) => e.description === 'Dízimo');
    const byu = dez.expenses.find((e) => e.description === 'BYU-Pathway');
    assert.equal(dizimo?.isFixed, true);
    assert.equal(byu?.isFixed, true);
    assert.equal(byu?.status, 'PENDENTE');

    // Metas: Reserva de Emergência (600, sem duplicar com Gastos), CDB (400), Previdência Social (250), Meta Cumorah (300)
    const goalsSummary = calculateGoalsMonthAndTotal(
      result.financeData.goals,
      '2026-12',
    );
    assert.equal(result.financeData.goals.length, 4);
    assert.equal(goalsSummary.reservedInMonth, 1550);
    assert.equal(goalsSummary.totalAccumulated, 1550);

    assert.equal(result.routineData.dailyTasks.length, 2);
    assert.equal(result.routineData.weeklyTasks.length, 2);
    assert.equal(result.routineData.blocks.length, 7);
    assert.equal(result.routineData.blocks[0].startTime, '05:00');
  });

  it('falls back safely when Routine or annual tabs are missing', async () => {
    const wb = new ExcelJS.Workbook();
    const fevRows = [
      ['NOME', 'VALOR', 'DATA'],
      ['Freela', 900, '15/02/2026'],
    ];
    appendSheetFromAoa(wb, 'Fev', fevRows);

    const out = (await wb.xlsx.writeBuffer()) as ArrayBuffer;
    const result = await parseFinanceWorkbook(out, 'Parcial.xlsx');

    assert.deepEqual(result.summary.monthsFound, ['2026-02']);
    assert.equal(result.summary.incomesCount, 1);
    assert.equal(result.routineData.dailyTasks.length, 0);
    assert.equal(result.routineData.weeklyTasks.length, 0);
  });

  it('rejects files larger than MAX_IMPORT_FILE_BYTES (10 MB)', async () => {
    const oversized = new ArrayBuffer(MAX_IMPORT_FILE_BYTES + 1);
    await assert.rejects(
      () => parseFinanceWorkbook(oversized, 'grande.xlsx'),
      /10 MB/,
    );
  });
});
