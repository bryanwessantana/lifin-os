import { eq } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@/db';
import {
  dailyHabits,
  goalMovements,
  goals,
  habitLogs,
  monthlyTemplates,
  performanceGoals,
  scheduleBlocks,
  studyItems,
  subscriptions,
  trainingItems,
  transactions,
  userPreferences,
  weeklyTasks,
} from '@/db/schema';
import { requireSession } from '@/lib/server/auth';
import { mapDatabaseBootstrapToLifeOs } from '@/lib/server/bootstrapMapper';
import { loadDatedMilestones } from '@/lib/server/datedMilestones';
import type { MonthTemplate } from '@/lib/templates';

interface PgErrorShape {
  code?: string;
  message?: string;
  detail?: string;
  cause?: {
    code?: string;
    message?: string;
    detail?: string;
  };
}

function extractPgError(err: unknown): { code: string | null; message: string; detail: string | null } {
  const e = err as PgErrorShape | null | undefined;
  const code = e?.code ?? e?.cause?.code ?? null;
  const message = e?.cause?.message ?? e?.message ?? 'Erro interno ao consultar o banco de dados.';
  const detail = e?.detail ?? e?.cause?.detail ?? null;
  return { code, message, detail };
}

/**
 * Lê a assinatura do usuário com fallback seguro caso a branch do Neon ainda não
 * tenha recebido `npm run db:push` para as colunas novas (`source`, `redeemed_code`).
 */
async function loadUserSubscriptionSafe(userId: string) {
  try {
    const rows = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.userId, userId))
      .limit(1);
    return rows[0] ?? null;
  } catch (err) {
    const { code, message } = extractPgError(err);
    if (code === '42703') {
      console.warn(
        '[GET /api/data/bootstrap] Colunas novas de subscriptions ausentes no banco (execute `npm run db:push`):',
        { code, message },
      );
      const legacyRows = await db
        .select({
          id: subscriptions.id,
          userId: subscriptions.userId,
          planTier: subscriptions.planTier,
          billingCycle: subscriptions.billingCycle,
          status: subscriptions.status,
          aiCopilotEnabled: subscriptions.aiCopilotEnabled,
          customFeatures: subscriptions.customFeatures,
          priceBrl: subscriptions.priceBrl,
          providerCustomerId: subscriptions.providerCustomerId,
          providerSubscriptionId: subscriptions.providerSubscriptionId,
          currentPeriodEnd: subscriptions.currentPeriodEnd,
          cancelAtPeriodEnd: subscriptions.cancelAtPeriodEnd,
          updatedAt: subscriptions.updatedAt,
        })
        .from(subscriptions)
        .where(eq(subscriptions.userId, userId))
        .limit(1);
      const row = legacyRows[0];
      return row
        ? { ...row, source: 'trial', redeemedCode: null, trialEndsAt: null }
        : null;
    }
    throw err;
  }
}

export async function GET(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;

  const { userId, user, authProvider, expiresAt } = auth.session;

  try {
    const [
      txRows,
      goalRows,
      movRows,
      tplRows,
      taskRows,
      habitRows,
      logRows,
      blockRows,
      milestoneRows,
      trainingRows,
      studyRows,
      perfGoalRows,
      prefRows,
      subscription,
    ] = await Promise.all([
      db.select().from(transactions).where(eq(transactions.userId, userId)),
      db.select().from(goals).where(eq(goals.userId, userId)),
      db.select().from(goalMovements).where(eq(goalMovements.userId, userId)),
      db.select().from(monthlyTemplates).where(eq(monthlyTemplates.userId, userId)),
      db.select().from(weeklyTasks).where(eq(weeklyTasks.userId, userId)),
      db.select().from(dailyHabits).where(eq(dailyHabits.userId, userId)),
      db.select().from(habitLogs).where(eq(habitLogs.userId, userId)),
      db.select().from(scheduleBlocks).where(eq(scheduleBlocks.userId, userId)),
      loadDatedMilestones(userId),
      db.select().from(trainingItems).where(eq(trainingItems.userId, userId)),
      db.select().from(studyItems).where(eq(studyItems.userId, userId)),
      db.select().from(performanceGoals).where(eq(performanceGoals.userId, userId)),
      db.select().from(userPreferences).where(eq(userPreferences.userId, userId)).limit(1),
      loadUserSubscriptionSafe(userId),
    ]);

    const userPreference = prefRows[0] ?? null;

    const hydrated = mapDatabaseBootstrapToLifeOs({
      user,
      transactions: txRows,
      goals: goalRows,
      goalMovements: movRows,
      monthlyTemplates: tplRows.map((t) => ({
        id: t.id,
        name: t.name,
        incomes: t.incomes as MonthTemplate['incomes'],
        expenses: t.expenses as MonthTemplate['expenses'],
      })),
      weeklyTasks: taskRows,
      dailyHabits: habitRows,
      habitLogs: logRows,
      scheduleBlocks: blockRows,
      datedMilestones: milestoneRows,
      trainingItems: trainingRows,
      studyItems: studyRows,
      performanceGoals: perfGoalRows,
      userPreferences: userPreference,
      subscription: subscription
        ? {
            planTier: subscription.planTier,
            billingCycle: subscription.billingCycle,
            status: subscription.status,
            source: subscription.source,
            redeemedCode: subscription.redeemedCode,
            trialEndsAt: subscription.trialEndsAt ?? null,
            currentPeriodEnd: subscription.currentPeriodEnd ?? null,
            cancelAtPeriodEnd: Boolean(subscription.cancelAtPeriodEnd),
            hasStripeCustomer: Boolean(subscription.providerCustomerId),
            hasStripeSubscription: Boolean(
              subscription.providerSubscriptionId &&
                (subscription.status === 'trialing' ||
                  subscription.status === 'active' ||
                  subscription.status === 'past_due'),
            ),
            aiCopilotEnabled: subscription.aiCopilotEnabled,
            customFeatures: subscription.customFeatures,
            updatedAt: subscription.updatedAt,
          }
        : null,
    });

    return NextResponse.json(
      {
        user,
        authProvider,
        expiresAt,
        transactions: txRows,
        goals: goalRows,
        goalMovements: movRows,
        monthlyTemplates: tplRows,
        weeklyTasks: taskRows,
        dailyHabits: habitRows,
        habitLogs: logRows,
        scheduleBlocks: blockRows,
        trainingItems: trainingRows,
        studyItems: studyRows,
        performanceGoals: perfGoalRows,
        userPreferences: userPreference,
        subscription,
        hydrated,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    const pg = extractPgError(err);
    console.error('[GET /api/data/bootstrap] Erro ao carregar snapshot da conta:', {
      userId,
      code: pg.code,
      message: pg.message,
      detail: pg.detail,
    });

    const isDev = process.env.NODE_ENV !== 'production';
    const devHint =
      pg.code === '42703' || pg.code === '42P01'
        ? ' Schema desatualizado no Neon — execute `npm run db:push`.'
        : '';

    return NextResponse.json(
      {
        error: 'bootstrap_failed',
        ...(isDev && pg.code ? { pgCode: pg.code } : {}),
        message: isDev
          ? `Falha ao carregar dados da conta (${pg.code ?? 'DB'}): ${pg.message}${devHint}`
          : 'Não foi possível carregar os dados da sua conta agora. Tente novamente em instantes.',
      },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
