import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { describeSession } from './authProviders';
import { getMonthLabel, getMonthShortName } from './months';
import { mapDatabaseBootstrapToLifeOs } from './server/bootstrapMapper';
import {
  computeLogDateFromWeek,
  validateDailyHabitCreate,
  validateGoalCreate,
  validateGoalMovementCreate,
  validateHabitLogToggle,
  validatePerformanceGoalCreate,
  validatePreferencesPatch,
  validateScheduleBlockCreate,
  validateStudyItemCreate,
  validateTrainingItemCreate,
  validateTransactionCreate,
  validateTransactionPatch,
  validateWeeklyTaskCreate,
} from './server/dataValidation';

const SAMPLE_UUID = '11111111-1111-4111-8111-111111111111';
const GOAL_UUID = '22222222-2222-4222-8222-222222222222';
const MOV_UUID = '33333333-3333-4333-8333-333333333333';
const HABIT_UUID = '44444444-4444-4444-8444-444444444444';

describe('Validadores CRUD (/api/data/*)', () => {
  it('valida criação e edição de transações rejeitando datas/valores/UUIDs inválidos', () => {
    const ok = validateTransactionCreate({
      id: SAMPLE_UUID,
      kind: 'EXPENSE',
      description: 'Internet do celular',
      category: 'Assinaturas',
      amount: 150,
      transactionDate: '2026-12-10',
      paymentMethod: 'Débito',
      status: 'PAGO',
      isPlanned: true,
      isFixed: true,
    });
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.data.monthKey, '2026-12');
      assert.equal(ok.data.amount, '150.00');
      assert.equal(ok.data.paidDate, '2026-12-10');
    }

    assert.equal(
      validateTransactionCreate({
        kind: 'INVALID',
        description: 'x',
        category: 'Outros',
        amount: 10,
        transactionDate: '2026-12-10',
        paymentMethod: 'Pix',
      }).ok,
      false,
    );
    assert.equal(
      validateTransactionCreate({
        kind: 'EXPENSE',
        description: 'x',
        category: 'Outros',
        amount: -5,
        transactionDate: '2026-12-10',
        paymentMethod: 'Pix',
      }).ok,
      false,
    );
    assert.equal(validateTransactionPatch({ id: 'not-a-uuid', amount: 10 }).ok, false);
    assert.equal(validateTransactionPatch({ id: SAMPLE_UUID }).ok, false);
  });

  it('valida metas, movimentações, tarefas, hábitos, logs, blocos, treino/estudo e metas de performance', () => {
    assert.equal(
      validateGoalCreate({ name: 'Reserva', targetAmount: 15000, priority: 'ALTA' }).ok,
      true,
    );
    assert.equal(
      validateGoalCreate({ name: 'X', targetAmount: 100, deadlineMonth: '2026-13' }).ok,
      false,
    );
    assert.equal(
      validateGoalMovementCreate({
        goalId: GOAL_UUID,
        date: '2026-12-10',
        type: 'APORTE',
        amount: 500,
        description: 'Aporte mensal',
      }).ok,
      true,
    );
    assert.equal(
      validateGoalMovementCreate({
        goalId: GOAL_UUID,
        date: '2026-12-10',
        type: 'APORTE',
        amount: 0,
        description: 'Inválido',
      }).ok,
      false,
    );

    assert.equal(
      validateWeeklyTaskCreate({
        weekStartDate: '2026-12-21',
        title: 'Estudar Drizzle',
        targetCount: 3,
      }).ok,
      true,
    );
    assert.equal(validateDailyHabitCreate({ title: 'Ler 20min', targetDaysPerWeek: 5 }).ok, true);

    const logOk = validateHabitLogToggle({
      habitId: HABIT_UUID,
      weekStartDate: '2026-12-21',
      dayOfWeek: 'QUA',
      completed: true,
    });
    assert.equal(logOk.ok, true);
    if (logOk.ok) {
      assert.equal(logOk.data.logDate, '2026-12-23');
      assert.equal(computeLogDateFromWeek('2026-12-21', 'DOM'), '2026-12-27');
    }

    assert.equal(
      validateScheduleBlockCreate({
        day: 'SEG',
        startTime: '07:30',
        durationSlots: 4,
        title: 'Deep Work',
      }).ok,
      true,
    );
    assert.equal(
      validateScheduleBlockCreate({
        day: 'SEG',
        startTime: '07:15',
        durationSlots: 2,
        title: 'Slot inválido',
      }).ok,
      false,
    );

    assert.equal(
      validateTrainingItemCreate({ planTitle: 'Push', planType: 'ACADEMIA', name: 'Supino' }).ok,
      true,
    );
    assert.equal(
      validateStudyItemCreate({ planTitle: 'Inglês', name: 'Shadowing 20m' }).ok,
      true,
    );
    assert.equal(
      validatePerformanceGoalCreate({
        title: 'Certificação',
        area: 'CARREIRA_TECH',
        targetValue: 10,
        deadline: '2027-03-01',
      }).ok,
      true,
    );
  });

  it('valida preferências (camelCase e snake_case) e bloqueia avatarUrl insegura', () => {
    const ok = validatePreferencesPatch({
      weekly_weight: 60,
      daily_weight: 40,
      consistency_target_percent: 80,
      theme: 'dark',
      displayName: 'Santt',
      avatarUrl: 'https://lh3.googleusercontent.com/a/photo',
    });
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.data.preferences.weeklyWeight, 60);
      assert.equal(ok.data.preferences.dailyWeight, 40);
      assert.equal(ok.data.preferences.consistencyTargetPercent, 80);
      assert.equal(ok.data.profile.displayName, 'Santt');
    }

    const badAvatar = validatePreferencesPatch({ avatarUrl: 'javascript:alert(1)' });
    assert.equal(badAvatar.ok, false);

    const badConsistency = validatePreferencesPatch({ consistencyTargetPercent: 5 });
    assert.equal(badConsistency.ok, false);
  });
});

