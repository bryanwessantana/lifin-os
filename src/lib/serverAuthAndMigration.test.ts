import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';
import { createEmptyFinanceYearData, createEmptyRoutineWeekData } from './emptyState';
import { buildJsonBackup } from './jsonBackup';
import {
  computePkceChallenge,
  decodeOAuthTransaction,
  encodeOAuthTransaction,
  generatePkcePair,
  generateSessionToken,
  getSessionCookieName,
  hashSessionToken,
  resolveRequestOrigin,
  sanitizeNextPath,
  timingSafeEqualStrings,
} from './server/authPrimitives';
import {
  parseMigrationRequestBody,
  planBackupMigration,
} from './server/backupMigration';

describe('Autenticação Server-Side: Sessão, PKCE e Next Path', () => {
  it('gera token aleatório de sessão e calcula hash SHA-256 determinístico (64 hex)', () => {
    const t1 = generateSessionToken();
    const t2 = generateSessionToken();
    assert.notEqual(t1, t2);
    assert.ok(t1.length >= 43);

    const h1 = hashSessionToken(t1);
    assert.match(h1, /^[0-9a-f]{64}$/);
    assert.equal(h1, createHash('sha256').update(t1, 'utf8').digest('hex'));
    assert.notEqual(h1, hashSessionToken(t2));
    assert.equal(getSessionCookieName(true), '__Host-lifin_session');
    assert.equal(getSessionCookieName(false), 'lifin_session');
  });

  it('gera par PKCE S256 válido conforme RFC 7636', () => {
    const { codeVerifier, codeChallenge } = generatePkcePair();
    assert.ok(codeVerifier.length >= 43);
    assert.equal(codeChallenge, computePkceChallenge(codeVerifier));
    assert.doesNotMatch(codeChallenge, /[+/=]/);
    assert.equal(timingSafeEqualStrings('abc', 'abc'), true);
    assert.equal(timingSafeEqualStrings('abc', 'abd'), false);
    assert.equal(timingSafeEqualStrings('abc', 'abcd'), false);
  });

  it('assina, valida, expira e rejeita adulteração no cookie de transação OAuth', () => {
    const secret = 'test-signing-secret-with-more-than-16-chars';
    const now = 1_700_000_000_000;
    const raw = encodeOAuthTransaction(
      {
        provider: 'google',
        state: 'state-123',
        codeVerifier: 'verifier-456',
        next: '/finances',
        redirectUri: 'https://www.lifinos.app/api/oauth/callback/google',
        requestedScopes: ['identity'],
        createdAt: now,
      },
      secret,
    );

    const valid = decodeOAuthTransaction(raw, { secret, nowMs: now + 11 * 60_000 });
    assert.ok(valid);
    assert.equal(valid.provider, 'google');
    assert.equal(valid.state, 'state-123');
    assert.equal(valid.next, '/finances');
    assert.equal(valid.redirectUri, 'https://www.lifinos.app/api/oauth/callback/google');

    // Expirado (> 15 min)
    assert.equal(decodeOAuthTransaction(raw, { secret, nowMs: now + 16 * 60_000 }), null);
    // Assinatura adulterada
    assert.equal(decodeOAuthTransaction(`${raw}x`, { secret, nowMs: now + 1000 }), null);
    // Segredo errado
    assert.equal(
      decodeOAuthTransaction(raw, { secret: 'different-secret-1234567890', nowMs: now + 1000 }),
      null,
    );
  });

  it('resolve a origem consistente da requisição via x-forwarded-host/proto (evita mismatch www/preview)', () => {
    const vercelReq = {
      url: 'http://internal/api/auth/start/google',
      headers: new Headers({
        'x-forwarded-host': 'www.lifinos.app',
        'x-forwarded-proto': 'https',
      }),
    };
    assert.equal(resolveRequestOrigin(vercelReq), 'https://www.lifinos.app');

    const localReq = {
      url: 'http://localhost:3000/api/auth/start/google',
      headers: new Headers({
        host: 'localhost:3000',
      }),
    };
    assert.equal(resolveRequestOrigin(localReq), 'http://localhost:3000');
  });

  it('sanitiza nextPath contra open redirect e loop de login', () => {
    assert.equal(sanitizeNextPath('/finances'), '/finances');
    assert.equal(sanitizeNextPath('/settings/integrations?tab=1'), '/settings/integrations?tab=1');
    assert.equal(sanitizeNextPath('/'), '/home');
    assert.equal(sanitizeNextPath('//evil.com'), '/home');
    assert.equal(sanitizeNextPath('https://evil.com/phish'), '/home');
    assert.equal(sanitizeNextPath('/\\evil.com'), '/home');
    assert.equal(sanitizeNextPath('/login'), '/home');
    assert.equal(sanitizeNextPath('/login?next=/finances'), '/home');
    assert.equal(sanitizeNextPath('/ok\r\nSet-Cookie: x=1'), '/home');
    assert.equal(sanitizeNextPath(null), '/home');
  });
});

