import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

/* -------------------------------------------------------------------------- */
/* Enums                                                                      */
/* -------------------------------------------------------------------------- */

export const authProviderEnum = pgEnum('auth_provider', ['google', 'microsoft', 'apple']);
export const integrationIdEnum = pgEnum('integration_id', ['calendar', 'email', 'reminders', 'ai']);
export const integrationProviderEnum = pgEnum('integration_provider', [
  'google',
  'microsoft',
  'openrouter',
  'groq',
  'gemini',
  'anthropic',
]);
export const connectionStatusEnum = pgEnum('connection_status', [
  'disconnected',
  'awaiting_callback',
  'partial',
  'connected',
  'error',
  'revoked',
]);

export const planTierEnum = pgEnum('plan_tier', ['finance', 'routine', 'full', 'custom']);
export const billingCycleEnum = pgEnum('billing_cycle', ['monthly', 'annual']);
export const subscriptionStatusEnum = pgEnum('subscription_status', [
  'trialing',
  'active',
  'past_due',
  'canceled',
  'incomplete',
]);

export const transactionKindEnum = pgEnum('transaction_kind', ['INCOME', 'EXPENSE']);
export const transactionStatusEnum = pgEnum('transaction_status', ['PAGO', 'PENDENTE']);
export const milestoneStatusEnum = pgEnum('milestone_status', [
  'pending',
  'in_progress',
  'completed',
  'canceled',
]);
export const paymentMethodEnum = pgEnum('payment_method', [
  'Pix',
  'Boleto',
  'Débito',
  'Crédito',
  'VR',
  'VT',
  'Cofrinho',
]);

export const goalMovementTypeEnum = pgEnum('goal_movement_type', [
  'APORTE',
  'RESGATE',
  'PAGAMENTO',
]);
export const goalPriorityEnum = pgEnum('goal_priority', ['ALTA', 'MEDIA', 'BAIXA']);
export const dayOfWeekEnum = pgEnum('day_of_week', [
  'SEG',
  'TER',
  'QUA',
  'QUI',
  'SEX',
  'SAB',
  'DOM',
]);
export const trainingTypeEnum = pgEnum('training_type', ['ACADEMIA', 'ARTE_MARCIAL']);
export const performanceAreaEnum = pgEnum('performance_area', [
  'SAUDE',
  'CARREIRA_TECH',
  'EDUCACAO',
  'ESPIRITUAL',
  'FINANCAS',
]);
export const performanceGoalStatusEnum = pgEnum('performance_goal_status', [
  'EM_ANDAMENTO',
  'CONCLUIDA',
  'ATRASADA',
  'PLANEJADA',
]);

/* -------------------------------------------------------------------------- */
/* 1. Identidade, OAuth & Sessões                                             */
/* -------------------------------------------------------------------------- */

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    email: varchar('email', { length: 255 }).notNull(),
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    displayName: varchar('display_name', { length: 120 }).notNull(),
    avatarInitials: varchar('avatar_initials', { length: 3 }).notNull().default('LF'),
    avatarUrl: text('avatar_url'),
    isPrivateRelayEmail: boolean('is_private_relay_email').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('users_email_uidx').on(t.email)],
);

export const accounts = pgTable(
  'accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: authProviderEnum('provider').notNull(),
    providerAccountId: varchar('provider_account_id', { length: 255 }).notNull(),
    providerEmail: varchar('provider_email', { length: 255 }),
    grantedScopes: text('granted_scopes').array().notNull().default(sql`'{}'::text[]`),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('accounts_provider_sub_uidx').on(t.provider, t.providerAccountId),
    index('accounts_user_idx').on(t.userId),
  ],
);

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    sessionTokenHash: varchar('session_token_hash', { length: 64 }).notNull(),
    authProvider: authProviderEnum('auth_provider').notNull(),
    ipHash: varchar('ip_hash', { length: 64 }),
    userAgent: varchar('user_agent', { length: 512 }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).defaultNow().notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('sessions_token_hash_uidx').on(t.sessionTokenHash),
    index('sessions_user_expires_idx').on(t.userId, t.expiresAt),
  ],
);

/* -------------------------------------------------------------------------- */
/* 2. Planos, Assinaturas & Entitlements                                      */
/* -------------------------------------------------------------------------- */

