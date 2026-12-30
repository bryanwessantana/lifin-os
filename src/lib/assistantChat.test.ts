import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildCompactChatContext,
  buildLocalChatFallback,
  buildPostActionMetadata,
  deduplicateConversationTitle,
  parseAssistantChatResponse,
  validateChatImageAttachment,
} from './assistantChat';
import { createEmptyFinanceYearData, createEmptyRoutineWeekData } from './emptyState';
import { DEFAULT_PERFORMANCE_PREFS } from '../types/performance';
import type { FinanceYearData } from '../types/finance';
import type { RoutineWeekData } from '../types/routine';

function makeFixture(): { finance: FinanceYearData; routine: RoutineWeekData } {
  const finance: FinanceYearData = {
    ...createEmptyFinanceYearData(2026),
    goals: [
      {
        id: 'goal-res',
        name: 'Reserva de Emergência',
        category: 'Segurança',
        targetAmount: 10000,
        initialBalance: 3500,
        priority: 'ALTA',
        color: '#10b981',
        movements: [
          {
            id: 'mov-1',
            goalId: 'goal-res',
            monthKey: '2026-12',
            date: '2026-12-10',
            type: 'APORTE',
            amount: 500,
            description: 'Aporte mensal',
            paymentMethod: 'Cofrinho',
          },
        ],
      },
    ],
  };

  finance.months['2026-12'] = {
    monthKey: '2026-12',
    year: 2026,
    month: 12,
    label: 'Dezembro 2026',
    incomes: [
      {
        id: 'inc-1',
        monthKey: '2026-12',
        description: 'Salário',
        category: 'Salário',
        amount: 6000,
        date: '2026-12-05',
        paymentMethod: 'Pix',
        status: 'PAGO',
        isPlanned: true,
      },
    ],
    expenses: [
      {
        id: 'exp-1',
        monthKey: '2026-12',
        description: 'Aluguel',
        category: 'Moradia',
        amount: 2000,
        dueDate: '2026-12-10',
        paymentMethod: 'Pix',
        status: 'PAGO',
        isPlanned: true,
        isFixed: true,
      },
      {
        id: 'exp-2',
        monthKey: '2026-12',
        description: 'Internet',
        category: 'Assinaturas',
        amount: 150,
        dueDate: '2026-12-28',
        paymentMethod: 'Boleto',
        status: 'PENDENTE',
        isPlanned: true,
        isFixed: true,
      },
    ],
  };

  const routine: RoutineWeekData = {
    ...createEmptyRoutineWeekData(),
    weeklyTasks: [
      {
        id: 'wt-1',
        title: 'Revisar orçamento',
        category: 'PLANEJAMENTO',
        targetCount: 1,
        completedCount: 0,
        progressPercent: 0,
        isCompleted: false,
        priority: 'ALTA',
      },
    ],
    dailyTasks: [
      {
        id: 'dh-1',
        order: 1,
        title: 'Treinar 45min',
        category: 'TREINO_SAUDE',
        targetDaysPerWeek: 5,
        days: {
          SEG: true,
          TER: true,
          QUA: false,
          QUI: false,
          SEX: false,
          SAB: false,
          DOM: false,
        },
      },
    ],
    blocks: [
      {
        id: 'blk-1',
        day: 'DOM',
        startTime: '09:00',
        durationSlots: 2,
        title: 'Planejamento semanal',
        category: 'PLANEJAMENTO',
      },
      {
        id: 'blk-2',
        day: 'SEG',
        startTime: '10:00',
        durationSlots: 2,
        title: 'Reunião de segunda',
        category: 'TRABALHO',
      },
    ],
    performanceGoals: [
      {
        id: 'pg-1',
        title: 'Ler 12 livros',
        area: 'EDUCACAO',
        metricLabel: 'Livros',
        currentValue: 9,
        targetValue: 12,
        unit: 'livros',
        deadline: '2026-12-31',
        status: 'EM_ANDAMENTO',
      },
    ],
  };

  return { finance, routine };
}