describe('Migração de Backup JSON -> PostgreSQL', () => {
  function sampleBackup() {
    const financeData = createEmptyFinanceYearData(2026);
    financeData.goals = [
      {
        id: 'local-goal-1',
        name: 'Viagem Europa',
        category: 'Lazer',
        targetAmount: 15000,
        initialBalance: 2000,
        deadlineMonth: '2027-06',
        priority: 'ALTA',
        color: '#22d3ee',
        movements: [
          {
            id: 'local-mov-1',
            goalId: 'local-goal-1',
            monthKey: '2026-12',
            date: '2026-12-10',
            type: 'APORTE',
            amount: 2027,
            description: 'Aporte Viagem Europa',
            paymentMethod: 'Pix',
          },
        ],
      },
    ];
    financeData.months['2026-12'].incomes = [
      {
        id: 'local-inc-1',
        monthKey: '2026-12',
        description: 'Salário',
        category: 'Salário',
        amount: 5500,
        date: '2026-12-05',
        paymentMethod: 'Pix',
        status: 'PAGO',
        isPlanned: true,
      },
    ];
    financeData.months['2026-12'].expenses = [
      {
        id: 'local-exp-1',
        monthKey: '2026-12',
        description: 'Viagem Europa',
        category: 'Reserva / Metas',
        amount: 2027,
        dueDate: '2026-12-10',
        paidDate: '2026-12-10',
        paymentMethod: 'Pix',
        status: 'PAGO',
        isPlanned: true,
        isFixed: false,
        goalId: 'local-goal-1',
        goalMovementId: 'local-mov-1',
      },
    ];

    const routineData = createEmptyRoutineWeekData();
    routineData.dailyTasks = [
      {
        id: 'local-hab-1',
        order: 1,
        title: 'Treino',
        category: 'TREINO_SAUDE',
        targetDaysPerWeek: 5,
        days: { SEG: true, TER: false, QUA: true, QUI: false, SEX: true, SAB: false, DOM: false },
      },
    ];
    routineData.weeklyTasks = [
      {
        id: 'local-wt-1',
        title: 'Revisar finanças',
        category: 'PLANEJAMENTO',
        targetCount: 1,
        completedCount: 1,
        progressPercent: 100,
        isCompleted: true,
        priority: 'ALTA',
      },
    ];
    routineData.blocks = [
      {
        id: 'local-blk-1',
        day: 'SEG',
        startTime: '07:00',
        durationSlots: 2,
        title: 'Academia',
        category: 'TREINO_SAUDE',
      },
    ];
    routineData.trainingAndStudyPlans = [
      {
        id: 'plan-gym',
        title: 'Treino A',
        type: 'ACADEMIA',
        scheduleDays: ['SEG', 'QUA'],
        durationMinutes: 60,
        focus: 'Hipertrofia',
        items: [{ id: 'it-1', name: 'Supino reto', details: '4x10', completed: true }],
      },
      {
        id: 'plan-study',
        title: 'Inglês',
        type: 'ESTUDO',
        scheduleDays: ['TER', 'QUI'],
        durationMinutes: 45,
        focus: 'Conversação',
        items: [{ id: 'it-2', name: 'Listening 30m', details: 'Podcast', completed: false }],
      },
    ];
    routineData.performanceGoals = [
      {
        id: 'pg-1',
        title: 'Certificação AWS',
        area: 'CARREIRA_TECH',
        metricLabel: 'Simulados',
        currentValue: 3,
        targetValue: 10,
        unit: 'simulados',
        deadline: '2027-03-01',
        status: 'EM_ANDAMENTO',
      },
    ];

    return buildJsonBackup({
      financeData,
      routineData,
      accountProfile: {
        displayName: 'Santt',
        avatarInitials: 'SA',
        avatarUrl: 'https://cdn.example.com/avatar.jpg',
        avatarDataUrl: 'data:image/jpeg;base64,AAAA',
        timezone: 'America/Sao_Paulo',
        currency: 'BRL',
      },
    });
  }

  it('valida payload bruto em modo merge (padrão) e replace e rejeita entradas inválidas', () => {
    const backup = sampleBackup();
    const wrapped = parseMigrationRequestBody(JSON.stringify({ mode: 'replace', backup }));
    assert.equal(wrapped.ok, true);
    if (wrapped.ok) assert.equal(wrapped.mode, 'replace');

    const direct = parseMigrationRequestBody(JSON.stringify(backup));
    assert.equal(direct.ok, true);
    if (direct.ok) assert.equal(direct.mode, 'merge');

    const badMode = parseMigrationRequestBody(JSON.stringify({ mode: 'drop', backup }));
    assert.equal(badMode.ok, false);

    const badJson = parseMigrationRequestBody('{ quebrado');
    assert.equal(badJson.ok, false);
  });

  it('remapeia IDs locais para UUIDs preservando vínculos goal_id/goal_movement_id, habit_logs e treino/estudo', () => {
    let seq = 0;
    const makeId = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`;
    const userId = '11111111-1111-4111-8111-111111111111';

    const plan = planBackupMigration(sampleBackup(), userId, {
      activeWeekStartDate: '2026-12-21',
      makeId,
    });

    assert.equal(plan.goals.length, 1);
    assert.equal(plan.goalMovements.length, 1);
    assert.equal(plan.transactions.length, 2);

    const newGoalId = plan.goals[0].id;
    const newMovId = plan.goalMovements[0].id;
    assert.notEqual(newGoalId, 'local-goal-1');
    assert.equal(plan.goalMovements[0].goalId, newGoalId);

    const linkedExpense = plan.transactions.find((t) => t.kind === 'EXPENSE');
    assert.ok(linkedExpense);
    assert.equal(linkedExpense.goalId, newGoalId);
    assert.equal(linkedExpense.goalMovementId, newMovId);
    assert.equal(linkedExpense.userId, userId);

    // habit_logs normalizados a partir de SEG/QUA/SEX da semana 2026-12-21
    assert.equal(plan.dailyHabits.length, 1);
    assert.deepEqual(
      plan.habitLogs.map((l) => l.logDate),
      ['2026-12-21', '2026-12-23', '2026-12-25'],
    );
    assert.ok(plan.habitLogs.every((l) => l.habitId === plan.dailyHabits[0].id));

    // Separação training_items vs study_items
    assert.equal(plan.trainingItems.length, 1);
    assert.equal(plan.trainingItems[0].planType, 'ACADEMIA');
    assert.equal(plan.studyItems.length, 1);
    assert.equal(plan.studyItems[0].name, 'Listening 30m');

    // Validação de segurança de avatar
    assert.equal(plan.profileUpdate?.avatarUrl, 'https://cdn.example.com/avatar.jpg');
    assert.ok(plan.warnings.some((w) => /Foto local/.test(w)));

    // Rejeita URL de avatar insegura
    const unsafeBackup = sampleBackup();
    unsafeBackup.data.accountProfile = {
      displayName: 'Test',
      avatarUrl: 'javascript:alert(1)',
    };
    const unsafePlan = planBackupMigration(unsafeBackup, userId, { makeId });
    assert.equal(unsafePlan.profileUpdate?.avatarUrl, undefined);
    assert.ok(unsafePlan.warnings.some((w) => /avatarUrl ignorada/.test(w)));
  });
});
