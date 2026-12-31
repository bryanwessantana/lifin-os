import { eq } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@/db';
import {
  dailyHabits,
  datedMilestones,
  goalMovements,
  goals,
  habitLogs,
  performanceGoals,
  scheduleBlocks,
  studyItems,
  trainingItems,
  transactions,
  userPreferences,
  users,
  weeklyTasks,
} from '@/db/schema';
import { MAX_BACKUP_JSON_BYTES } from '@/lib/jsonBackup';
import { requireSession } from '@/lib/server/auth';
import { loadDatedMilestones, withOutdatedSchemaFallback } from '@/lib/server/datedMilestones';
import {
  buildDatedMilestoneDedupeKey,
  buildGoalDedupeKey,
  buildGoalMovementDedupeKey,
  buildHabitDedupeKey,
  buildPerfGoalDedupeKey,
  buildPlanItemDedupeKey,
  buildScheduleBlockDedupeKey,
  buildTransactionDedupeKey,
  buildWeeklyTaskDedupeKey,
  parseMigrationRequestBody,
  planBackupMigration,
  type MigrationCounts,
} from '@/lib/server/backupMigration';

function emptyCounts(): MigrationCounts {
  return {
    goals: 0,
    goal_movements: 0,
    transactions: 0,
    weekly_tasks: 0,
    daily_habits: 0,
    habit_logs: 0,
    schedule_blocks: 0,
    dated_milestones: 0,
    training_items: 0,
    study_items: 0,
    performance_goals: 0,
    user_preferences: 0,
  };
}

