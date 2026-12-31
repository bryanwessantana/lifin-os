import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CHAT_SYSTEM_PROMPT,
  buildCompactChatContext,
  buildLocalChatFallback,
  parseAssistantChatResponse,
} from './assistantChat';
import { createEmptyFinanceYearData, createEmptyRoutineWeekData } from './emptyState';
import {
  encodeForecastNote,
  extractForecast,
  getPlanningValue,
  resolvePlanning,
} from './forecast';
import { extractMonthPeriod, formatMonthPeriod } from './monthPeriods';
import { createEmptyMonthRecord } from './months';
import { encodeCustomPaymentNote, extractCustomPaymentName } from './paymentMethods';
import { planForwardUpdate, planRecurrenceStart } from './recurrence';
import {
  dropWrongTotals,
  expandOccurrences,
  findForeignAmounts,
  parseMoney,
  summarizeProposals,
  type CreateTransactionAction,
} from './transactionProposals';
import { DEFAULT_PERFORMANCE_PREFS } from '../types/performance';
import type { ExpenseItem, FinanceYearData } from '../types/finance';

const TODAY = '2026-12-31';

function tx(extra: Partial<CreateTransactionAction> = {}): CreateTransactionAction {
  return {
    type: 'create_transaction',
    kind: 'EXPENSE',
    description: 'Academia',
    category: 'Saúde e Academia',
    amount: 500,
    date: '2027-01-01',
    paymentMethod: 'Pix',
    status: 'PENDENTE',
    isPlanned: true,
    isFixed: false,
    ...extra,
  };
}

const parse = (actions: unknown[], userMessage: string, extra: Record<string, unknown> = {}) =>
  parseAssistantChatResponse(
    { reply: 'Ok.', actions, ...extra },
    { todayIso: TODAY, userMessage },
  );

describe('Período de meses em texto', () => {
  const period = (text: string, today = TODAY) => {
    const found = extractMonthPeriod(text, today);
    return found && `${found.start}:${found.end}`;
  };

  it('reconhece os formatos comuns', () => {
    for (const text of [
      'gastos de Jan–Abr/2027',
      'jan-abr/27',
      'de janeiro a abril de 2027',
      'Jan/2027 a Abr/2027',
      'entre janeiro e abril de 2027',
      '01/2027 até 04/2027',
      'from January to April 2027',
      'academia 500 por mês de jan a abr',
    ]) {
      assert.equal(period(text), '2027-01:2027-04', text);
    }
    assert.equal(period('nov/2026 a fev/2027'), '2026-11:2027-02');
    assert.equal(period('nov a fev'), '2026-11:2027-02');
    assert.equal(period('previsto para agosto de 2027'), '2027-08:2027-08');
  });

  it('usa o período passado quando o texto fala do que já aconteceu', () => {
    assert.equal(period('quanto gastei de jan a abr?'), '2026-01:2026-04');
  });

  it('não confunde valores, datas completas ou vários períodos', () => {
    assert.equal(period('jan a abr 50 reais'), '2027-01:2027-04');
    assert.equal(period('de 01/01/2027 a 30/04/2027'), null);
    assert.equal(period('prova em 15 de março de 2027'), null);
    assert.equal(period('jan a mar/2027 e mai a jul/2027'), null);
  });

  it('formata o período nos dois idiomas', () => {
    assert.equal(formatMonthPeriod({ start: '2027-01', end: '2027-04' }), 'Jan–Abr/2027');
    assert.equal(formatMonthPeriod({ start: '2027-01', end: '2027-04' }, 'en'), 'Jan–Apr/2027');
    assert.equal(formatMonthPeriod({ start: '2026-11', end: '2027-02' }), 'Nov/2026–Fev/2027');
  });
});

