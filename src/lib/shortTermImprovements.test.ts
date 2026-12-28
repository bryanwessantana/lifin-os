import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calculatePeriodAdherenceSnapshots } from './calculations';
import { calculateDueAlerts, classifyDueDate, formatDueBadgeText } from './dueAlerts';
import { buildJsonBackup, mergeBackupData, parseJsonBackup } from './jsonBackup';
import {
  calculateBillingPrice,
  calculateSubscriptionPriceBrl,
  getCheaperPlanRecommendation,
  getEntitlements,
  toggleCustomFeatureWithDependencies,
} from './plans';
import { DEFAULT_PERFORMANCE_PREFS } from '@/types/performance';
import {
  calculateRoutineConsistencyStreak,
  switchRoutineWeek,
  upsertWeekSnapshot,
} from './routineHistory';
import { finance2026Mock } from '@/mocks/finance2026';
import { routine2026Mock } from '@/mocks/routine2026';
import type { ExpenseItem } from '@/types/finance';
import type { RoutineWeekData } from '@/types/routine';

describe('Routine week history', () => {
  it('preserves previous week snapshot when rolling over and restores when switching back', () => {
    const baseRoutine: RoutineWeekData = {
      ...routine2026Mock,
      weekLabel: 'Semana de 07/12/2026',
      weeklyTasks: routine2026Mock.weeklyTasks.map((t, idx) =>
        idx === 0
          ? { ...t, completedCount: t.targetCount, progressPercent: 100, isCompleted: true }
          : { ...t, completedCount: 0, progressPercent: 0, isCompleted: false },
      ),
    };

    const nextWeek = switchRoutineWeek(
      baseRoutine,
      '2026-12-07',
      '2026-12-14',
      { rollover: true },
    );

    assert.ok(nextWeek.weekHistory?.['2026-12-07']);
    assert.ok(nextWeek.weekHistory?.['2026-12-14']);
    // Tarefa concluída da semana anterior não vai para a nova no rollover
    assert.equal(
      nextWeek.weeklyTasks.some((t) => t.id === baseRoutine.weeklyTasks[0].id),
      false,
    );
    // Hábitos diários são zerados na nova semana
    assert.equal(
      nextWeek.dailyTasks.every((h) => Object.values(h.days).every((v) => !v)),
      true,
    );

    // Voltar para 2026-12-07 restaura a tarefa concluída e os hábitos daquela semana
    const restored = switchRoutineWeek(nextWeek, '2026-12-14', '2026-12-07');
    assert.equal(restored.weeklyTasks.length, baseRoutine.weeklyTasks.length);
    assert.equal(restored.weeklyTasks[0].isCompleted, true);
  });

  it('computes consistency streak and quarterly adherence from real weekHistory', () => {
    let routine: RoutineWeekData = {
      ...routine2026Mock,
      roadmap: [],
      weeklyTasks: [
        {
          id: 't1',
          title: 'Estudar',
          category: 'ESTUDOS',
          targetCount: 1,
          completedCount: 1,
          progressPercent: 100,
          isCompleted: true,
          priority: 'ALTA',
        },
      ],
      dailyTasks: [
        {
          id: 'h1',
          title: 'Leitura',
          category: 'ESTUDOS',
          targetDaysPerWeek: 7,
          order: 1,
          days: { SEG: true, TER: true, QUA: true, QUI: true, SEX: true, SAB: true, DOM: true },
        },
      ],
    };

    routine = upsertWeekSnapshot(routine, '2026-01-05');
    routine = upsertWeekSnapshot(routine, '2026-01-12');

    const streak = calculateRoutineConsistencyStreak(routine, '2026-01-19', 60);
    assert.equal(streak.totalRecordedWeeks, 3);
    assert.equal(streak.consecutiveWeeks, 3);

    const adherence = calculatePeriodAdherenceSnapshots(routine);
    assert.equal(adherence.quarterlySeries[0].label, 'Q1');
    assert.equal(adherence.quarterlySeries[0].percent, 100);
  });
});