export async function POST(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const userId = auth.session.userId;

  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > MAX_BACKUP_JSON_BYTES) {
    return NextResponse.json(
      { error: 'payload_too_large', message: 'O arquivo de backup excede o limite de 10 MB.' },
      { status: 413 },
    );
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return NextResponse.json(
      { error: 'invalid_body', message: 'Não foi possível ler o corpo da requisição.' },
      { status: 400 },
    );
  }

  const parsed = parseMigrationRequestBody(rawText);
  if (!parsed.ok) {
    return NextResponse.json({ error: 'invalid_backup', message: parsed.error }, { status: parsed.status });
  }

  const { backup, mode } = parsed;
  const plan = planBackupMigration(backup, userId);
  const imported = emptyCounts();
  const skipped = emptyCounts();

  // Em modo `replace`, limpa tabelas filhas antes das pais para respeitar FKs
  if (mode === 'replace') {
    await db.delete(transactions).where(eq(transactions.userId, userId));
    await db.delete(goalMovements).where(eq(goalMovements.userId, userId));
    await db.delete(goals).where(eq(goals.userId, userId));
    await db.delete(habitLogs).where(eq(habitLogs.userId, userId));
    await db.delete(dailyHabits).where(eq(dailyHabits.userId, userId));
    await db.delete(weeklyTasks).where(eq(weeklyTasks.userId, userId));
    await db.delete(scheduleBlocks).where(eq(scheduleBlocks.userId, userId));
    await withOutdatedSchemaFallback(
      db
        .delete(datedMilestones)
        .where(eq(datedMilestones.userId, userId))
        .then(() => undefined),
      undefined,
    );
    await db.delete(trainingItems).where(eq(trainingItems.userId, userId));
    await db.delete(studyItems).where(eq(studyItems.userId, userId));
    await db.delete(performanceGoals).where(eq(performanceGoals.userId, userId));
  }

  /* 1. Goals (remapeia para ID já existente no banco em modo merge) */
  const existingGoalsByKey = new Map<string, string>();
  if (mode === 'merge') {
    const existing = await db
      .select({ id: goals.id, name: goals.name })
      .from(goals)
      .where(eq(goals.userId, userId));
    for (const row of existing) {
      existingGoalsByKey.set(buildGoalDedupeKey(row.name), row.id);
    }
  }

  const goalIdRemap = new Map<string, string>();
  const goalsToInsert = [];
  for (const row of plan.goals) {
    const existingId = existingGoalsByKey.get(row.dedupeKey);
    if (existingId) {
      goalIdRemap.set(row.id, existingId);
      skipped.goals += 1;
    } else {
      goalIdRemap.set(row.id, row.id);
      existingGoalsByKey.set(row.dedupeKey, row.id);
      goalsToInsert.push({
        id: row.id,
        userId: row.userId,
        name: row.name,
        category: row.category,
        targetAmount: row.targetAmount,
        initialBalance: row.initialBalance,
        deadlineMonth: row.deadlineMonth,
        priority: row.priority,
        color: row.color,
        notes: row.notes,
      });
    }
  }
  if (goalsToInsert.length > 0) {
    await db.insert(goals).values(goalsToInsert);
    imported.goals = goalsToInsert.length;
  }

  /* 2. Goal Movements */
  const existingMovsByKey = new Map<string, string>();
  if (mode === 'merge') {
    const existing = await db
      .select({
        id: goalMovements.id,
        goalId: goalMovements.goalId,
        monthKey: goalMovements.monthKey,
        date: goalMovements.date,
        type: goalMovements.type,
        amount: goalMovements.amount,
        description: goalMovements.description,
      })
      .from(goalMovements)
      .where(eq(goalMovements.userId, userId));
    for (const row of existing) {
      existingMovsByKey.set(buildGoalMovementDedupeKey(row), row.id);
    }
  }

  const movementIdRemap = new Map<string, string>();
  const movsToInsert = [];
  for (const row of plan.goalMovements) {
    const finalGoalId = goalIdRemap.get(row.goalId) ?? row.goalId;
    const dedupeKey = buildGoalMovementDedupeKey({
      goalId: finalGoalId,
      monthKey: row.monthKey,
      date: row.date,
      type: row.type,
      amount: row.amount,
      description: row.description,
    });
    const existingId = existingMovsByKey.get(dedupeKey);
    if (existingId) {
      movementIdRemap.set(row.id, existingId);
      skipped.goal_movements += 1;
    } else {
      movementIdRemap.set(row.id, row.id);
      existingMovsByKey.set(dedupeKey, row.id);
      movsToInsert.push({
        id: row.id,
        userId: row.userId,
        goalId: finalGoalId,
        monthKey: row.monthKey,
        date: row.date,
        type: row.type,
        amount: row.amount,
        description: row.description,
        paymentMethod: row.paymentMethod,
      });
    }
  }
  if (movsToInsert.length > 0) {
    await db.insert(goalMovements).values(movsToInsert);
    imported.goal_movements = movsToInsert.length;
  }

  /* 3. Transactions */
  const existingTxKeys = new Set<string>();
  if (mode === 'merge') {
    const existing = await db
      .select({
        kind: transactions.kind,
        monthKey: transactions.monthKey,
        transactionDate: transactions.transactionDate,
        amount: transactions.amount,
        description: transactions.description,
        category: transactions.category,
      })
      .from(transactions)
      .where(eq(transactions.userId, userId));
    for (const row of existing) {
      existingTxKeys.add(buildTransactionDedupeKey(row));
    }
  }

  const txToInsert = [];
  for (const row of plan.transactions) {
    if (existingTxKeys.has(row.dedupeKey)) {
      skipped.transactions += 1;
      continue;
    }
    existingTxKeys.add(row.dedupeKey);
    txToInsert.push({
      id: row.id,
      userId: row.userId,
      kind: row.kind,
      monthKey: row.monthKey,
      description: row.description,
      category: row.category,
      amount: row.amount,
      transactionDate: row.transactionDate,
      paidDate: row.paidDate,
      paymentMethod: row.paymentMethod,
      status: row.status,
      isPlanned: row.isPlanned,
      isFixed: row.isFixed,
      fixedBillKey: row.fixedBillKey,
      goalId: row.goalId ? (goalIdRemap.get(row.goalId) ?? row.goalId) : null,
      goalMovementId: row.goalMovementId
        ? (movementIdRemap.get(row.goalMovementId) ?? row.goalMovementId)
        : null,
      installmentCurrent: row.installmentCurrent,
      installmentTotal: row.installmentTotal,
      notes: row.notes,
    });
  }
  if (txToInsert.length > 0) {
    await db.insert(transactions).values(txToInsert);
    imported.transactions = txToInsert.length;
  }

  /* 4. Daily Habits */
  const existingHabitsByKey = new Map<string, string>();
  if (mode === 'merge') {
    const existing = await db
      .select({ id: dailyHabits.id, title: dailyHabits.title })
      .from(dailyHabits)
      .where(eq(dailyHabits.userId, userId));
    for (const row of existing) {
      existingHabitsByKey.set(buildHabitDedupeKey(row.title), row.id);
    }
  }

  const habitIdRemap = new Map<string, string>();
  const habitsToInsert = [];
  for (const row of plan.dailyHabits) {
    const existingId = existingHabitsByKey.get(row.dedupeKey);
    if (existingId) {
      habitIdRemap.set(row.id, existingId);
      skipped.daily_habits += 1;
    } else {
      habitIdRemap.set(row.id, row.id);
      existingHabitsByKey.set(row.dedupeKey, row.id);
      habitsToInsert.push({
        id: row.id,
        userId: row.userId,
        sortOrder: row.sortOrder,
        title: row.title,
        category: row.category,
        targetDaysPerWeek: row.targetDaysPerWeek,
        isActive: row.isActive,
      });
    }
  }
  if (habitsToInsert.length > 0) {
    await db.insert(dailyHabits).values(habitsToInsert);
    imported.daily_habits = habitsToInsert.length;
  }

  /* 5. Habit Logs (idempotente por unique index (habit_id, log_date)) */
  if (plan.habitLogs.length > 0) {
    const logValues = plan.habitLogs.map((row) => ({
      id: row.id,
      userId: row.userId,
      habitId: habitIdRemap.get(row.habitId) ?? row.habitId,
      weekStartDate: row.weekStartDate,
      logDate: row.logDate,
      dayOfWeek: row.dayOfWeek,
      completed: row.completed,
    }));
    const insertedLogs = await db
      .insert(habitLogs)
      .values(logValues)
      .onConflictDoNothing({ target: [habitLogs.habitId, habitLogs.logDate] })
      .returning({ id: habitLogs.id });
    imported.habit_logs = insertedLogs.length;
    skipped.habit_logs = logValues.length - insertedLogs.length;
  }

  /* 6. Weekly Tasks */
  const existingTaskKeys = new Set<string>();
  if (mode === 'merge') {
    const existing = await db
      .select({ weekStartDate: weeklyTasks.weekStartDate, title: weeklyTasks.title })
      .from(weeklyTasks)
      .where(eq(weeklyTasks.userId, userId));
    for (const row of existing) {
      existingTaskKeys.add(buildWeeklyTaskDedupeKey(row.weekStartDate, row.title));
    }
  }

  const tasksToInsert = [];
  for (const row of plan.weeklyTasks) {
    if (existingTaskKeys.has(row.dedupeKey)) {
      skipped.weekly_tasks += 1;
      continue;
    }
    existingTaskKeys.add(row.dedupeKey);
    tasksToInsert.push({
      id: row.id,
      userId: row.userId,
      weekStartDate: row.weekStartDate,
      title: row.title,
      category: row.category,
      day: row.day,
      targetCount: row.targetCount,
      completedCount: row.completedCount,
      progressPercent: row.progressPercent,
      isCompleted: row.isCompleted,
      priority: row.priority,
      notes: row.notes,
    });
  }
  if (tasksToInsert.length > 0) {
    await db.insert(weeklyTasks).values(tasksToInsert);
    imported.weekly_tasks = tasksToInsert.length;
  }

  /* 7. Schedule Blocks */
  const existingBlockKeys = new Set<string>();
  if (mode === 'merge') {
    const existing = await db
      .select({
        day: scheduleBlocks.day,
        startTime: scheduleBlocks.startTime,
        title: scheduleBlocks.title,
      })
      .from(scheduleBlocks)
      .where(eq(scheduleBlocks.userId, userId));
    for (const row of existing) {
      existingBlockKeys.add(buildScheduleBlockDedupeKey(row.day, row.startTime, row.title));
    }
  }

  const blocksToInsert = [];
  for (const row of plan.scheduleBlocks) {
    if (existingBlockKeys.has(row.dedupeKey)) {
      skipped.schedule_blocks += 1;
      continue;
    }
    existingBlockKeys.add(row.dedupeKey);
    blocksToInsert.push({
      id: row.id,
      userId: row.userId,
      weekStartDate: row.weekStartDate,
      day: row.day,
      startTime: row.startTime,
      durationSlots: row.durationSlots,
      title: row.title,
      category: row.category,
      notes: row.notes,
    });
  }
  if (blocksToInsert.length > 0) {
    await db.insert(scheduleBlocks).values(blocksToInsert);
    imported.schedule_blocks = blocksToInsert.length;
  }

  const existingMilestoneKeys = new Set(
    (mode === 'merge' ? await loadDatedMilestones(userId) : []).map((row) =>
      buildDatedMilestoneDedupeKey(row.startDate, row.title),
    ),
  );
  const milestonesToInsert = [];
  for (const row of plan.datedMilestones) {
    if (existingMilestoneKeys.has(row.dedupeKey)) {
      skipped.dated_milestones += 1;
      continue;
    }
    existingMilestoneKeys.add(row.dedupeKey);
    milestonesToInsert.push({
      id: row.id,
      userId: row.userId,
      startDate: row.startDate,
      endDate: row.endDate,
      title: row.title,
      category: row.category,
      notes: row.notes,
      status: row.status,
    });
  }
  if (milestonesToInsert.length > 0) {
    await db.insert(datedMilestones).values(milestonesToInsert);
    imported.dated_milestones = milestonesToInsert.length;
  }

  /* 8. Training Items */
  const existingTrainingKeys = new Set<string>();
  if (mode === 'merge') {
    const existing = await db
      .select({ planTitle: trainingItems.planTitle, name: trainingItems.name })
      .from(trainingItems)
      .where(eq(trainingItems.userId, userId));
    for (const row of existing) {
      existingTrainingKeys.add(buildPlanItemDedupeKey(row.planTitle, row.name));
    }
  }

  const trainingToInsert = [];
  for (const row of plan.trainingItems) {
    if (existingTrainingKeys.has(row.dedupeKey)) {
      skipped.training_items += 1;
      continue;
    }
    existingTrainingKeys.add(row.dedupeKey);
    trainingToInsert.push({
      id: row.id,
      userId: row.userId,
      planTitle: row.planTitle,
      planType: row.planType,
      scheduleDays: row.scheduleDays,
      durationMinutes: row.durationMinutes,
      focus: row.focus,
      name: row.name,
      details: row.details,
      completed: row.completed,
      sortOrder: row.sortOrder,
    });
  }
  if (trainingToInsert.length > 0) {
    await db.insert(trainingItems).values(trainingToInsert);
    imported.training_items = trainingToInsert.length;
  }

  /* 9. Study Items */
  const existingStudyKeys = new Set<string>();
  if (mode === 'merge') {
    const existing = await db
      .select({ planTitle: studyItems.planTitle, name: studyItems.name })
      .from(studyItems)
      .where(eq(studyItems.userId, userId));
    for (const row of existing) {
      existingStudyKeys.add(buildPlanItemDedupeKey(row.planTitle, row.name));
    }
  }

  const studyToInsert = [];
  for (const row of plan.studyItems) {
    if (existingStudyKeys.has(row.dedupeKey)) {
      skipped.study_items += 1;
      continue;
    }
    existingStudyKeys.add(row.dedupeKey);
    studyToInsert.push({
      id: row.id,
      userId: row.userId,
      planTitle: row.planTitle,
      scheduleDays: row.scheduleDays,
      durationMinutes: row.durationMinutes,
      focus: row.focus,
      name: row.name,
      details: row.details,
      completed: row.completed,
      sortOrder: row.sortOrder,
    });
  }
  if (studyToInsert.length > 0) {
    await db.insert(studyItems).values(studyToInsert);
    imported.study_items = studyToInsert.length;
  }

  /* 10. Performance Goals */
  const existingPerfKeys = new Set<string>();
  if (mode === 'merge') {
    const existing = await db
      .select({ area: performanceGoals.area, title: performanceGoals.title })
      .from(performanceGoals)
      .where(eq(performanceGoals.userId, userId));
    for (const row of existing) {
      existingPerfKeys.add(buildPerfGoalDedupeKey(row.area, row.title));
    }
  }

  const perfToInsert = [];
  for (const row of plan.performanceGoals) {
    if (existingPerfKeys.has(row.dedupeKey)) {
      skipped.performance_goals += 1;
      continue;
    }
    existingPerfKeys.add(row.dedupeKey);
    perfToInsert.push({
      id: row.id,
      userId: row.userId,
      title: row.title,
      area: row.area,
      metricLabel: row.metricLabel,
      currentValue: row.currentValue,
      targetValue: row.targetValue,
      unit: row.unit,
      deadline: row.deadline,
      status: row.status,
    });
  }
  if (perfToInsert.length > 0) {
    await db.insert(performanceGoals).values(perfToInsert);
    imported.performance_goals = perfToInsert.length;
  }

  /* 11. User Preferences (upsert) & safe profile fields */
  const now = new Date();
  await db
    .insert(userPreferences)
    .values({
      ...plan.userPreferences,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: userPreferences.userId,
      set: {
        timezone: plan.userPreferences.timezone,
        currency: plan.userPreferences.currency,
        consistencyTargetPercent: plan.userPreferences.consistencyTargetPercent,
        weeklyWeight: plan.userPreferences.weeklyWeight,
        dailyWeight: plan.userPreferences.dailyWeight,
        monthlySavingsTarget: plan.userPreferences.monthlySavingsTarget,
        scheduleStartTime: plan.userPreferences.scheduleStartTime,
        scheduleEndTime: plan.userPreferences.scheduleEndTime,
        dashboardConfig: plan.userPreferences.dashboardConfig,
        routineCategories: plan.userPreferences.routineCategories,
        roadmap: plan.userPreferences.roadmap,
        updatedAt: now,
      },
    });
  imported.user_preferences = 1;

  if (plan.profileUpdate && mode === 'replace') {
    await db
      .update(users)
      .set({
        ...(plan.profileUpdate.displayName ? { displayName: plan.profileUpdate.displayName } : {}),
        ...(plan.profileUpdate.avatarInitials
          ? { avatarInitials: plan.profileUpdate.avatarInitials }
          : {}),
        ...(plan.profileUpdate.avatarUrl ? { avatarUrl: plan.profileUpdate.avatarUrl } : {}),
        updatedAt: now,
      })
      .where(eq(users.id, userId));
  }

  return NextResponse.json(
    {
      ok: true,
      mode,
      imported,
      skipped,
      warnings: plan.warnings,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}