describe('Lançamentos mensais do assistente', () => {
  it('gera um lançamento por mês e ajusta o dia em meses curtos', () => {
    const items = expandOccurrences(tx({ date: '2027-01-31', repeatUntil: '2027-04' }), TODAY);
    assert.deepEqual(items.map((i) => i.date), [
      '2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30',
    ]);
    assert.ok(items.every((i) => i.status === 'PENDENTE'));
  });

  it('só os meses futuros de uma série já iniciada ficam pendentes', () => {
    const items = expandOccurrences(
      tx({ date: '2026-12-10', repeatUntil: '2027-02', status: 'PAGO' }),
      TODAY,
    );
    assert.deepEqual(items.map((i) => i.status), ['PAGO', 'PENDENTE', 'PENDENTE']);
  });

  it('aceita repeatUntil, limita a série e não a mistura com Conta Fixa', () => {
    const [{ action, title }] = parse(
      [{ ...tx({ isFixed: true }), repeatUntil: '2027-04' }],
      'academia 500 por mês Jan–Abr/2027',
    ).actions;
    assert.ok(action.type === 'create_transaction');
    assert.equal(action.repeatUntil, '2027-04');
    assert.equal(action.isFixed, false);
    assert.match(title, /4x .*500,00 · Jan–Abr\/2027/);

    const long = parse([{ ...tx(), repeatUntil: '2040-01' }], 'academia').actions[0].action;
    assert.ok(long.type === 'create_transaction');
    assert.equal(expandOccurrences(long, TODAY).length, 24);
    const past = parse([{ ...tx(), repeatUntil: '2026-10' }], 'academia').actions[0].action;
    assert.ok(past.type === 'create_transaction' && past.repeatUntil === undefined);
  });

  it('desfaz a consolidação de quatro meses em um único lançamento', () => {
    const message = 'Academia R$ 500 por mês de Jan–Abr/2027';
    for (const amount of [2000, 500]) {
      const [{ action }] = parse([tx({ amount })], message).actions;
      assert.ok(action.type === 'create_transaction');
      assert.equal(action.amount, 500);
      assert.equal(action.date, '2027-01-01');
      assert.equal(action.repeatUntil, '2027-04');
    }
  });

  it('não repete valores únicos nem meses que o modelo já separou', () => {
    const once = parse([tx({ amount: 800 })], 'IPVA 800 e academia 500/mês Jan–Abr/2027');
    const [{ action }] = once.actions;
    assert.ok(action.type === 'create_transaction' && action.repeatUntil === undefined);

    const split = parse(
      [tx(), tx({ date: '2027-02-01' })],
      'academia 500 por mês Jan–Abr/2027',
    );
    assert.equal(split.actions.length, 2);
    assert.ok(
      split.actions.every(
        (a) => a.action.type === 'create_transaction' && a.action.repeatUntil === undefined,
      ),
    );
  });

  it('o motor local também gera a série', () => {
    const ctx = buildCompactChatContext({
      finance: createEmptyFinanceYearData(2026),
      routine: createEmptyRoutineWeekData(),
      performancePrefs: DEFAULT_PERFORMANCE_PREFS,
      selectedMonthKey: '2026-12',
      todayIso: TODAY,
    });
    const res = buildLocalChatFallback('Lança academia 500 por mês de Jan a Abr/2027 no pix', ctx);
    const { action } = res.actions[0];
    assert.ok(action.type === 'create_transaction');
    assert.equal(action.description, 'Academia');
    assert.equal(action.amount, 500);
    assert.equal(action.repeatUntil, '2027-04');
    assert.match(res.reply, /Total em Jan–Abr\/2027: saídas R\$\s2\.000,00 \(4 lançamentos\)/);

    const usd = buildLocalChatFallback('Lança doação de USD 50 no pix', ctx);
    assert.equal(usd.actions.length, 0);
    assert.match(usd.reply, /USD 50/);
  });
});

