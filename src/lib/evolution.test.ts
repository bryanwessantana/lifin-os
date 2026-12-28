import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeCenterCrop, deriveInitials, isSafeAvatarSrc, validateAvatarFile } from './avatar';
import { calculateWeeklyRoutineMetrics } from './calculations';
import { createEmptyFinanceYearData, createEmptyRoutineWeekData } from './emptyState';
import {
  calculateFinanceRouteMetrics,
  calculateGoalVelocity,
  calculateRoutineRouteMetrics,
  estimateStorageUsage,
  roundPercentagesTo100,
} from './metrics';
import {
  buildPlannedMonthEntries,
  getMonthDataStatus,
  getMonthRecord,
  getYearSummaries,
  moveDateToMonth,
  planMonth,
  shiftMonthKey,
} from './months';
import {
  buildAuthorizationUrl,
  completeAuthorization,
  createPkceChallenge,
  generateRandomToken,
  getRequiredScopeIds,
  isConnectionExpired,
  isUsable,
  sanitizeConnection,
  startAuthorization,
} from './oauth';
import { buildSearchIndex, filterSearchEntries } from './search';
import type { FinanceYearData, FinancialGoal } from '../types/finance';

function financeWithDecember(): FinanceYearData {
  const data = createEmptyFinanceYearData(2026);
  data.fixedBills = [
    {
      id: 'bill-internet',
      name: 'Internet',
      category: 'Moradia',
      defaultAmount: 120,
      dueDay: 31,
      paymentMethod: 'Boleto',
      isActive: true,
    },
    {
      id: 'bill-old',
      name: 'Plano antigo',
      category: 'Assinaturas',
      defaultAmount: 50,
      dueDay: 10,
      paymentMethod: 'Crédito',
      isActive: false,
    },
  ];
  data.months['2026-12'] = {
    ...data.months['2026-12'],
    incomes: [
      { id: 'i1', monthKey: '2026-12', description: 'Salário', category: 'Salário', amount: 5000, date: '2026-12-05', paymentMethod: 'Pix', status: 'PAGO', isPlanned: true },
      { id: 'i2', monthKey: '2026-12', description: 'Freela avulso', category: 'Freelance', amount: 800, date: '2026-12-20', paymentMethod: 'Pix', status: 'PAGO', isPlanned: false },
    ],
    expenses: [
      { id: 'e1', monthKey: '2026-12', description: 'Aluguel', category: 'Moradia', amount: 1500, dueDate: '2026-12-31', paidDate: '2026-12-31', paymentMethod: 'Pix', status: 'PAGO', isPlanned: true, isFixed: true },
      { id: 'e2', monthKey: '2026-12', description: 'Mercado', category: 'Alimentação', amount: 900, dueDate: '2026-12-12', paymentMethod: 'Débito', status: 'PENDENTE', isPlanned: false, isFixed: false },
      { id: 'e3', monthKey: '2026-12', description: 'Notebook 10/10', category: 'Cartão de Crédito', amount: 400, dueDate: '2026-12-15', paymentMethod: 'Crédito', status: 'PAGO', isPlanned: true, isFixed: true, installment: { current: 10, total: 10 } },
      { id: 'e4', monthKey: '2026-12', description: 'Curso 3/6', category: 'Educação', amount: 200, dueDate: '2026-12-08', paymentMethod: 'Crédito', status: 'PAGO', isPlanned: true, isFixed: true, installment: { current: 3, total: 6 } },
      { id: 'e5', monthKey: '2026-12', description: 'Aporte reserva', category: 'Reserva / Metas', amount: 500, dueDate: '2026-12-06', paymentMethod: 'Pix', status: 'PAGO', isPlanned: true, isFixed: false, goalId: 'g1', goalMovementId: 'm1' },
    ],
  };
  return data;
}

describe('Navegação entre meses/anos', () => {
  it('avança de Dezembro/2026 para Janeiro/2027 e volta', () => {
    assert.equal(shiftMonthKey('2026-12', 1), '2027-01');
    assert.equal(shiftMonthKey('2027-01', -1), '2026-12');
    assert.equal(shiftMonthKey('2026-03', 22), '2028-01');
  });

  it('retorna registro virtual para mês inexistente sem quebrar', () => {
    const data = createEmptyFinanceYearData(2026);
    const rec = getMonthRecord(data, '2027-01');
    assert.equal(rec.label, 'Janeiro 2027');
    assert.equal(rec.incomes.length, 0);
    assert.equal(data.months['2027-01'], undefined);
  });

  it('limita o dia ao fim do mês ao mover datas', () => {
    assert.equal(moveDateToMonth('2026-12-31', '2027-02'), '2027-02-28');
    assert.equal(moveDateToMonth(undefined, '2027-01'), '2027-01-05');
  });

  it('indica anos e meses com dados alocados', () => {
    const data = planMonth(financeWithDecember(), '2027-01', { mode: 'blank' });
    assert.equal(getMonthDataStatus(data, '2026-12'), 'filled');
    assert.equal(getMonthDataStatus(data, '2027-01'), 'planned');
    assert.equal(getMonthDataStatus(data, '2027-02'), 'empty');
    const years = getYearSummaries(data, '2027-01');
    assert.deepEqual(years.map((y) => y.year), [2026, 2027, 2028]);
    assert.equal(years[0].filledMonths, 1);
    assert.equal(years[1].plannedMonths, 1);
  });
});

