import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyAssistantActions,
  parseAssistantActions,
  previewAction,
  sanitizeAction,
  type AssistantState,
  type ProposedAction,
} from './assistantActions';
import {
  createRemoteAssistantEngine,
  dayOfWeekFromIso,
  resolveMonthMention,
  suggestLocally,
  type AssistantInput,
} from './assistantEngine';
import { calculateGoalProgress } from './calculations';
import { createEmptyFinanceYearData, createEmptyRoutineWeekData } from './emptyState';
import {
  DEFAULT_PLAN_SUBSCRIPTION,
  canAccessRoute,
  describeSubscription,
  getEntitlements,
  getLostFeatures,
  getUpgradeFor,
  sanitizePlanSubscription,
  type PlanSubscription,
} from './plans';
import { ROUTE_ENTRIES, applySearchEntitlements, buildSearchIndex } from './search';
import type { FinanceYearData } from '../types/finance';
import type { RoutineWeekData } from '../types/routine';

const sub = (planTier: PlanSubscription['planTier'], aiCopilot = false): PlanSubscription => ({
  planTier,
  addOns: { aiCopilot },
  simulated: true,
});

function fixture(): AssistantState {
  const finance: FinanceYearData = {
    ...createEmptyFinanceYearData(2026),
    fixedBills: [
      { id: 'bill-net', name: 'Internet', category: 'Assinaturas', defaultAmount: 120, dueDay: 10, paymentMethod: 'Boleto', isActive: true },
      { id: 'bill-old', name: 'Antiga', category: 'Outros', defaultAmount: 50, dueDay: 5, paymentMethod: 'Pix', isActive: false },
    ],
    goals: [
      {
        id: 'goal-res',
        name: 'Reserva de Emergência',
        category: 'Segurança',
        targetAmount: 10000,
        initialBalance: 1000,
        deadlineMonth: '2027-01',
        priority: 'ALTA',
        color: '#10b981',
        movements: [],
      },
    ],
  };
  finance.months['2026-12'] = {
    monthKey: '2026-12',
    year: 2026,
    month: 12,
    label: 'Dezembro 2026',
    incomes: [
      { id: 'inc-1', monthKey: '2026-12', description: 'Salário', category: 'Salário', amount: 5000, date: '2026-12-05', paymentMethod: 'Pix', status: 'PAGO', isPlanned: true },
    ],
    expenses: [
      { id: 'exp-1', monthKey: '2026-12', description: 'Aluguel', category: 'Moradia', amount: 1500, dueDate: '2026-12-10', paymentMethod: 'Pix', status: 'PAGO', isPlanned: true, isFixed: true },
    ],
  };
  const routine: RoutineWeekData = {
    ...createEmptyRoutineWeekData(),
    weeklyTasks: [
      { id: 'wt-1', title: 'Estudar inglês', category: 'ESTUDOS', targetCount: 3, completedCount: 3, progressPercent: 100, isCompleted: false, priority: 'ALTA' },
      { id: 'wt-2', title: 'Organizar documentos', category: 'ROTINA_CASA', targetCount: 1, completedCount: 0, progressPercent: 0, isCompleted: false, priority: 'BAIXA' },
    ],
    dailyTasks: [
      { id: 'dh-1', order: 1, title: 'Leitura bíblica', category: 'ESPIRITUAL', targetDaysPerWeek: 7, days: { SEG: false, TER: false, QUA: false, QUI: false, SEX: false, SAB: false, DOM: false } },
    ],
    performanceGoals: [
      { id: 'pg-1', title: 'Correr 50 km', area: 'SAUDE', metricLabel: 'Distância', currentValue: 52, targetValue: 50, unit: 'km', deadline: '2026-12-31', status: 'EM_ANDAMENTO' },
      { id: 'pg-2', title: 'Certificação cloud', area: 'CARREIRA_TECH', metricLabel: 'Módulos', currentValue: 2, targetValue: 10, unit: 'módulos', deadline: '2026-11-30', status: 'ATRASADA' },
    ],
  };
  return { finance, routine };
}