describe('Total limitado ao período citado', () => {
  const message = 'Jan–Abr/2027: academia R$ 500 por mês. E notebook R$ 4.000 em 01/08/2027';
  const actions = [
    tx({ repeatUntil: '2027-04' }),
    tx({ description: 'Notebook', amount: 4000, date: '2027-08-01' }),
  ];

  it('não soma o lançamento de agosto em Jan–Abr', () => {
    const summary = summarizeProposals(actions, { start: '2027-01', end: '2027-04' }, TODAY);
    assert.equal(summary.expenses, 2000);
    assert.equal(summary.count, 4);
    assert.deepEqual(summary.outside.map((o) => o.description), ['Notebook']);
  });

  it('troca o total errado do modelo pelo calculado', () => {
    const { reply, period } = parse(actions, message, {
      reply: 'Preparei os itens. O total de Jan–Abr/2027 é R$ 6.000,00. Confira a prévia.',
    });
    assert.deepEqual(period, { start: '2027-01', end: '2027-04' });
    assert.doesNotMatch(reply, /6\.000/);
    assert.match(reply, /^Preparei os itens\. Confira a prévia\./);
    assert.match(reply, /Total em Jan–Abr\/2027: saídas R\$\s2\.000,00 \(4 lançamentos\)/);
    assert.match(reply, /Fora do período, não somado: Notebook \(01\/08\/2027, R\$\s4\.000,00\)/);
  });

  it('mantém totais corretos e frases sem total', () => {
    const known = new Set([2000]);
    const ok = 'Total de R$ 2.000,00 no período. O item custa R$ 99,90.\nFim.';
    assert.equal(dropWrongTotals(ok, known), ok);
    assert.equal(dropWrongTotals('Total de R$ 2.500,00.', known), '');
  });

  it('conta as projeções de Conta Fixa dentro do período', () => {
    const summary = summarizeProposals(
      [tx({ isFixed: true })],
      { start: '2027-01', end: '2027-04' },
      TODAY,
    );
    assert.equal(summary.expenses, 2000);
    assert.equal(summary.outside.length, 0);
  });

  it('envia ao modelo os totais já salvos do período citado', () => {
    const finance: FinanceYearData = createEmptyFinanceYearData(2027);
    const expense = (monthKey: '2027-02' | '2027-08', amount: number, notes?: string): ExpenseItem => ({
      id: `e-${monthKey}`, monthKey, description: 'Item', category: 'Outros', amount,
      dueDate: `${monthKey}-01`, paymentMethod: 'Pix', status: 'PENDENTE',
      isPlanned: true, isFixed: false, notes,
    });
    finance.months['2027-02'] = {
      ...createEmptyMonthRecord('2027-02'),
      expenses: [expense('2027-02', 300, '[FC:STANDBY]')],
    };
    finance.months['2027-08'] = {
      ...createEmptyMonthRecord('2027-08'),
      expenses: [expense('2027-08', 4000)],
    };
    const ctx = buildCompactChatContext({
      finance,
      routine: createEmptyRoutineWeekData(),
      performancePrefs: DEFAULT_PERFORMANCE_PREFS,
      selectedMonthKey: '2026-12',
      todayIso: TODAY,
      userMessage: 'Quanto tenho previsto em Jan–Abr/2027?',
    });
    assert.equal(ctx.finance.periodSummary?.totalExpenses, 300);
    assert.equal(ctx.finance.periodSummary?.standbyExpenses, 300);
    const local = buildLocalChatFallback('Quanto tenho previsto em Jan–Abr/2027?', ctx);
    assert.match(local.reply, /Jan–Abr\/2027.*R\$\s300,00 em saídas/);

    // O total salvo aparece mesmo que o modelo leia o contexto errado
    const ai = parseAssistantChatResponse(
      { reply: 'Você tem R$ 120 previstos.', actions: [] },
      { todayIso: TODAY, userMessage: 'Quanto tenho previsto em Jan–Abr/2027?', context: ctx },
    );
    assert.match(ai.reply, /Registrado em Jan–Abr\/2027: .*saídas R\$\s300,00/);
  });
});