describe('Planejamento de meses futuros', () => {
  it('copia recorrências do mês anterior + contas fixas ativas como pendentes', () => {
    const preview = buildPlannedMonthEntries(financeWithDecember(), '2027-01', {
      mode: 'copy-recurring',
      idSeed: 't',
    });
    assert.deepEqual(preview.incomes.map((i) => i.description), ['Salário']);
    assert.ok(preview.incomes.every((i) => i.status === 'PENDENTE' && i.monthKey === '2027-01'));
    const names = preview.expenses.map((e) => e.description).sort();
    // Notebook 10/10 encerrou, aporte de meta não é recorrente, mercado é variável
    assert.deepEqual(names, ['Aluguel', 'Curso 3/6', 'Internet']);
    const curso = preview.expenses.find((e) => e.description === 'Curso 3/6');
    assert.deepEqual(curso?.installment, { current: 4, total: 6 });
    const internet = preview.expenses.find((e) => e.description === 'Internet');
    assert.equal(internet?.dueDate, '2027-01-31');
    assert.equal(preview.totalExpenses, 1500 + 200 + 120);
  });

  it('cria Janeiro/2027 a partir de template e marca como planejado', () => {
    const data = planMonth(financeWithDecember(), '2027-01', {
      mode: 'template',
      template: {
        incomes: [{ description: 'Salário', category: 'Salário', amount: 4200, paymentMethod: 'Pix', status: 'PAGO', isPlanned: true }],
        expenses: [{ description: 'Dízimo', category: 'Dízimo e Ofertas', amount: 420, paymentMethod: 'Pix', status: 'PAGO', isPlanned: true, isFixed: true }],
      },
      idSeed: 'x',
    });
    const jan = data.months['2027-01'];
    assert.equal(jan.planned, true);
    assert.equal(jan.year, 2027);
    assert.equal(jan.incomes[0].status, 'PENDENTE');
    assert.equal(jan.expenses[0].dueDate, '2027-01-05');
  });
});