export const subscriptions = pgTable(
  'subscriptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    planTier: planTierEnum('plan_tier').notNull().default('full'),
    billingCycle: billingCycleEnum('billing_cycle').notNull().default('monthly'),
    status: subscriptionStatusEnum('status').notNull().default('trialing'),
    aiCopilotEnabled: boolean('ai_copilot_enabled').notNull().default(false),
    customFeatures: text('custom_features').array().notNull().default(sql`'{}'::text[]`),
    priceBrl: numeric('price_brl', { precision: 10, scale: 2 }).notNull().default('0.00'),
    source: varchar('source', { length: 32 }).notNull().default('trial'),
    redeemedCode: varchar('redeemed_code', { length: 64 }),
    providerCustomerId: varchar('provider_customer_id', { length: 128 }),
    providerSubscriptionId: varchar('provider_subscription_id', { length: 128 }),
    trialEndsAt: timestamp('trial_ends_at', { withTimezone: true }),
    currentPeriodStart: timestamp('current_period_start', { withTimezone: true }),
    currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }),
    cancelAtPeriodEnd: boolean('cancel_at_period_end').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('subscriptions_user_uidx').on(t.userId),
    uniqueIndex('subscriptions_provider_sub_uidx').on(t.providerSubscriptionId),
  ],
);

export const betaInviteCodes = pgTable(
  'beta_invite_codes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: varchar('code', { length: 64 }).notNull(),
    planId: varchar('plan_id', { length: 32 }).notNull().default('complete'),
    includesAiAddon: boolean('includes_ai_addon').notNull().default(true),
    maxUses: integer('max_uses').notNull().default(1),
    usedCount: integer('used_count').notNull().default(0),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('beta_invite_codes_code_uidx').on(t.code),
    check('beta_invite_codes_max_uses_positive', sql`${t.maxUses} >= 1`),
    check(
      'beta_invite_codes_used_count_range',
      sql`${t.usedCount} >= 0 AND ${t.usedCount} <= ${t.maxUses}`,
    ),
  ],
);

/* -------------------------------------------------------------------------- */
/* 3. Finanças & Metas                                                        */
/* -------------------------------------------------------------------------- */

export const goals = pgTable(
  'goals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 120 }).notNull(),
    category: varchar('category', { length: 60 }).notNull(),
    targetAmount: numeric('target_amount', { precision: 12, scale: 2 }).notNull(),
    initialBalance: numeric('initial_balance', { precision: 12, scale: 2 })
      .notNull()
      .default('0.00'),
    deadlineMonth: varchar('deadline_month', { length: 7 }),
    priority: goalPriorityEnum('priority').notNull().default('MEDIA'),
    color: varchar('color', { length: 16 }).notNull().default('#10b981'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('goals_user_idx').on(t.userId),
    check('goals_target_non_negative', sql`${t.targetAmount} >= 0`),
  ],
);

export const goalMovements = pgTable(
  'goal_movements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    goalId: uuid('goal_id')
      .notNull()
      .references(() => goals.id, { onDelete: 'cascade' }),
    monthKey: varchar('month_key', { length: 7 }).notNull(),
    date: date('date').notNull(),
    type: goalMovementTypeEnum('type').notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    description: varchar('description', { length: 160 }).notNull(),
    paymentMethod: paymentMethodEnum('payment_method'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('goal_movements_goal_month_idx').on(t.goalId, t.monthKey),
    index('goal_movements_user_month_idx').on(t.userId, t.monthKey),
    check('goal_movements_amount_positive', sql`${t.amount} > 0`),
  ],
);

export const transactions = pgTable(
  'transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: transactionKindEnum('kind').notNull(),
    monthKey: varchar('month_key', { length: 7 }).notNull(),
    description: varchar('description', { length: 160 }).notNull(),
    category: varchar('category', { length: 60 }).notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    transactionDate: date('transaction_date').notNull(),
    paidDate: date('paid_date'),
    paymentMethod: paymentMethodEnum('payment_method').notNull(),
    status: transactionStatusEnum('status').notNull().default('PAGO'),
    isPlanned: boolean('is_planned').notNull().default(false),
    isFixed: boolean('is_fixed').notNull().default(false),
    fixedBillKey: varchar('fixed_bill_key', { length: 80 }),
    goalId: uuid('goal_id').references(() => goals.id, { onDelete: 'set null' }),
    goalMovementId: uuid('goal_movement_id').references(() => goalMovements.id, {
      onDelete: 'set null',
    }),
    installmentCurrent: smallint('installment_current'),
    installmentTotal: smallint('installment_total'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('transactions_user_month_idx').on(t.userId, t.monthKey),
    index('transactions_user_status_date_idx').on(t.userId, t.status, t.transactionDate),
    index('transactions_goal_idx').on(t.goalId),
    check('transactions_amount_non_negative', sql`${t.amount} >= 0`),
  ],
);