describe('Itens sem valor em BRL', () => {
  it('não lança dólar como real e lista o item', () => {
    const res = parse(
      [tx({ description: 'Doação', amount: 50 }), tx()],
      'Doação de USD 50 e academia R$ 500',
    );
    assert.deepEqual(
      res.actions.map((a) => a.action.type === 'create_transaction' && a.action.description),
      ['Academia'],
    );
    assert.match(res.reply, /Não virou lançamento financeiro:\n• Doação \(USD 50\)/);
  });

  it('avisa quando o modelo ignora o valor estrangeiro ou não informa valor', () => {
    const ignored = parse([tx()], 'Doação de US$ 50 e academia R$ 500');
    assert.match(ignored.reply, /• USD 50:/);
    const noAmount = parse(
      [{ ...tx({ description: 'Reserva de salário' }), amount: null }],
      'reservar parte do salário',
    );
    assert.deepEqual(noAmount.unconverted?.map((u) => u.item), ['Reserva de salário']);
  });

  it('usa a lista do modelo sem repetir itens', () => {
    const res = parse([tx()], 'Doação de USD 50, revisar assinaturas e academia R$ 500', {
      unconverted: [
        { item: 'Doação (USD 50)', reason: 'moeda estrangeira' },
        { item: 'Revisar assinaturas', reason: 'sem valor' },
      ],
    });
    assert.equal(res.unconverted?.length, 2);
  });

  it('respeita a conversão informada pelo usuário', () => {
    assert.deepEqual(findForeignAmounts('doação USD 50 (R$ 280)'), []);
    assert.deepEqual(findForeignAmounts('USD 50 com câmbio 5,60'), []);
    assert.deepEqual(findForeignAmounts('R$ 50 e 1.200,50 euros'), [{ code: 'EUR', amount: 1200.5 }]);
    assert.equal(parseMoney('1.200'), 1200);
    assert.equal(parseMoney('1,200.50'), 1200.5);
  });
});

describe('Estimativa e Standby', () => {
  it('convive com a forma de pagamento personalizada e some quando o item é pago', () => {
    const notes = encodeForecastNote('STANDBY', encodeCustomPaymentNote('Nubank'));
    assert.equal(extractForecast(notes), 'STANDBY');
    assert.equal(extractCustomPaymentName(notes), 'Nubank');
    assert.equal(getPlanningValue({ isPlanned: true, notes, status: 'PENDENTE' }), 'STANDBY');
    assert.equal(getPlanningValue({ isPlanned: true, notes, status: 'PAGO' }), 'PLANEJADO');
    const cleared = resolvePlanning('NAO_PLANEJADO', notes);
    assert.equal(cleared.isPlanned, false);
    assert.equal(cleared.notes, encodeCustomPaymentNote('Nubank'));
  });

  it('o assistente cria e altera o marcador, sempre pendente', () => {
    const [{ action }] = parse([{ ...tx({ status: 'PAGO' }), forecast: 'ESTIMATIVA' }], 'x').actions;
    assert.ok(action.type === 'create_transaction');
    assert.equal(action.forecast, 'ESTIMATIVA');
    assert.equal(action.status, 'PENDENTE');

    const update = (forecast: string) =>
      parse(
        [{ type: 'update_transaction', kind: 'EXPENSE', transactionId: 'tx-1', forecast }],
        'x',
      ).actions[0]?.action;
    assert.deepEqual(update('STANDBY'), {
      type: 'update_transaction', kind: 'EXPENSE', transactionId: 'tx-1', forecast: 'STANDBY',
    });
    const cleared = update('NENHUM');
    assert.ok(cleared.type === 'update_transaction' && cleared.forecast === null);
    assert.equal(update('OUTRO'), undefined);
  });

  it('acompanha as projeções e edições de Conta Fixa', () => {
    const data = createEmptyFinanceYearData(2026);
    let n = 0;
    const ctx = { currentMonth: '2026-12' as const, makeId: () => `id-${(n += 1)}` };
    const source: ExpenseItem = {
      id: 'src', monthKey: '2026-12', description: 'Luz', category: 'Moradia', amount: 200,
      dueDate: '2026-12-10', paymentMethod: 'Pix', status: 'PENDENTE', isPlanned: true,
      isFixed: true, fixedBillId: 'rec-1', notes: '[FC:ESTIMATIVA]',
    };
    const { creates } = planRecurrenceStart(data, source, ctx);
    assert.ok(creates.length === 12 && creates.every((c) => extractForecast(c.notes) === 'ESTIMATIVA'));

    data.months['2027-01'] = {
      ...createEmptyMonthRecord('2027-01'),
      expenses: [creates[0]],
    };
    const { updates } = planForwardUpdate(data, source, { ...source, notes: undefined }, ctx);
    assert.ok(updates.length === 1 && 'notes' in updates[0].changes);
    assert.equal(updates[0].changes.notes, undefined);
  });

  it('declara as novas regras no system prompt', () => {
    for (const rule of [/repeatUntil/, /unconverted/, /periodSummary/, /STANDBY/]) {
      assert.match(CHAT_SYSTEM_PROMPT, rule);
    }
  });
});