describe('Due alerts', () => {
  const sampleExpenses: ExpenseItem[] = [
    {
      id: 'e-overdue',
      monthKey: '2026-12',
      description: 'Aluguel',
      category: 'Moradia',
      amount: 1500,
      dueDate: '2026-12-05',
      paymentMethod: 'Pix',
      status: 'PENDENTE',
      isPlanned: true,
      isFixed: true,
    },
    {
      id: 'e-soon',
      monthKey: '2026-12',
      description: 'Internet',
      category: 'Assinaturas',
      amount: 120,
      dueDate: '2026-12-10',
      paymentMethod: 'Boleto',
      status: 'PENDENTE',
      isPlanned: true,
      isFixed: true,
    },
    {
      id: 'e-paid',
      monthKey: '2026-12',
      description: 'Energia',
      category: 'Moradia',
      amount: 200,
      dueDate: '2026-12-01',
      paymentMethod: 'Pix',
      status: 'PAGO',
      isPlanned: true,
      isFixed: true,
    },
  ];

  it('classifies overdue, due soon, and ignores paid items', () => {
    const summary = calculateDueAlerts(sampleExpenses, '2026-12-08', 3);
    assert.equal(summary.overdue.length, 1);
    assert.equal(summary.overdueTotal, 1500);
    assert.equal(summary.dueSoon.length, 1);
    assert.equal(summary.dueSoonTotal, 120);
    assert.equal(classifyDueDate('2026-12-15', '2026-12-08', 3), 'ON_TRACK');
    assert.equal(formatDueBadgeText('2026-12-05', '2026-12-08').label, 'Vencida há 3 dias');
    assert.equal(formatDueBadgeText('2026-12-08', '2026-12-08').label, 'Vence hoje');
  });
});

describe('JSON full backup', () => {
  it('builds, validates, rejects invalid payloads, and merges safely', () => {
    const backup = buildJsonBackup({
      financeData: finance2026Mock,
      routineData: routine2026Mock,
    });
    const parsed = parseJsonBackup(JSON.stringify(backup));
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.equal(parsed.summary.goalsCount, finance2026Mock.goals.length);
      const merged = mergeBackupData(
        { financeData: finance2026Mock, routineData: routine2026Mock },
        parsed.backup,
      );
      assert.equal(merged.routineData.weeklyTasks.length, routine2026Mock.weeklyTasks.length);
    }

    const wrongApp = parseJsonBackup(JSON.stringify({ app: 'other', schemaVersion: 1 }));
    assert.equal(wrongApp.ok, false);

    const invalidJson = parseJsonBackup('{broken');
    assert.equal(invalidJson.ok, false);
  });
});