describe('Assistente IA em Tela Cheia (assistantChat.ts)', () => {
  it('monta contexto compacto com resumo real do mês, metas, tarefas, hábitos e blocos de hoje', () => {
    const { finance, routine } = makeFixture();
    // 2026-12-27 é Domingo (DOM)
    const ctx = buildCompactChatContext({
      finance,
      routine,
      performancePrefs: { ...DEFAULT_PERFORMANCE_PREFS, monthlySavingsTarget: 1500 },
      selectedMonthKey: '2026-12',
      todayIso: '2026-12-27',
    });

    assert.equal(ctx.today, '2026-12-27');
    assert.equal(ctx.todayDayOfWeek, 'DOM');
    assert.equal(ctx.selectedMonthKey, '2026-12');
    assert.equal(ctx.finance.totalIncomes, 6000);
    assert.equal(ctx.finance.totalExpenses, 2150);
    assert.equal(ctx.finance.surplus, 3850);
    assert.equal(ctx.finance.pendingCount, 1);
    assert.equal(ctx.finance.pendingAmount, 150);
    assert.equal(ctx.finance.monthlySavingsTarget, 1500);
    assert.equal(ctx.finance.recentTransactions.length, 3);

    assert.equal(ctx.goals.length, 1);
    assert.equal(ctx.goals[0].accumulated, 4000);
    assert.equal(ctx.goals[0].remaining, 6000);
    assert.equal(ctx.goals[0].percentAchieved, 40);

    assert.equal(ctx.routine.weeklyTasks.length, 1);
    assert.equal(ctx.routine.dailyHabits[0].completedToday, false);
    assert.equal(ctx.routine.dailyHabits[0].completedDaysCount, 2);
    // Apenas o bloco de domingo (hoje) entra em todayBlocks
    assert.equal(ctx.routine.todayBlocks.length, 1);
    assert.equal(ctx.routine.todayBlocks[0].title, 'Planejamento semanal');
    assert.equal(ctx.routine.todayBlocks[0].durationMinutes, 60);
    assert.equal(ctx.routine.performanceGoals[0].currentValue, 9);
  });

  it('faz parsing estrito de { reply, actions, insights } incluindo JSON em cerca markdown e rejeita ações inválidas', () => {
    const fencedPayload = `\`\`\`json
{
  "reply": "Preparei o registro do almoço e o aporte na sua reserva.",
  "insights": ["Sua sobra atual cobre o aporte com folga."],
  "actions": [
    {
      "title": "Lançar almoço",
      "rationale": "Pedido direto do usuário",
      "impact": "baixo",
      "action": {
        "type": "create_transaction",
        "kind": "EXPENSE",
        "description": "Almoço executivo",
        "category": "Alimentação",
        "amount": 54.9,
        "date": "2026-12-27",
        "paymentMethod": "VR",
        "status": "PAGO",
        "isPlanned": false
      }
    },
    {
      "title": "Aporte reserva",
      "action": {
        "type": "create_goal_movement",
        "goalId": "goal-res",
        "goalName": "Reserva de Emergência",
        "monthKey": "2026-12",
        "movementType": "APORTE",
        "amount": 400,
        "description": "Aporte extra",
        "paymentMethod": "Cofrinho"
      }
    },
    {
      "title": "Bloco de foco",
      "action": {
        "type": "create_schedule_block",
        "day": "SEG",
        "startTime": "09:00",
        "durationSlots": 3,
        "title": "Deep Work",
        "category": "TRABALHO"
      }
    },
    {
      "title": "Ação proibida",
      "action": { "type": "delete_account" }
    },
    {
      "title": "ID malicioso",
      "action": { "type": "toggle_habit", "habitId": "<script>", "day": "SEG" }
    }
  ]
}
\`\`\``;

    const parsed = parseAssistantChatResponse(fencedPayload, {
      selectedMonthKey: '2026-12',
      todayIso: '2026-12-27',
    });

    assert.match(parsed.reply, /almoço/i);
    assert.deepEqual(parsed.insights, ['Sua sobra atual cobre o aporte com folga.']);
    assert.equal(parsed.actions.length, 3);
    assert.equal(parsed.rejectedActions, 2);
    assert.equal(parsed.actions[0].action.type, 'create_transaction');
    assert.equal(parsed.actions[1].action.type, 'create_goal_movement');
    assert.equal(parsed.actions[2].action.type, 'create_schedule_block');

    // Resposta em texto puro (sem JSON) não quebra o chat
    const plain = parseAssistantChatResponse('Seu saldo está positivo em R$ 3.850,00.');
    assert.equal(plain.reply, 'Seu saldo está positivo em R$ 3.850,00.');
    assert.equal(plain.actions.length, 0);
  });

  it('gera respostas locais precisas com números reais e propostas no fallback determinístico', () => {
    const { finance, routine } = makeFixture();
    const ctx = buildCompactChatContext({
      finance,
      routine,
      performancePrefs: DEFAULT_PERFORMANCE_PREFS,
      selectedMonthKey: '2026-12',
      todayIso: '2026-12-27',
    });

    const summary = buildLocalChatFallback('Resumo financeiro do mês', ctx);
    assert.match(summary.reply, /6\.000,00/);
    assert.match(summary.reply, /3\.850,00/);

    const quickTx = buildLocalChatFallback('gastei 65 almoço no pix', ctx);
    assert.equal(quickTx.actions.length, 1);
    assert.equal(quickTx.actions[0].action.type, 'create_transaction');
    if (quickTx.actions[0].action.type === 'create_transaction') {
      assert.equal(quickTx.actions[0].action.amount, 65);
      assert.equal(quickTx.actions[0].action.paymentMethod, 'Pix');
    }

    const goals = buildLocalChatFallback('Como estão minhas metas?', ctx);
    assert.match(goals.reply, /Reserva de Emergência/);
    assert.equal(goals.actions.length, 1);
    assert.equal(goals.actions[0].action.type, 'create_goal_movement');

    const training = buildLocalChatFallback('Registrar treino de hoje', ctx);
    assert.equal(training.actions.length, 1);
    assert.equal(training.actions[0].action.type, 'add_plan_item');

    const consistency = buildLocalChatFallback('Ajustar meta de constância para 90%', ctx);
    assert.equal(consistency.actions.length, 1);
    assert.equal(consistency.actions[0].action.type, 'update_consistency_target');
    if (consistency.actions[0].action.type === 'update_consistency_target') {
      assert.equal(consistency.actions[0].action.targetPercent, 90);
    }

    const task = buildLocalChatFallback('Adicionar tarefa da semana: fechar faturas', ctx);
    assert.equal(task.actions.length, 1);
    assert.equal(task.actions[0].action.type, 'create_weekly_task');
  });

  it('valida ações de performance (treinos/estudos/constância), gera pós-ação contextual e evita títulos duplicados', () => {
    const parsed = parseAssistantChatResponse({
      reply: 'Atualizei seu treino, estudo e constância.',
      insights: [],
      actions: [
        {
          action: {
            type: 'toggle_plan_item',
            planId: 'plan-train-1',
            itemId: 'item-1',
            planTitle: 'Treino A',
            itemName: 'Supino reto',
            planType: 'ACADEMIA',
          },
        },
        {
          action: {
            type: 'add_plan_item',
            planType: 'ESTUDO',
            name: 'TypeScript Avançado',
            details: '1h de prática',
            completed: true,
          },
        },
        {
          action: {
            type: 'update_consistency_target',
            targetPercent: 88,
          },
        },
        {
          // Fora do intervalo permitido (10..100) deve ser rejeitado
          action: {
            type: 'update_consistency_target',
            targetPercent: 5,
          },
        },
      ],
    });

    assert.equal(parsed.actions.length, 3);
    assert.equal(parsed.rejectedActions, 1);
    assert.equal(parsed.actions[0].action.type, 'toggle_plan_item');
    assert.equal(parsed.actions[1].action.type, 'add_plan_item');
    assert.equal(parsed.actions[2].action.type, 'update_consistency_target');

    const finPost = buildPostActionMetadata([
      {
        type: 'create_transaction',
        kind: 'EXPENSE',
        description: 'Almoço',
        category: 'Alimentação',
        amount: 45,
        date: '2026-12-27',
        paymentMethod: 'Pix',
        status: 'PAGO',
        isPlanned: false,
        isFixed: false,
      },
    ]);
    assert.deepEqual(finPost.links, [{ href: '/finances', label: 'Ver em Financeiro' }]);
    assert.ok(finPost.followUps.some((f) => f.includes('Alimentação')));
    assert.ok(finPost.followUps.length >= 2 && finPost.followUps.length <= 3);

    const perfPost = buildPostActionMetadata(parsed.actions.map((a) => a.action));
    assert.ok(perfPost.links.some((l) => l.href === '/routine'));
    assert.ok(perfPost.links.some((l) => l.href === '/performance'));

    assert.equal(
      deduplicateConversationTitle('Resumo financeiro do mês', ['Resumo financeiro do mês']),
      'Resumo financeiro do mês (2)',
    );
    assert.equal(
      deduplicateConversationTitle('Resumo financeiro do mês', [
        'Resumo financeiro do mês',
        'Resumo financeiro do mês (2)',
      ]),
      'Resumo financeiro do mês (3)',
    );
  });

  it('valida anexos de imagem de comprovante (JPEG/PNG/WEBP até 4 MB) e rejeita formatos ou tamanhos inválidos', () => {
    const sampleBase64 = Buffer.from('fake-jpeg-receipt-payload-0123456789').toString('base64');

    const okJpg = validateChatImageAttachment(sampleBase64, 'image/jpeg');
    assert.equal(okJpg.ok, true);
    if (okJpg.ok) {
      assert.equal(okJpg.image.mimeType, 'image/jpeg');
      assert.equal(okJpg.image.base64, sampleBase64);
    }

    const okDataUrl = validateChatImageAttachment(
      `data:image/webp;base64,${sampleBase64}`,
      undefined,
    );
    assert.equal(okDataUrl.ok, true);
    if (okDataUrl.ok) {
      assert.equal(okDataUrl.image.mimeType, 'image/webp');
    }

    const badMime = validateChatImageAttachment(sampleBase64, 'image/svg+xml');
    assert.equal(badMime.ok, false);

    const badBase64 = validateChatImageAttachment('not!valid@base64###', 'image/png');
    assert.equal(badBase64.ok, false);

    // > 4 MB em base64 (~5.6 milhões de chars)
    const oversized = 'A'.repeat(5_600_000);
    const tooBig = validateChatImageAttachment(oversized, 'image/jpeg');
    assert.equal(tooBig.ok, false);
  });

  it('suporta delete_transaction com sanitização, prévia local (item único e limpeza) e pós-ação', () => {
    const { finance, routine } = makeFixture();
    const ctx = buildCompactChatContext({
      finance,
      routine,
      performancePrefs: DEFAULT_PERFORMANCE_PREFS,
      selectedMonthKey: '2026-12',
      todayIso: '2026-12-27',
    });

    const parsed = parseAssistantChatResponse({
      reply: 'Preparei a exclusão da despesa de Internet.',
      insights: [],
      actions: [
        {
          action: {
            type: 'delete_transaction',
            kind: 'EXPENSE',
            transactionId: 'exp-2',
            description: 'Internet',
            amount: 150,
            date: '2026-12-28',
            category: 'Assinaturas',
          },
        },
        {
          // ID inválido deve ser rejeitado
          action: {
            type: 'delete_transaction',
            kind: 'EXPENSE',
            transactionId: '<bad id>',
          },
        },
      ],
    });

    assert.equal(parsed.actions.length, 1);
    assert.equal(parsed.rejectedActions, 1);
    assert.equal(parsed.actions[0].action.type, 'delete_transaction');

    const singleFallback = buildLocalChatFallback('apague a despesa Internet', ctx);
    assert.equal(singleFallback.actions.length, 1);
    assert.equal(singleFallback.actions[0].action.type, 'delete_transaction');
    if (singleFallback.actions[0].action.type === 'delete_transaction') {
      assert.equal(singleFallback.actions[0].action.transactionId, 'exp-2');
    }

    const bulkFallback = buildLocalChatFallback('limpe todos os lançamentos do mês', ctx);
    assert.equal(bulkFallback.actions.length, 3);
    assert.ok(bulkFallback.actions.every((a) => a.action.type === 'delete_transaction'));

    const post = buildPostActionMetadata(parsed.actions.map((a) => a.action));
    assert.deepEqual(post.links, [{ href: '/finances', label: 'Ver em Financeiro' }]);
  });
});