export interface MonthlyTemplateIncomeEntry {
  description: string;
  category: string;
  amount: number;
  paymentMethod: string;
  status: 'PAGO' | 'PENDENTE';
  isPlanned: boolean;
}

export interface MonthlyTemplateExpenseEntry {
  description: string;
  category: string;
  amount: number;
  paymentMethod: string;
  status: 'PAGO' | 'PENDENTE';
  isPlanned: boolean;
  isFixed: boolean;
  dueDay?: number;
}

export const monthlyTemplates = pgTable(
  'monthly_templates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 100 }).notNull(),
    incomes: jsonb('incomes').$type<MonthlyTemplateIncomeEntry[]>().notNull().default([]),
    expenses: jsonb('expenses').$type<MonthlyTemplateExpenseEntry[]>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('monthly_templates_user_idx').on(t.userId)],
);

/* -------------------------------------------------------------------------- */
/* 4. Rotina Semanal, Hábitos, Treino, Estudo & Performance                   */
/* -------------------------------------------------------------------------- */

export const weeklyTasks = pgTable(
  'weekly_tasks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    weekStartDate: date('week_start_date').notNull(),
    title: varchar('title', { length: 140 }).notNull(),
    category: varchar('category', { length: 40 }).notNull(),
    day: dayOfWeekEnum('day'),
    targetCount: smallint('target_count').notNull().default(1),
    completedCount: smallint('completed_count').notNull().default(0),
    progressPercent: smallint('progress_percent').notNull().default(0),
    isCompleted: boolean('is_completed').notNull().default(false),
    priority: goalPriorityEnum('priority').notNull().default('MEDIA'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('weekly_tasks_user_week_idx').on(t.userId, t.weekStartDate)],
);

export const dailyHabits = pgTable(
  'daily_habits',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    sortOrder: smallint('sort_order').notNull().default(1),
    title: varchar('title', { length: 120 }).notNull(),
    category: varchar('category', { length: 40 }).notNull(),
    targetDaysPerWeek: smallint('target_days_per_week').notNull().default(5),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('daily_habits_user_order_idx').on(t.userId, t.sortOrder),
    check('daily_habits_target_range', sql`${t.targetDaysPerWeek} BETWEEN 1 AND 7`),
  ],
);

export const habitLogs = pgTable(
  'habit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    habitId: uuid('habit_id')
      .notNull()
      .references(() => dailyHabits.id, { onDelete: 'cascade' }),
    weekStartDate: date('week_start_date').notNull(),
    logDate: date('log_date').notNull(),
    dayOfWeek: dayOfWeekEnum('day_of_week').notNull(),
    completed: boolean('completed').notNull().default(true),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('habit_logs_habit_date_uidx').on(t.habitId, t.logDate),
    index('habit_logs_user_week_idx').on(t.userId, t.weekStartDate),
  ],
);

export const scheduleBlocks = pgTable(
  'schedule_blocks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    weekStartDate: date('week_start_date'),
    day: dayOfWeekEnum('day').notNull(),
    startTime: varchar('start_time', { length: 5 }).notNull(),
    durationSlots: smallint('duration_slots').notNull().default(2),
    title: varchar('title', { length: 120 }).notNull(),
    category: varchar('category', { length: 40 }).notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('schedule_blocks_user_day_idx').on(t.userId, t.day, t.startTime),
    check('schedule_blocks_duration_range', sql`${t.durationSlots} BETWEEN 1 AND 12`),
  ],
);

/** Eventos, marcos e prazos com data real (não recorrentes). */
export const datedMilestones = pgTable(
  'dated_milestones',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    startDate: date('start_date').notNull(),
    endDate: date('end_date').notNull(),
    title: varchar('title', { length: 120 }).notNull(),
    category: varchar('category', { length: 40 }).notNull(),
    notes: text('notes'),
    status: milestoneStatusEnum('status').notNull().default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('dated_milestones_user_start_idx').on(t.userId, t.startDate),
    check('dated_milestones_date_range', sql`${t.endDate} >= ${t.startDate}`),
  ],
);