describe('Custom plan builder & pricing', () => {
  it('enables base dependency when selecting goals or monthPlanning, and removes dependents when disabling finance', () => {
    const added = toggleCustomFeatureWithDependencies([], 'goals', true);
    assert.deepEqual(added.features, ['finance', 'goals']);
    assert.deepEqual(added.autoAdded, ['finance']);
    assert.ok(added.message);

    const withPlanning = toggleCustomFeatureWithDependencies(added.features, 'monthPlanning', true);
    assert.deepEqual(withPlanning.features, ['finance', 'goals', 'monthPlanning']);

    const removed = toggleCustomFeatureWithDependencies(withPlanning.features, 'finance', false);
    assert.deepEqual(removed.features, []);
    assert.deepEqual(removed.autoRemoved, ['goals', 'monthPlanning']);
    assert.ok(removed.message);
  });

  it('computes custom plan pricing and entitlements accurately', () => {
    const sub = {
      planTier: 'custom' as const,
      customFeatures: ['goals' as const],
      addOns: { aiCopilot: true },
      simulated: true,
    };
    const ent = getEntitlements(sub);
    assert.equal(ent.can('finance'), true);
    assert.equal(ent.can('goals'), true);
    assert.equal(ent.can('routine'), false);
    assert.equal(ent.can('aiAssistant'), true);
    // finance (14.9) + goals (5.9) + aiCopilot (14.9) = 35.7
    assert.equal(calculateSubscriptionPriceBrl(sub), 35.7);

    const annual = calculateBillingPrice(35.7, 'annual');
    assert.equal(annual.discountPercent, 20);
    assert.equal(annual.monthlyEquivalentBrl, 28.56);
    assert.equal(annual.annualTotalBrl, 342.72);

    // Plano Apenas Finanças (R$ 24,90/mês) no ciclo anual (-20%): R$ 19,92/mês · R$ 239,04/ano
    const financeAnnual = calculateBillingPrice(24.9, 'annual');
    assert.equal(financeAnnual.monthlyEquivalentBrl, 19.92);
    assert.equal(financeAnnual.annualTotalBrl, 239.04);

    assert.equal(DEFAULT_PERFORMANCE_PREFS.monthlySavingsTarget, 0);
  });

  it('recommends a cheaper ready-made plan when custom selection exceeds it', () => {
    // Todos os 5 módulos no personalizado = R$ 47,50 vs. Completo = R$ 29,90 (economia R$ 17,60/mês)
    const allFiveMonthly = getCheaperPlanRecommendation({
      planTier: 'custom',
      customFeatures: ['finance', 'goals', 'monthPlanning', 'routine', 'performance'],
      addOns: { aiCopilot: true },
      billingCycle: 'monthly',
      simulated: false,
    });
    assert.ok(allFiveMonthly);
    assert.equal(allFiveMonthly.recommendedTier, 'full');
    assert.equal(allFiveMonthly.planName, 'Completo');
    assert.equal(allFiveMonthly.currentMonthlyEquivalentBrl, 62.4);
    assert.equal(allFiveMonthly.recommendedMonthlyEquivalentBrl, 44.8);
    assert.equal(allFiveMonthly.savingsPerMonthBrl, 17.6);
    assert.equal(allFiveMonthly.savingsPerYearBrl, 211.2);

    // No ciclo anual (-20%): 49,92 vs 35,84 -> economia de R$ 14,08/mês (R$ 168,96/ano)
    const allFiveAnnual = getCheaperPlanRecommendation({
      planTier: 'custom',
      customFeatures: ['finance', 'goals', 'monthPlanning', 'routine', 'performance'],
      addOns: { aiCopilot: true },
      billingCycle: 'annual',
      simulated: false,
    });
    assert.ok(allFiveAnnual);
    assert.equal(allFiveAnnual.recommendedTier, 'full');
    assert.equal(allFiveAnnual.savingsPerMonthBrl, 14.08);
    assert.equal(allFiveAnnual.savingsPerYearBrl, 168.96);

    // 3 módulos financeiros = R$ 26,70 vs. Apenas Finanças = R$ 24,90 (economia R$ 1,80/mês)
    const financeThree = getCheaperPlanRecommendation({
      planTier: 'custom',
      customFeatures: ['finance', 'goals', 'monthPlanning'],
      addOns: { aiCopilot: false },
      billingCycle: 'monthly',
      simulated: false,
    });
    assert.ok(financeThree);
    assert.equal(financeThree.recommendedTier, 'finance');
    assert.equal(financeThree.savingsPerMonthBrl, 1.8);

    // Rotina + Performance = R$ 20,80 vs. Rotina & Performance = R$ 19,90 (economia R$ 0,90/mês)
    const routineTwo = getCheaperPlanRecommendation({
      planTier: 'custom',
      customFeatures: ['routine', 'performance'],
      addOns: { aiCopilot: false },
      billingCycle: 'monthly',
      simulated: false,
    });
    assert.ok(routineTwo);
    assert.equal(routineTwo.recommendedTier, 'routine');
    assert.equal(routineTwo.savingsPerMonthBrl, 0.9);

    // Combinação personalizada mais barata que qualquer plano pronto -> sem recomendação
    assert.equal(
      getCheaperPlanRecommendation({
        planTier: 'custom',
        customFeatures: ['finance', 'routine'],
        addOns: { aiCopilot: false },
        billingCycle: 'monthly',
        simulated: false,
      }),
      null,
    );

    // Plano pronto já selecionado -> sem recomendação
    assert.equal(
      getCheaperPlanRecommendation({
        planTier: 'full',
        addOns: { aiCopilot: true },
        billingCycle: 'monthly',
        simulated: false,
      }),
      null,
    );
  });
});