describe('Métricas por rota', () => {
  it('calcula poupança, fixos/variáveis/metas e pago vs pendente', () => {
    const m = calculateFinanceRouteMetrics(financeWithDecember().months['2026-12']);
    assert.equal(m.totalIncomes, 5800);
    assert.equal(m.totalExpenses, 3500);
    assert.equal(m.savingsRate, 39.7);
    assert.equal(m.fixedAmount, 2100);
    assert.equal(m.variableAmount, 900);
    assert.equal(m.goalsAmount, 500);
    assert.equal(m.pendingAmount, 900);
    assert.equal(m.paidPercent, 74.3);
    assert.equal(m.pendingCount, 1);
    assert.equal(
      m.fixedRoundedPercent + m.variableRoundedPercent + m.goalsRoundedPercent,
      100,
    );
  });

  it('arredonda percentuais de Fixos · Variáveis · Metas sempre somando 100% quando há despesas', () => {
    // Caso 0% · 34.5% · 65.5% -> sem ajuste daria 0 + 35 + 66 = 101%
    assert.deepEqual(roundPercentagesTo100([0, 69, 131]), [0, 35, 65]);
    assert.deepEqual(roundPercentagesTo100([0, 1070, 2027]), [0, 35, 65]);
    assert.deepEqual(roundPercentagesTo100([100, 100, 100]), [34, 33, 33]);
    assert.deepEqual(roundPercentagesTo100([0, 0, 0]), [0, 0, 0]);

    const data = createEmptyFinanceYearData(2026);
    data.months['2026-12'].expenses = [
      { id: 'v1', monthKey: '2026-12', description: 'Lazer', category: 'Lazer', amount: 69, dueDate: '2026-12-10', paymentMethod: 'Crédito', status: 'PAGO', isPlanned: false, isFixed: false },
      { id: 'g1', monthKey: '2026-12', description: 'Viagem', category: 'Reserva / Metas', amount: 131, dueDate: '2026-12-10', paymentMethod: 'Pix', status: 'PAGO', isPlanned: false, isFixed: false },
    ];
    const m = calculateFinanceRouteMetrics(data.months['2026-12']);
    assert.equal(m.fixedRoundedPercent, 0);
    assert.equal(m.variableRoundedPercent, 35);
    assert.equal(m.goalsRoundedPercent, 65);
    assert.equal(
      m.fixedRoundedPercent + m.variableRoundedPercent + m.goalsRoundedPercent,
      100,
    );
  });

  it('calcula o índice combinado semanal respeitando os pesos configurados', () => {
    const routine = createEmptyRoutineWeekData();
    routine.weeklyTasks = [
      { id: 't1', title: 'Task 1', category: 'ESTUDOS', targetCount: 1, completedCount: 1, progressPercent: 100, isCompleted: true, priority: 'ALTA' },
      { id: 't2', title: 'Task 2', category: 'ESTUDOS', targetCount: 2, completedCount: 1, progressPercent: 50, isCompleted: false, priority: 'MEDIA' },
    ]; // 75%
    routine.dailyTasks = [
      { id: 'h1', order: 1, title: 'Hábito', category: 'TREINO_SAUDE', targetDaysPerWeek: 7, days: { SEG: true, TER: true, QUA: true, QUI: true, SEX: false, SAB: false, DOM: false } },
    ]; // 57.1%

    const equal = calculateWeeklyRoutineMetrics(routine.weeklyTasks, routine.dailyTasks);
    const weighted = calculateWeeklyRoutineMetrics(routine.weeklyTasks, routine.dailyTasks, { weekly: 60, daily: 40 });
    assert.equal(equal.combinedIndex, 66.1);
    assert.equal(weighted.combinedIndex, 67.8);
  });

  it('calcula aderência, sequência e horas por categoria da rotina', () => {
    const routine = createEmptyRoutineWeekData();
    routine.dailyTasks = [
      { id: 'h1', order: 1, title: 'Leitura', category: 'ESTUDOS', targetDaysPerWeek: 3, days: { SEG: true, TER: true, QUA: true, QUI: false, SEX: true, SAB: false, DOM: false } },
      { id: 'h2', order: 2, title: 'Treino', category: 'TREINO_SAUDE', targetDaysPerWeek: 5, days: { SEG: true, TER: false, QUA: false, QUI: false, SEX: false, SAB: false, DOM: false } },
    ];
    routine.blocks = [
      { id: 'b1', day: 'SEG', startTime: '06:00', durationSlots: 2, title: 'Treino', category: 'TREINO_SAUDE' },
      { id: 'b2', day: 'SEG', startTime: '19:00', durationSlots: 4, title: 'Estudo', category: 'ESTUDOS' },
    ];
    const m = calculateRoutineRouteMetrics(routine);
    assert.equal(m.bestStreak, 3);
    assert.equal(m.habitsOnTarget, 1);
    assert.equal(m.consistencyPercent, 50);
    assert.equal(m.activeDays, 4);
    assert.equal(m.totalHours, 3);
    assert.equal(m.hoursByCategory[0].id, 'ESTUDOS');
    assert.equal(m.hoursByCategory[0].hours, 2);
  });

  it('projeta quando a meta será atingida pela velocidade média', () => {
    const goal: FinancialGoal = {
      id: 'g1', name: 'Reserva', category: 'Segurança', targetAmount: 10000, initialBalance: 4000,
      priority: 'ALTA', color: '#10b981', deadlineMonth: '2027-06',
      movements: [
        { id: 'a', goalId: 'g1', monthKey: '2026-11', date: '2026-11-06', type: 'APORTE', amount: 1800, description: '' },
        { id: 'b', goalId: 'g1', monthKey: '2026-12', date: '2026-12-06', type: 'APORTE', amount: 1800, description: '' },
      ],
    };
    const v = calculateGoalVelocity(goal, '2026-12');
    assert.equal(v.monthlyVelocity, 600); // 3600 / 6 meses
    assert.equal(v.remaining, 2400);
    assert.equal(v.monthsToTarget, 4);
    assert.equal(v.projectedMonthKey, '2027-04');
    assert.equal(v.onTrackForDeadline, true);
  });

  it('estima uso do localStorage apenas para chaves do app', () => {
    const usage = estimateStorageUsage([
      ['lifin-os:a', '12345'],
      ['outro-app', 'x'.repeat(1000)],
    ]);
    assert.equal(usage.keys, 1);
    assert.equal(usage.bytes, (10 + 5) * 2);
  });
});