function input(state: AssistantState, subscription = sub('full', true)): AssistantInput {
  const ent = getEntitlements(subscription);
  return {
    ...state,
    selectedMonthKey: '2026-12',
    monthlySavingsTarget: 1200,
    today: '2026-12-07',
    can: ent.can,
    monthTemplates: [
      { id: 'tpl-basic', name: 'Básico', incomes: [], expenses: [{ description: 'Mercado', category: 'Alimentação', amount: 800, paymentMethod: 'Débito', status: 'PENDENTE', isPlanned: true, isFixed: false }] },
    ],
  };
}

const ids = () => {
  let n = 0;
  return (p: string) => `${p}-t${(n += 1)}`;
};

describe('Planos e entitlements', () => {
  it('cada plano libera só as suas features e a IA depende do add-on', () => {
    const finance = getEntitlements(sub('finance'));
    assert.equal(finance.can('finance'), true);
    assert.equal(finance.can('monthPlanning'), true);
    assert.equal(finance.can('routine'), false);
    assert.equal(finance.can('aiAssistant'), false);

    const routine = getEntitlements(sub('routine', true));
    assert.equal(routine.can('performance'), true);
    assert.equal(routine.can('goals'), false);
    assert.equal(routine.can('aiAssistant'), true);

    assert.ok(Object.values(getEntitlements(sub('full', true)).features).every(Boolean));
  });

  it('bloqueia rotas fora do plano, incluindo subrotas, e libera as neutras', () => {
    const ent = getEntitlements(sub('finance'));
    assert.equal(canAccessRoute(ent, '/financeiro'), true);
    assert.equal(canAccessRoute(ent, '/rotina'), false);
    assert.equal(canAccessRoute(ent, '/performance/x'), false);
    assert.equal(canAccessRoute(ent, '/'), true);
    assert.equal(canAccessRoute(ent, '/configuracoes/plano'), true);
  });

  it('sugere a menor troca de plano que libera a feature', () => {
    assert.equal(getUpgradeFor(sub('finance'), 'routine')?.planTier, 'full');
    assert.equal(getUpgradeFor(sub('routine'), 'goals')?.planTier, 'full');
    const ai = getUpgradeFor(sub('finance'), 'aiAssistant');
    assert.equal(ai?.planTier, 'finance');
    assert.equal(ai?.addOns.aiCopilot, true);
    assert.equal(getUpgradeFor(sub('full'), 'finance'), null);
  });

  it('lista o que se perde ao trocar de plano e descreve a assinatura', () => {
    assert.deepEqual(getLostFeatures(sub('full', true), sub('finance', true)), ['routine', 'performance']);
    assert.equal(describeSubscription(sub('routine', true)), 'Rotina & Performance + IA & Automações');
  });

  it('busca: some com dados fora do plano e marca páginas/ações bloqueadas', () => {
    const { finance, routine } = fixture();
    const actions = [
      { id: 'act-ai', kind: 'action' as const, actionId: 'assistant', title: 'Assistente' },
      { id: 'act-theme', kind: 'action' as const, actionId: 'theme', title: 'Tema' },
    ];
    const index = buildSearchIndex(finance, routine, actions);
    const res = applySearchEntitlements(index, getEntitlements(sub('routine')).can, { assistant: 'aiAssistant' });
    assert.ok(!res.some((e) => e.kind === 'income' || e.kind === 'expense' || e.kind === 'goal'));
    assert.ok(res.some((e) => e.kind === 'task'));
    const financeRoute = res.find((e) => e.href === '/financeiro');
    assert.equal(financeRoute?.lockedFeature, 'finance');
    assert.equal(res.find((e) => e.actionId === 'assistant')?.lockedFeature, 'aiAssistant');
    assert.equal(res.find((e) => e.actionId === 'theme')?.lockedFeature, undefined);
    assert.equal(res.filter((e) => e.kind === 'route').length, ROUTE_ENTRIES.length);
  });

  it('sanitiza o plano salvo no navegador', () => {
    assert.deepEqual(sanitizePlanSubscription(null), DEFAULT_PLAN_SUBSCRIPTION);
    const s = sanitizePlanSubscription({ planTier: 'enterprise', addOns: { aiCopilot: 'yes' } });
    assert.equal(s.planTier, 'full');
    assert.equal(s.addOns.aiCopilot, false);
    assert.equal(sanitizePlanSubscription({ planTier: 'routine', addOns: { aiCopilot: true } }).planTier, 'routine');
  });
});

