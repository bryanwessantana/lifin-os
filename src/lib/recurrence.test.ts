import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calculatePaymentMethodBreakdown } from './calculations';
import { createEmptyFinanceYearData } from './emptyState';
import { buildPlannedMonthEntries } from './months';
import { getPaymentMethodSelectValue } from './paymentMethods';
import {
  applyExpenseUpdates,
  applyRecurrenceChanges,
  planExpenseEdit,
  planForwardDelete,
  planRecurrenceStart,
  revertRecurrenceChanges,
  type RecurrenceScope,
  type TransactionUpdates,
} from './recurrence';
import { validateTransactionPatch, validateTransactionSeries } from './server/dataValidation';
import type { ExpenseItem, FinanceYearData, MonthKey } from '../types/finance';

const UUID = '11111111-1111-4111-8111-111111111111';

function makeCtx(currentMonth: MonthKey = '2027-01') {
  let n = 0;
  return { currentMonth, makeId: () => `id-${++n}` };
}

const rent: ExpenseItem = {
  id: 'rent',
  monthKey: '2027-01',
  description: 'Aluguel',
  category: 'Moradia',
  amount: 1500,
  dueDate: '2027-01-31',
  paidDate: '2027-01-31',
  paymentMethod: 'Pix',
  status: 'PAGO',
  isPlanned: false,
  isFixed: true,
  fixedBillId: 'rec-rent',
  notes: '[PM:Conta Inter] pago com atraso',
};

function withExpenses(...items: ExpenseItem[]): FinanceYearData {
  return applyRecurrenceChanges(createEmptyFinanceYearData(2027), {
    creates: items,
    updates: [],
    deletes: [],
  });
}

function startedSeries() {
  const data = withExpenses(rent);
  return applyRecurrenceChanges(data, planRecurrenceStart(data, rent, makeCtx()));
}

function inMonth(data: FinanceYearData, key: MonthKey) {
  return data.months[key]?.expenses ?? [];
}

function edit(
  data: FinanceYearData,
  before: ExpenseItem,
  updates: Partial<TransactionUpdates>,
  scope: RecurrenceScope,
) {
  const edited = applyExpenseUpdates(before, {
    amount: before.amount,
    date: before.dueDate,
    isPlanned: before.isPlanned,
    ...updates,
  });
  return planExpenseEdit(data, before, edited, scope, makeCtx());
}

describe('Recorrência de Conta Fixa', () => {
  it('projeta 12 meses pendentes mantendo categoria, valor e pagamento', () => {
    const { creates } = planRecurrenceStart(withExpenses(rent), rent, makeCtx());
    assert.equal(creates.length, 12);
    assert.equal(creates[0].dueDate, '2027-02-28');
    assert.equal(creates[1].dueDate, '2027-03-31');
    assert.equal(creates[11].monthKey, '2028-01');
    for (const exp of creates) {
      assert.equal(exp.status, 'PENDENTE');
      assert.equal(exp.paidDate, undefined);
      assert.equal(exp.category, 'Moradia');
      assert.equal(exp.amount, 1500);
      assert.equal(exp.paymentMethod, 'Pix');
      assert.equal(exp.notes, '[PM:Conta Inter]');
      assert.equal(exp.fixedBillId, 'rec-rent');
    }
  });

  it('não duplica meses que já têm a conta e adota lançamentos antigos sem grupo', () => {
    const legacy = {
      ...rent,
      id: 'legacy',
      monthKey: '2027-03' as MonthKey,
      dueDate: '2027-03-10',
      status: 'PENDENTE' as const,
      fixedBillId: undefined,
    };
    const data = withExpenses(rent, legacy);
    const changes = planRecurrenceStart(data, rent, makeCtx());
    assert.equal(changes.creates.length, 11);
    assert.deepEqual(changes.updates, [{ id: 'legacy', changes: { fixedBillId: 'rec-rent' } }]);

    const next = applyRecurrenceChanges(data, changes);
    assert.equal(planRecurrenceStart(next, rent, makeCtx()).creates.length, 0);
  });

  it('não cria pendências em meses passados e respeita o fim do parcelamento', () => {
    const old = { ...rent, monthKey: '2026-10' as MonthKey, dueDate: '2026-10-05' };
    const past = planRecurrenceStart(withExpenses(old), old, makeCtx('2027-01'));
    assert.equal(past.creates[0].monthKey, '2027-01');

    const parcel = { ...rent, installment: { current: 4, total: 6 } };
    const { creates } = planRecurrenceStart(withExpenses(parcel), parcel, makeCtx());
    assert.deepEqual(creates.map((e) => e.installment?.current), [5, 6]);
  });

  it('projeta ao marcar um lançamento existente como fixo, sem perguntar escopo', () => {
    const variable = { ...rent, isFixed: false, fixedBillId: undefined };
    const { after, changes } = edit(withExpenses(variable), variable, { isFixed: true }, 'single');
    assert.match(after.fixedBillId ?? '', /^rec-/);
    assert.equal(changes.creates.length, 12);
    assert.ok(changes.creates.every((e) => e.fixedBillId === after.fixedBillId));
  });

  it('"Apenas este mês" não toca na série', () => {
    const { changes } = edit(startedSeries(), rent, { amount: 1 }, 'single');
    assert.deepEqual(changes, { creates: [], updates: [], deletes: [] });
  });

  it('"Este e os próximos" propaga só o que mudou e preserva os já pagos', () => {
    let data = startedSeries();
    const [feb] = inMonth(data, '2027-02');
    const [mar] = inMonth(data, '2027-03');
    data = applyRecurrenceChanges(data, {
      creates: [],
      updates: [
        { id: feb.id, changes: { status: 'PAGO' } },
        { id: mar.id, changes: { amount: 1700 } },
      ],
      deletes: [],
    });
    const { changes } = edit(
      data,
      rent,
      { paymentMethod: 'Débito', notes: '', date: '2027-01-10', description: 'Aluguel novo' },
      'forward',
    );
    assert.equal(changes.creates.length, 0);
    const next = applyRecurrenceChanges(data, changes);
    assert.equal(inMonth(next, '2027-02')[0].paymentMethod, 'Pix');
    const march = inMonth(next, '2027-03')[0];
    assert.equal(march.paymentMethod, 'Débito');
    assert.equal(march.notes, undefined);
    assert.equal(march.amount, 1700);
    assert.equal(march.dueDate, '2027-03-10');
    assert.equal(march.description, 'Aluguel novo');
  });

  it('não recria um mês excluído com "Apenas este mês"', () => {
    let data = startedSeries();
    const [mar] = inMonth(data, '2027-03');
    data = applyRecurrenceChanges(data, { creates: [], updates: [], deletes: [mar.id] });
    assert.equal(edit(data, rent, { amount: 1600 }, 'forward').changes.creates.length, 0);
  });

  it('excluir ou desmarcar "este e os próximos" remove só as pendentes futuras', () => {
    let data = startedSeries();
    const [feb] = inMonth(data, '2027-02');
    data = applyRecurrenceChanges(data, {
      creates: [],
      updates: [{ id: feb.id, changes: { status: 'PAGO' } }],
      deletes: [],
    });
    const removal = planForwardDelete(data, rent);
    assert.equal(removal.deletes.length, 11);
    assert.ok(!removal.deletes.includes(feb.id));
    assert.deepEqual(edit(data, rent, { isFixed: false }, 'forward').changes, removal);

    const reverted = revertRecurrenceChanges(applyRecurrenceChanges(data, removal), removal, data);
    assert.deepEqual(reverted.months, data.months);
  });

  it('não mistura contas diferentes que receberam o mesmo id em importações distintas', () => {
    const imported = { ...rent, fixedBillId: 'fb-imp-1' };
    const other = {
      ...rent,
      id: 'net',
      description: 'Internet',
      monthKey: '2027-02' as MonthKey,
      dueDate: '2027-02-10',
      status: 'PENDENTE' as const,
      fixedBillId: 'fb-imp-1',
    };
    assert.deepEqual(planForwardDelete(withExpenses(imported, other), imported).deletes, []);
  });

  it('planejar mês não duplica contas já projetadas', () => {
    const data = startedSeries();
    const options = { mode: 'copy-recurring', idSeed: 't' } as const;
    assert.equal(buildPlannedMonthEntries(data, '2027-02', options).expenses.length, 0);
    assert.equal(
      buildPlannedMonthEntries(data, '2027-02', { ...options, replaceExisting: true }).expenses
        .length,
      1,
    );
  });
});