describe('Mapeamento do Bootstrap PostgreSQL -> LifeOsContext', () => {
  it('hidrata finanças, metas, rotina, habit_logs, treino/estudo, preferências e assinatura', () => {
    const hydrated = mapDatabaseBootstrapToLifeOs(
      {
        user: {
          id: SAMPLE_UUID,
          email: 'santt@gmail.com',
          displayName: 'Santt',
          avatarInitials: 'SA',
          avatarUrl: 'https://cdn.example.com/u.jpg',
        },
        goals: [
          {
            id: GOAL_UUID,
            name: 'Viagem Europa',
            category: 'Lazer',
            targetAmount: '15000.00',
            initialBalance: '2000.00',
            deadlineMonth: '2027-06',
            priority: 'ALTA',
            color: '#22d3ee',
            notes: null,
          },
        ],
        goalMovements: [
          {
            id: MOV_UUID,
            goalId: GOAL_UUID,
            monthKey: '2026-12',
            date: '2026-12-10',
            type: 'APORTE',
            amount: '2027.00',
            description: 'Aporte Viagem Europa',
            paymentMethod: 'Pix',
          },
        ],
        transactions: [
          {
            id: '55555555-5555-4555-8555-555555555555',
            kind: 'INCOME',
            monthKey: '2026-12',
            description: 'Salário',
            category: 'Salário',
            amount: '6000.00',
            transactionDate: '2026-12-05',
            paidDate: '2026-12-05',
            paymentMethod: 'Pix',
            status: 'PAGO',
            isPlanned: true,
            isFixed: false,
            fixedBillKey: null,
            goalId: null,
            goalMovementId: null,
            installmentCurrent: null,
            installmentTotal: null,
            notes: null,
          },
          {
            id: '66666666-6666-4666-8666-666666666666',
            kind: 'EXPENSE',
            monthKey: '2026-12',
            description: 'Viagem Europa',
            category: 'Reserva / Metas',
            amount: '2027.00',
            transactionDate: '2026-12-10',
            paidDate: '2026-12-10',
            paymentMethod: 'Pix',
            status: 'PAGO',
            isPlanned: true,
            isFixed: false,
            fixedBillKey: null,
            goalId: GOAL_UUID,
            goalMovementId: MOV_UUID,
            installmentCurrent: null,
            installmentTotal: null,
            notes: null,
          },
        ],
        monthlyTemplates: [],
        weeklyTasks: [
          {
            id: '77777777-7777-4777-8777-777777777777',
            weekStartDate: '2026-12-21',
            title: 'Fechar mês',
            category: 'PLANEJAMENTO',
            day: 'SEX',
            targetCount: 1,
            completedCount: 1,
            progressPercent: 100,
            isCompleted: true,
            priority: 'ALTA',
            notes: null,
          },
        ],
        dailyHabits: [
          {
            id: HABIT_UUID,
            sortOrder: 1,
            title: 'Academia',
            category: 'TREINO_SAUDE',
            targetDaysPerWeek: 5,
            isActive: true,
          },
        ],
        habitLogs: [
          {
            id: '88888888-8888-4888-8888-888888888888',
            habitId: HABIT_UUID,
            weekStartDate: '2026-12-21',
            logDate: '2026-12-21',
            dayOfWeek: 'SEG',
            completed: true,
          },
          {
            id: '99999999-9999-4999-8999-999999999999',
            habitId: HABIT_UUID,
            weekStartDate: '2026-12-21',
            logDate: '2026-12-23',
            dayOfWeek: 'QUA',
            completed: true,
          },
        ],
        scheduleBlocks: [
          {
            id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            weekStartDate: null,
            day: 'SEG',
            startTime: '07:00',
            durationSlots: 2,
            title: 'Treino',
            category: 'TREINO_SAUDE',
            notes: null,
          },
        ],
        trainingItems: [
          {
            id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
            planTitle: 'Treino A',
            planType: 'ACADEMIA',
            scheduleDays: ['SEG', 'QUA'],
            durationMinutes: 60,
            focus: 'Força',
            name: 'Supino reto',
            details: '4x10',
            completed: true,
            sortOrder: 0,
          },
        ],
        studyItems: [
          {
            id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
            planTitle: 'Inglês',
            scheduleDays: ['TER'],
            durationMinutes: 45,
            focus: 'Listening',
            name: 'Podcast',
            details: '30m',
            completed: false,
            sortOrder: 0,
          },
        ],
        performanceGoals: [
          {
            id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
            title: 'AWS SAA',
            area: 'CARREIRA_TECH',
            metricLabel: 'Simulados',
            currentValue: '4.00',
            targetValue: '10.00',
            unit: 'simulados',
            deadline: '2027-03-01',
            status: 'EM_ANDAMENTO',
          },
        ],
        userPreferences: {
          timezone: 'America/Sao_Paulo',
          currency: 'BRL',
          theme: 'light',
          density: 'compact',
          consistencyTargetPercent: 80,
          weeklyWeight: 60,
          dailyWeight: 40,
          monthlySavingsTarget: '1500.00',
          scheduleStartTime: '06:00',
          scheduleEndTime: '22:00',
          dashboardConfig: {},
          routineCategories: {
            ESTUDOS: { label: 'Entregas', color: '#111111' },
            __daily: { ESTUDOS: { label: 'Leitura', color: '#222222' } },
          },
          roadmap: [],
        },
        subscription: {
          planTier: 'full',
          billingCycle: 'annual',
          aiCopilotEnabled: true,
          customFeatures: [],
        },
      },
      { currentMonthKey: '2026-12', currentWeekStartDate: '2026-12-21' },
    );

    assert.equal(hydrated.financeData.months['2026-12'].incomes[0].amount, 6000);
    assert.equal(hydrated.financeData.months['2026-12'].expenses[0].goalId, GOAL_UUID);
    assert.equal(hydrated.financeData.goals[0].movements[0].amount, 2027);
    assert.equal(hydrated.routineData.dailyTasks[0].days.SEG, true);
    assert.equal(hydrated.routineData.dailyTasks[0].days.QUA, true);
    assert.equal(hydrated.routineData.dailyTasks[0].days.TER, false);
    assert.equal(hydrated.routineData.trainingAndStudyPlans.length, 2);
    assert.deepEqual(Object.keys(hydrated.routineData.categories), ['ESTUDOS']);
    assert.equal(hydrated.routineData.categories.ESTUDOS.label, 'Entregas');
    assert.equal(hydrated.routineData.dailyCategories?.ESTUDOS.label, 'Leitura');
    assert.equal(hydrated.performancePrefs.weeklyWeight, 60);
    assert.equal(hydrated.performancePrefs.dailyWeight, 40);
    assert.equal(hydrated.performancePrefs.monthlySavingsTarget, 1500);
    assert.equal(hydrated.planSubscription.simulated, false);
    assert.equal(hydrated.planSubscription.billingCycle, 'annual');
    assert.equal(hydrated.theme, 'light');
    assert.equal(hydrated.density, 'compact');

    assert.equal(
      describeSession({
        mode: 'oauth',
        provider: 'google',
        email: 'santt@gmail.com',
        isAuthenticated: true,
        simulated: false,
      }),
      'Google · Neon Sync',
    );
  });

  it('aceita avatarUrl customizado (data:image/jpeg) ou remoção explícita (null) e formata meses em EN-US', () => {
    const customDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';
    const withPhoto = validatePreferencesPatch({ avatarUrl: customDataUrl });
    assert.equal(withPhoto.ok, true);
    if (withPhoto.ok) {
      assert.equal(withPhoto.data.profile.avatarUrl, customDataUrl);
    }

    const removed = validatePreferencesPatch({ avatarUrl: null });
    assert.equal(removed.ok, true);
    if (removed.ok) {
      assert.equal(removed.data.profile.avatarUrl, null);
    }

    const rejected = validatePreferencesPatch({ avatarUrl: 'javascript:alert(1)' });
    assert.equal(rejected.ok, false);

    assert.equal(getMonthLabel('2026-12', 'en'), 'December 2026');
    assert.equal(getMonthLabel('2026-12', 'pt-BR'), 'Dezembro 2026');
    assert.equal(getMonthShortName('12', 'en'), 'Dec');
  });
});
