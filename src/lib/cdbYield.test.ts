import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_CDI_ANNUAL_RATE,
  calculateCdbMonthlyYield,
} from './cdbYield';
import {
  formatTrainingDetails,
  parseTrainingDetails,
} from './trainingDetails';

test('calculateCdbMonthlyYield calcula juros compostos mensais e desconto de IR regressivo corretamente', () => {
  // 100% do CDI a 10.65% a.a. com IR de 22.5% sobre R$ 10.000,00
  const result = calculateCdbMonthlyYield({
    principal: 10000,
    cdiPercent: 100,
    cdiAnnualRate: DEFAULT_CDI_ANNUAL_RATE,
    irRatePercent: 22.5,
    targetAmount: 15000,
  });

  const expectedMonthlyGrossRate = Math.pow(1 + 0.1065, 1 / 12) - 1;
  assert.ok(Math.abs(result.monthlyGrossRate - expectedMonthlyGrossRate) < 1e-10);

  const expectedGross = Math.round(10000 * expectedMonthlyGrossRate * 100) / 100;
  const expectedIr = Math.round(expectedGross * 0.225 * 100) / 100;
  const expectedNet = Math.round((expectedGross - expectedIr) * 100) / 100;

  assert.equal(result.grossMonthlyYield, expectedGross);
  assert.equal(result.irDiscount, expectedIr);
  assert.equal(result.netMonthlyYield, expectedNet);
  assert.equal(result.projectedBalanceNextMonth, Math.round((10000 + expectedNet) * 100) / 100);
  assert.equal(
    result.remainingAfterNextMonthYield,
    Math.round((15000 - result.projectedBalanceNextMonth) * 100) / 100,
  );
  assert.ok(result.projectedMonthsToTarget !== null && result.projectedMonthsToTarget > 0);
});

test('calculateCdbMonthlyYield diferencia % do CDI (100% vs 110%) e alíquotas de IR (22.5% -> 15%)', () => {
  const cdb100Ir225 = calculateCdbMonthlyYield({
    principal: 20000,
    cdiPercent: 100,
    cdiAnnualRate: 11.15,
    irRatePercent: 22.5,
  });
  const cdb100Ir15 = calculateCdbMonthlyYield({
    principal: 20000,
    cdiPercent: 100,
    cdiAnnualRate: 11.15,
    irRatePercent: 15,
  });
  const cdb110Ir15 = calculateCdbMonthlyYield({
    principal: 20000,
    cdiPercent: 110,
    cdiAnnualRate: 11.15,
    irRatePercent: 15,
  });

  assert.ok(cdb100Ir15.netMonthlyYield > cdb100Ir225.netMonthlyYield);
  assert.ok(cdb110Ir15.netMonthlyYield > cdb100Ir15.netMonthlyYield);
});

test('calculateCdbMonthlyYield lida com saldo zero e meta já atingida sem NaN', () => {
  const zeroRes = calculateCdbMonthlyYield({
    principal: 0,
    cdiPercent: 100,
    cdiAnnualRate: 10.65,
    irRatePercent: 20,
    targetAmount: 5000,
  });
  assert.equal(zeroRes.grossMonthlyYield, 0);
  assert.equal(zeroRes.netMonthlyYield, 0);
  assert.equal(zeroRes.remainingAfterNextMonthYield, 5000);
  assert.equal(zeroRes.projectedMonthsToTarget, null);

  const metRes = calculateCdbMonthlyYield({
    principal: 10000,
    cdiPercent: 102,
    cdiAnnualRate: 10.65,
    irRatePercent: 17.5,
    targetAmount: 8000,
  });
  assert.equal(metRes.remainingAfterNextMonthYield, 0);
  assert.equal(metRes.projectedMonthsToTarget, 0);
});

test('formatTrainingDetails e parseTrainingDetails fazem roundtrip de séries, reps, tempo, carga e notas', () => {
  const formatted = formatTrainingDetails({
    sets: '4',
    reps: '10-12',
    weightKg: '60',
    duration: '45 min',
    notes: 'Descanso 60s',
  });
  assert.equal(formatted, '4x10-12 · 60 kg · 45 min · Descanso 60s');

  const parsed = parseTrainingDetails(formatted);
  assert.deepEqual(parsed, {
    sets: '4',
    reps: '10-12',
    weightKg: '60',
    duration: '45 min',
    notes: 'Descanso 60s',
  });
});

test('parseTrainingDetails mantém compatibilidade com detalhes em texto livre', () => {
  const parsed = parseTrainingDetails('Treino funcional completo');
  assert.equal(parsed.sets, '');
  assert.equal(parsed.reps, '');
  assert.equal(parsed.weightKg, '');
  assert.equal(parsed.duration, '');
  assert.equal(parsed.notes, 'Treino funcional completo');
});