describe('Ações da IA: sanitização', () => {
  it('aceita ação válida e normaliza enums desconhecidos', () => {
    const action = sanitizeAction({
      type: 'transaction.add', kind: 'EXPENSE', monthKey: '2027-01', description: '  Uber\n aeroporto ',
      category: 'Inexistente', amount: 42.555, date: '2026-05-01', paymentMethod: 'Bitcoin',
    });
    assert.ok(action && action.type === 'transaction.add');
    assert.equal(action.description, 'Uber aeroporto');
    assert.equal(action.category, 'Outros');
    assert.equal(action.paymentMethod, 'Pix');
    assert.equal(action.amount, 42.56);
    assert.equal(action.date, '2027-01-05'); // data fora do mês é corrigida
  });

  it('rejeita tipos desconhecidos, valores absurdos e IDs suspeitos', () => {
    assert.equal(sanitizeAction({ type: 'account.delete' }), null);
    assert.equal(sanitizeAction({ type: 'transaction.add', kind: 'EXPENSE', monthKey: '2026-13', description: 'x', amount: 10 }), null);
    assert.equal(sanitizeAction({ type: 'transaction.add', kind: 'EXPENSE', monthKey: '2026-12', description: 'x', amount: 1e12 }), null);
    assert.equal(sanitizeAction({ type: 'task.complete', taskId: '<script>' }), null);
    assert.equal(sanitizeAction({ type: 'goal.adjust', goalId: 'g1' }), null);
  });

  it('parseAssistantActions conta descartes e marca origem remota', () => {
    const { proposals, rejected } = parseAssistantActions(
      { proposals: [{ action: { type: 'habit.add', title: 'Meditar', targetDaysPerWeek: 12 }, title: 'Novo hábito' }, { action: { type: 'nope' } }, 'lixo'] },
      ids(),
    );
    assert.equal(proposals.length, 1);
    assert.equal(rejected, 2);
    assert.equal(proposals[0].source, 'remote');
    assert.ok(proposals[0].action.type === 'habit.add' && proposals[0].action.targetDaysPerWeek === 7);
  });
});