describe('Edição da forma de pagamento', () => {
  it('recalcula o resumo de Meios de Pagamento', () => {
    const edited = applyExpenseUpdates(rent, {
      amount: rent.amount,
      date: rent.dueDate,
      isPlanned: true,
      paymentMethod: 'Crédito',
    });
    const slice = (exp: ExpenseItem) =>
      calculatePaymentMethodBreakdown([exp]).find((s) => s.id === 'credito')?.amount;
    assert.equal(slice(rent), 0);
    assert.equal(slice(edited), 1500);
  });

  it('seleciona a forma atual, inclusive personalizada fora das preferências', () => {
    const customs = [{ id: 'pm-1', name: 'Conta Inter', category: 'Pix' as const }];
    assert.equal(getPaymentMethodSelectValue('Boleto', undefined), 'std:Boleto');
    assert.equal(getPaymentMethodSelectValue('Pix', rent.notes, customs), 'custom:pm-1');
    assert.equal(getPaymentMethodSelectValue('Pix', rent.notes), 'current');
  });

  it('valida forma de pagamento e grupo de recorrência no PATCH', () => {
    const ok = validateTransactionPatch({ id: UUID, paymentMethod: 'VR', fixedBillKey: 'rec-1' });
    assert.ok(ok.ok && ok.data.updates.paymentMethod === 'VR');
    assert.ok(ok.ok && ok.data.updates.fixedBillKey === 'rec-1');
    assert.equal(validateTransactionPatch({ id: UUID, paymentMethod: 'Cheque' }).ok, false);
  });

  it('valida o lote de ocorrências futuras', () => {
    const create = {
      id: UUID,
      kind: 'EXPENSE',
      monthKey: '2027-02',
      description: 'Aluguel',
      category: 'Moradia',
      amount: 1500,
      transactionDate: '2027-02-28',
      paymentMethod: 'Pix',
      status: 'PENDENTE',
      isPlanned: true,
      isFixed: true,
      fixedBillKey: 'rec-rent',
    };
    assert.equal(validateTransactionSeries({ creates: [create], deletes: [UUID] }).ok, true);
    assert.equal(validateTransactionSeries({ creates: [{ ...create, status: 'PAGO' }] }).ok, false);
    assert.equal(
      validateTransactionSeries({ creates: [{ ...create, fixedBillKey: null }] }).ok,
      false,
    );
    assert.equal(validateTransactionSeries({ updates: [{ id: UUID, status: 'PAGO' }] }).ok, false);
    assert.equal(validateTransactionSeries({ deletes: ['x'] }).ok, false);
    assert.equal(validateTransactionSeries({}).ok, false);
  });
});