describe('Busca global', () => {
  it('encontra lançamentos sem acento e por múltiplos termos', () => {
    const index = buildSearchIndex(financeWithDecember(), createEmptyRoutineWeekData());
    const results = filterSearchEntries(index, 'salario dez');
    assert.ok(results.some((r) => r.kind === 'income' && r.monthKey === '2026-12'));
    const routes = filterSearchEntries(index, 'integra');
    assert.equal(routes[0].href, '/settings/integrations');
  });
});

describe('Fluxo OAuth (simulado)', () => {
  it('monta URL de autorização com escopos reais, state e PKCE', async () => {
    const verifier = generateRandomToken();
    const challenge = await createPkceChallenge(verifier);
    const url = new URL(
      buildAuthorizationUrl('calendar', 'google', ['calendar.read', 'calendar.write'], {
        clientId: 'cid', redirectUri: 'http://localhost:3000/cb', state: 'st', codeChallenge: challenge,
      }),
    );
    assert.equal(url.host, 'accounts.google.com');
    assert.equal(url.searchParams.get('state'), 'st');
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
    assert.match(url.searchParams.get('scope') ?? '', /calendar\.readonly .*calendar\.events/);
  });

  it('sempre inclui escopos obrigatórios e completa com status correto', () => {
    const pending = startAuthorization('email', 'google', ['email.read'], 'abc');
    assert.deepEqual(pending.requestedScopes.sort(), ['email.read', 'email.send']);
    assert.equal(pending.status, 'awaiting_callback');

    const partial = completeAuthorization(pending, 'email', { state: 'abc', grantedScopeIds: ['email.send'], accountEmail: 'a@b.com' });
    assert.equal(partial.status, 'partial');
    assert.equal(isUsable(partial, 'email'), true);

    const full = completeAuthorization(pending, 'email', { state: 'abc', grantedScopeIds: ['email.send', 'email.read', 'intruso'] });
    assert.equal(full.status, 'connected');
    assert.deepEqual(full.grantedScopes.sort(), ['email.read', 'email.send']);
  });

  it('rejeita callback com state diferente ou acesso negado', () => {
    const pending = startAuthorization('calendar', 'microsoft', [], 'good');
    assert.equal(completeAuthorization(pending, 'calendar', { state: 'evil', grantedScopeIds: ['calendar.read'] }).status, 'error');
    assert.equal(completeAuthorization(pending, 'calendar', { state: 'good', error: 'access_denied' }).status, 'error');
  });

  it('descarta dados inválidos ao carregar conexões antigas', () => {
    const c = sanitizeConnection({ status: 'hacked', grantedScopes: 'x', endpointOrKeyDraft: 'sk-123' });
    assert.equal(c.status, 'disconnected');
    assert.deepEqual(c.grantedScopes, []);
    assert.equal('endpointOrKeyDraft' in c, false);
  });

  it('detecta expiração de token e retorna apenas escopos mínimos por integração', () => {
    assert.deepEqual(getRequiredScopeIds('calendar'), ['calendar.read']);
    assert.deepEqual(getRequiredScopeIds('email'), ['email.send']);
    assert.deepEqual(getRequiredScopeIds('reminders'), ['tasks.read']);
    assert.deepEqual(getRequiredScopeIds('ai'), ['ai.inference']);

    const pending = startAuthorization('calendar', 'google', ['calendar.read'], 'st1');
    const connected = completeAuthorization(
      pending,
      'calendar',
      { state: 'st1', grantedScopeIds: ['calendar.read'], accountEmail: 'u@gmail.com' },
      new Date('2026-12-01T10:00:00Z'),
    );
    assert.equal(isConnectionExpired(connected, new Date('2026-12-01T10:30:00Z')), false);
    assert.equal(isConnectionExpired(connected, new Date('2026-12-01T11:00:00Z')), true);
  });
});

describe('Foto de perfil', () => {
  it('valida tipos/tamanho e recorta ao centro', () => {
    assert.equal(validateAvatarFile({ type: 'image/svg+xml', size: 10 }), 'type');
    assert.equal(validateAvatarFile({ type: 'image/png', size: 6 * 1024 * 1024 }), 'size');
    assert.equal(validateAvatarFile({ type: 'image/jpeg', size: 1000 }), null);
    assert.deepEqual(computeCenterCrop(400, 200), { sx: 100, sy: 0, side: 200 });
  });

  it('aceita só data URLs raster ou https e deriva iniciais', () => {
    assert.equal(isSafeAvatarSrc('data:image/jpeg;base64,AAAA'), true);
    assert.equal(isSafeAvatarSrc('data:image/svg+xml;base64,AAAA'), false);
    assert.equal(isSafeAvatarSrc('javascript:alert(1)'), false);
    assert.equal(deriveInitials('maria clara souza'), 'MC');
  });
});