describe('Ações da IA: prévia e aplicação', () => {
  it('a prévia mostra antes → depois sem alterar o estado', () => {
    const state = fixture();
    const snapshot = JSON.stringify(state);
    const preview = previewAction({ type: 'goal.adjust', goalId: 'goal-res', targetAmount: 12000, deadlineMonth: '2027-06' }, state);
    assert.equal(preview.error, null);
    assert.equal(preview.changes[0].label, 'Alvo');
    assert.match(preview.changes[0].before ?? '', /10\.000,00/);
    assert.match(preview.changes[1].after, /Junho 2027/);
    const missing = previewAction({ type: 'task.complete', taskId: 'nao-existe' }, state);
    assert.equal(missing.error, 'Tarefa não encontrada.');
    assert.equal(JSON.stringify(state), snapshot);
  });

  it('aplica várias ações de forma pura, revalidando em sequência', () => {
    const state = fixture();
    const before = JSON.stringify(state);
    const proposals: ProposedAction[] = [
      { id: 'a', title: 't', rationale: 'r', source: 'prompt', action: { type: 'goal.contribute', goalId: 'goal-res', monthKey: '2026-12', movementType: 'APORTE', amount: 500, description: 'Aporte', paymentMethod: 'Cofrinho' } },
      { id: 'b', title: 't', rationale: 'r', source: 'prompt', action: { type: 'task.complete', taskId: 'wt-2' } },
      { id: 'c', title: 't', rationale: 'r', source: 'prompt', action: { type: 'task.complete', taskId: 'wt-2' } }, // já concluída pela anterior
      { id: 'd', title: 't', rationale: 'r', source: 'prompt', action: { type: 'month.plan', target: '2027-02', mode: 'template', templateId: 'tpl-basic' } },
      { id: 'e', title: 't', rationale: 'r', source: 'prompt', action: { type: 'habit.check', habitId: 'dh-1', day: 'SEG' } },
    ];
    const res = applyAssistantActions(state, proposals, { makeId: ids(), monthTemplates: input(state).monthTemplates });

    assert.equal(JSON.stringify(state), before, 'estado original intacto (permite Undo)');
    assert.equal(res.appliedCount, 4);
    assert.deepEqual(res.results.find((r) => r.id === 'c'), { id: 'c', ok: false, error: 'A tarefa já está concluída.' });

    const goal = res.state.finance.goals[0];
    assert.equal(calculateGoalProgress(goal).accumulated, 1500);
    const linked = res.state.finance.months['2026-12'].expenses.find((e) => e.goalId === 'goal-res');
    assert.equal(linked?.goalMovementId, goal.movements[0].id);
    assert.equal(linked?.category, 'Reserva / Metas');

    assert.equal(res.state.routine.weeklyTasks.find((t) => t.id === 'wt-2')?.isCompleted, true);
    assert.equal(res.state.finance.months['2027-02'].planned, true);
    assert.equal(res.state.finance.months['2027-02'].expenses[0].description, 'Mercado');
    assert.equal(res.state.routine.dailyTasks[0].days.SEG, true);
  });

  it('não permite resgatar mais do que o saldo da meta', () => {
    const res = applyAssistantActions(fixture(), [
      { id: 'x', title: 't', rationale: 'r', source: 'prompt', action: { type: 'goal.contribute', goalId: 'goal-res', monthKey: '2026-12', movementType: 'RESGATE', amount: 5000, description: 'r', paymentMethod: 'Pix' } },
    ]);
    assert.equal(res.appliedCount, 0);
    assert.match(res.results[0].error ?? '', /insuficiente/);
  });
});