export const trainingItems = pgTable(
  'training_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    planTitle: varchar('plan_title', { length: 120 }).notNull(),
    planType: trainingTypeEnum('plan_type').notNull(),
    scheduleDays: dayOfWeekEnum('schedule_days')
      .array()
      .notNull()
      .default(sql`'{}'::day_of_week[]`),
    durationMinutes: smallint('duration_minutes').notNull().default(60),
    focus: varchar('focus', { length: 160 }).notNull().default(''),
    name: varchar('name', { length: 140 }).notNull(),
    details: varchar('details', { length: 240 }).notNull().default(''),
    completed: boolean('completed').notNull().default(false),
    sortOrder: smallint('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('training_items_user_plan_idx').on(t.userId, t.planTitle)],
);

export const studyItems = pgTable(
  'study_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    planTitle: varchar('plan_title', { length: 120 }).notNull(),
    scheduleDays: dayOfWeekEnum('schedule_days')
      .array()
      .notNull()
      .default(sql`'{}'::day_of_week[]`),
    durationMinutes: smallint('duration_minutes').notNull().default(60),
    focus: varchar('focus', { length: 160 }).notNull().default(''),
    name: varchar('name', { length: 140 }).notNull(),
    details: varchar('details', { length: 240 }).notNull().default(''),
    completed: boolean('completed').notNull().default(false),
    sortOrder: smallint('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('study_items_user_plan_idx').on(t.userId, t.planTitle)],
);

export const performanceGoals = pgTable(
  'performance_goals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 140 }).notNull(),
    area: performanceAreaEnum('area').notNull(),
    metricLabel: varchar('metric_label', { length: 80 }).notNull(),
    currentValue: numeric('current_value', { precision: 12, scale: 2 }).notNull().default('0'),
    targetValue: numeric('target_value', { precision: 12, scale: 2 }).notNull(),
    unit: varchar('unit', { length: 32 }).notNull(),
    deadline: date('deadline').notNull(),
    status: performanceGoalStatusEnum('status').notNull().default('EM_ANDAMENTO'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('performance_goals_user_status_idx').on(t.userId, t.status)],
);

/* -------------------------------------------------------------------------- */
/* 5. Preferências & Integrações (Tokens Criptografados)                      */
/* -------------------------------------------------------------------------- */

export const userPreferences = pgTable(
  'user_preferences',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    timezone: varchar('timezone', { length: 64 }).notNull().default('America/Sao_Paulo'),
    currency: varchar('currency', { length: 3 }).notNull().default('BRL'),
    theme: varchar('theme', { length: 12 }).notNull().default('dark'),
    density: varchar('density', { length: 16 }).notNull().default('comfortable'),
    consistencyTargetPercent: smallint('consistency_target_percent').notNull().default(85),
    weeklyWeight: smallint('weekly_weight').notNull().default(50),
    dailyWeight: smallint('daily_weight').notNull().default(50),
    monthlySavingsTarget: numeric('monthly_savings_target', { precision: 12, scale: 2 })
      .notNull()
      .default('0.00'),
    scheduleStartTime: varchar('schedule_start_time', { length: 5 }).notNull().default('05:00'),
    scheduleEndTime: varchar('schedule_end_time', { length: 5 }).notNull().default('22:30'),
    dashboardConfig: jsonb('dashboard_config').notNull().default({}),
    routineCategories: jsonb('routine_categories').notNull().default({}),
    integrationPrefs: jsonb('integration_prefs').notNull().default({}),
    roadmap: jsonb('roadmap').notNull().default([]),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('user_preferences_user_uidx').on(t.userId)],
);

export const integrationConnections = pgTable(
  'integration_connections',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    integrationId: integrationIdEnum('integration_id').notNull(),
    providerId: integrationProviderEnum('provider_id').notNull(),
    status: connectionStatusEnum('status').notNull().default('disconnected'),
    accountEmail: varchar('account_email', { length: 255 }),
    requestedScopes: text('requested_scopes').array().notNull().default(sql`'{}'::text[]`),
    grantedScopes: text('granted_scopes').array().notNull().default(sql`'{}'::text[]`),
    accessTokenEnc: text('access_token_enc'),
    refreshTokenEnc: text('refresh_token_enc'),
    encryptionIv: varchar('encryption_iv', { length: 32 }),
    encryptionAuthTag: varchar('encryption_auth_tag', { length: 32 }),
    encryptionKeyVersion: smallint('encryption_key_version').notNull().default(1),
    connectedAt: timestamp('connected_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    lastError: text('last_error'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('integration_connections_user_int_uidx').on(t.userId, t.integrationId),
    index('integration_connections_expires_idx').on(t.status, t.expiresAt),
  ],
);

/* -------------------------------------------------------------------------- */
/* 6. Multi-Workspace (CPF / CNPJ) & Conexões Bancárias (Open Finance / OFX)  */
/*    Tabelas aditivas e opcionais — zero impacto nas contas pessoais atuais. */
/* -------------------------------------------------------------------------- */

export const workspaceTypeEnum = pgEnum('workspace_type', ['personal', 'business']);
export const workspaceRoleEnum = pgEnum('workspace_role', ['owner', 'admin', 'member']);
export const bankConnectionStatusEnum = pgEnum('bank_connection_status', [
  'pending',
  'connected',
  'syncing',
  'error',
  'revoked',
]);
export const bankSyncSourceEnum = pgEnum('bank_sync_source', [
  'open_finance',
  'ofx_import',
  'manual',
]);

export const workspaces = pgTable(
  'workspaces',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerUserId: uuid('owner_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 120 }).notNull(),
    slug: varchar('slug', { length: 80 }).notNull(),
    type: workspaceTypeEnum('type').notNull().default('personal'),
    /** CPF ou CNPJ normalizado (apenas dígitos, opcional). */
    taxDocument: varchar('tax_document', { length: 20 }),
    currency: varchar('currency', { length: 3 }).notNull().default('BRL'),
    seatLimit: integer('seat_limit').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('workspaces_slug_uidx').on(t.slug),
    index('workspaces_owner_idx').on(t.ownerUserId),
    check('workspaces_seat_limit_positive', sql`${t.seatLimit} >= 1`),
  ],
);

export const workspaceMembers = pgTable(
  'workspace_members',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: workspaceRoleEnum('role').notNull().default('member'),
    invitedEmail: varchar('invited_email', { length: 255 }),
    joinedAt: timestamp('joined_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('workspace_members_ws_user_uidx').on(t.workspaceId, t.userId),
    index('workspace_members_user_idx').on(t.userId),
  ],
);

export const workspaceInviteStatusEnum = pgEnum('workspace_invite_status', [
  'pending',
  'accepted',
  'revoked',
]);

export const workspaceInvites = pgTable(
  'workspace_invites',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    email: varchar('email', { length: 255 }).notNull(),
    role: workspaceRoleEnum('role').notNull().default('member'),
    tokenHash: varchar('token_hash', { length: 64 }).notNull(),
    status: workspaceInviteStatusEnum('status').notNull().default('pending'),
    invitedByUserId: uuid('invited_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('workspace_invites_token_hash_uidx').on(t.tokenHash),
    index('workspace_invites_ws_email_idx').on(t.workspaceId, t.email),
  ],
);

export const bankConnections = pgTable(
  'bank_connections',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Opcional: vincula a conta bancária a um workspace Pessoal (CPF) ou Empresa (CNPJ). */
    workspaceId: uuid('workspace_id').references(() => workspaces.id, {
      onDelete: 'set null',
    }),
    /** Código interno/ISPB da instituição (ex.: `nubank`, `sicoob`, `itau`). */
    institutionCode: varchar('institution_code', { length: 32 }).notNull(),
    institutionName: varchar('institution_name', { length: 120 }).notNull(),
    syncSource: bankSyncSourceEnum('sync_source').notNull().default('open_finance'),
    status: bankConnectionStatusEnum('status').notNull().default('pending'),
    consentId: varchar('consent_id', { length: 160 }),
    accountMask: varchar('account_mask', { length: 32 }),
    /** Tokens Open Finance cifrados em repouso (AES-256-GCM). */
    accessTokenEnc: text('access_token_enc'),
    refreshTokenEnc: text('refresh_token_enc'),
    encryptionIv: varchar('encryption_iv', { length: 32 }),
    encryptionAuthTag: varchar('encryption_auth_tag', { length: 32 }),
    encryptionKeyVersion: smallint('encryption_key_version').notNull().default(1),
    lastSyncedAt: timestamp('last_synced_at', { withTimezone: true }),
    consentExpiresAt: timestamp('consent_expires_at', { withTimezone: true }),
    lastError: text('last_error'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('bank_connections_user_idx').on(t.userId),
    index('bank_connections_workspace_idx').on(t.workspaceId),
    index('bank_connections_status_idx').on(t.status, t.consentExpiresAt),
  ],
);