describe('Motor local de sugestões', () => {
  it('gera insights a partir dos dados', () => {
    const res = suggestLocally(input(fixture()));
    const types = res.proposals.map((p) => p.action.type);
    // Conta fixa ativa ausente (a inativa não entra)
    const bills = res.proposals.filter((p) => p.action.type === 'transaction.add');
    assert.equal(bills.length, 1);
    assert.ok(bills[0].action.type === 'transaction.add' && bills[0].action.date === '2026-12-10');
    assert.ok(types.includes('month.plan'));
    // Sobra 3500, meta mensal 1200 → aporte de 1200
    const contribution = res.proposals.find((p) => p.action.type === 'goal.contribute');
    assert.ok(contribution?.action.type === 'goal.contribute' && contribution.action.amount === 1200);
    // Meta exige 4.500/mês até jan/27 → sugere prazo maior
    const adjust = res.proposals.find((p) => p.action.type === 'goal.adjust');
    assert.ok(adjust?.action.type === 'goal.adjust' && adjust.action.deadlineMonth === '2027-07');
    assert.ok(res.proposals.some((p) => p.action.type === 'task.complete' && p.action.taskId === 'wt-1'));
    assert.ok(res.proposals.some((p) => p.action.type === 'performanceGoal.update' && p.action.goalId === 'pg-1'));
    assert.ok(res.proposals.some((p) => p.action.type === 'task.add' && p.action.title.includes('Certificação cloud')));
    assert.ok(res.proposals.some((p) => p.action.type === 'habit.add'));
    assert.ok(res.proposals.every((p) => p.source === 'insight'));
  });

  it('separa sugestões fora do plano em `locked`', () => {
    const res = suggestLocally(input(fixture(), sub('finance', true)));
    assert.ok(res.proposals.every((p) => ['transaction.add', 'goal.contribute', 'goal.adjust', 'month.plan'].includes(p.action.type)));
    assert.ok(res.locked.some((l) => l.feature === 'routine'));
    assert.ok(res.locked.some((l) => l.feature === 'performance'));
  });

  it('interpreta pedidos em linguagem natural', () => {
    const res = suggestLocally(
      input(fixture()),
      'planejar fevereiro com template básico\ngastei 45 uber\nhábito meditar 5x; fiz leitura bíblica hoje\ntarefa revisar currículo alta\nmeta reserva para 20.000\nxyz',
    );
    const [plan, expense, habit, check, task, adjust] = res.proposals.map((p) => p.action);
    assert.deepEqual(plan, { type: 'month.plan', target: '2027-02', mode: 'template', templateId: 'tpl-basic' });
    assert.ok(expense.type === 'transaction.add' && expense.amount === 45 && expense.category === 'Transporte' && expense.date === '2026-12-07');
    assert.ok(habit.type === 'habit.add' && habit.title === 'Meditar' && habit.targetDaysPerWeek === 5);
    assert.ok(check.type === 'habit.check' && check.habitId === 'dh-1' && check.day === 'SEG');
    assert.ok(task.type === 'task.add' && task.title === 'Revisar currículo' && task.priority === 'ALTA');
    assert.ok(adjust.type === 'goal.adjust' && adjust.targetAmount === 20000);
    assert.equal(res.notes.length, 1);
    assert.match(res.notes[0], /xyz/);
  });

  it('resolve meses citados e dias da semana', () => {
    assert.equal(resolveMonthMention('planejar janeiro', '2026-12'), '2027-01');
    assert.equal(resolveMonthMention('março de 2028', '2026-12'), '2028-03');
    assert.equal(resolveMonthMention('o próximo mês', '2026-12'), '2027-01');
    assert.equal(dayOfWeekFromIso('2026-12-07'), 'SEG');
    assert.equal(dayOfWeekFromIso('2026-12-13'), 'DOM');
  });
});

describe('Motor remoto (backend futuro)', () => {
  it('envia só o resumo permitido e sanitiza a resposta', async () => {
    let sentBody: { context: { allowedActionTypes: string[]; routine?: unknown } } | null = null;
    const fakeFetch = (async (_url: string, init?: RequestInit) => {
      sentBody = JSON.parse(String(init?.body));
      return new Response(
        JSON.stringify({
          proposals: [
            { action: { type: 'transaction.add', kind: 'EXPENSE', monthKey: '2026-12', description: 'Farmácia', amount: 30, category: 'Saúde e Academia' }, title: 'Lançar farmácia', rationale: 'Pedido' },
            { action: { type: 'task.complete', taskId: 'nao-existe' } },
            { action: { type: 'drop.database' } },
          ],
        }),
        { status: 200 },
      );
    }) as typeof fetch;
    const engine = createRemoteAssistantEngine('/api/assistant/suggest', fakeFetch);
    const res = await engine.suggest(input(fixture(), sub('finance', true)), 'farmácia 30');
    assert.ok(sentBody);
    const body = sentBody as { context: { allowedActionTypes: string[]; routine?: unknown } };
    assert.equal(body.context.routine, undefined);
    assert.ok(!body.context.allowedActionTypes.includes('task.add'));
    assert.equal(res.proposals.length, 1);
    assert.equal(res.proposals[0].source, 'remote');
    assert.match(res.notes[0], /1 sugestão/);
  });

  it('propaga o erro do provedor não configurado', async () => {
    const fakeFetch = (async () => new Response(JSON.stringify({ error: 'provider_not_configured' }), { status: 501 })) as typeof fetch;
    await assert.rejects(createRemoteAssistantEngine('/x', fakeFetch).suggest(input(fixture())), /provider_not_configured/);
  });
});
