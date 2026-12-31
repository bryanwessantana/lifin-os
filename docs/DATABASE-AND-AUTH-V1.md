# Banco de Dados, Autenticação OAuth e Migração — LiFin OS v1

> **Status na v0.2.x (Implementado):** a fundação descrita neste documento já está ativa em produção com **PostgreSQL (Neon) + Drizzle ORM** (`src/db/schema.ts`), sessões `httpOnly` + OAuth 2.0/PKCE (`Google` e `Microsoft 365`), cifragem `AES-256-GCM` em `integration_connections` (incluindo reconexão em lote Google e chaves BYOK de IA com suporte condicional a visão), **Multi-Workspace CPF/CNPJ** (`workspaces`, `workspace_members`, `workspace_invites`), `bank_connections`, `beta_invite_codes`, camada **Ports & Adapters** (`src/lib/providers/` para Billing, E-mail e Banking) e exclusão permanente self-service via **`DELETE /api/account`**. O conteúdo abaixo permanece como referência detalhada de modelagem e fluxos.

Este documento define a fundação técnica para a transição do **LiFin OS** da fase local (`localStorage`) para a **v1 multi-usuário em produção** com **PostgreSQL + Drizzle ORM**, autenticação OAuth 2.0 real (sem senha própria), sessões `httpOnly`, criptografia de tokens de integração e migração assistida a partir do backup `.json` local.

---

## 1. Resumo da Arquitetura v1

| Camada | Fase Local (Atual) | Produção v1 |
| :--- | :--- | :--- |
| **Persistência** | `localStorage` (`lifin-os:v2:ns:*`) | **PostgreSQL 16+** (Neon / Supabase / RDS) + **Drizzle ORM** |
| **Isolamento** | Namespace por e-mail no navegador | `user_id` obrigatório em toda query + **Row-Level Security (RLS)** |
| **Autenticação** | OAuth simulado + Modo Local/Demo | OAuth 2.0 / OIDC real (**Google**, **Microsoft 365**, **Apple**) |
| **Sessão** | `lifin-os:auth:session:v1` no browser | Cookie **`httpOnly`, `Secure`, `SameSite=Lax`** com hash SHA-256 no banco (`sessions`) |
| **Tokens de Integração** | Não armazenados (simulação) | Criptografados em repouso (**AES-256-GCM**) em `integration_connections` |
| **Planos & Entitlements** | Simulado em `localStorage` | Tabela `subscriptions` + webhooks Stripe/Asaas validados no servidor |
| **Copiloto IA** | Motor determinístico local | Proxy *server-side* `/api/assistant/suggest` (OpenRouter / LLM) + validação `parseAssistantActions` |
| **Avatar / Mídia** | Data URL 256×256 no `localStorage` | Object Storage (R2 / S3 / Supabase Storage) com URL `https://` assinada/CDN |

---

## 2. Diagrama Entidade-Relacionamento (ER)

```mermaid
erDiagram
    users ||--o{ accounts : "vincula OAuth"
    users ||--o{ sessions : "possui"
    users ||--|| subscriptions : "assina"
    users ||--|| user_preferences : "configura"
    users ||--o{ integration_connections : "conecta"
    users ||--o{ transactions : "registra"
    users ||--o{ goals : "define"
    users ||--o{ monthly_templates : "salva"
    users ||--o{ weekly_tasks : "planeja"
    users ||--o{ daily_habits : "acompanha"
    users ||--o{ schedule_blocks : "agenda"
    users ||--o{ dated_milestones : "marca datas"
    users ||--o{ training_items : "treina"
    users ||--o{ study_items : "estuda"
    users ||--o{ performance_goals : "mede"

    goals ||--o{ goal_movements : "movimenta"
    goals ||--o{ transactions : "vincula aporte"
    goal_movements ||--o| transactions : "sincroniza"
    daily_habits ||--o{ habit_logs : "registra dias"
```

---

## 3. Schema Relacional (PostgreSQL + Drizzle ORM)

> Convenções adotadas:
> - **PKs**: `uuid` gerado por `defaultRandom()` (`gen_random_uuid()`).
> - **Valores monetários**: `numeric(12, 2)` (ou inteiros em centavos; aqui `numeric(12, 2)` preserva exatidão decimal de `BRL` sem erro de ponto flutuante e facilita agregações SQL).
> - **Datas civis**: `varchar(7)` para `month_key` (`YYYY-MM`) e `date` (`YYYY-MM-DD`) para `due_date`, `paid_date`, `week_start_date`, `log_date`.
> - **Timestamps**: `timestamp(..., { withTimezone: true })` sempre em UTC.
> - **Cascata**: exclusão de usuário (`DELETE FROM users WHERE id = $1`) remove todos os registros filhos automaticamente (atende LGPD Art. 18 — eliminação definitiva).

```ts
// src/db/schema.ts (Drizzle ORM + PostgreSQL)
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
import { sql } from 'drizzle-orm';

/* -------------------------------------------------------------------------- */
/* Enums                                                                      */
/* -------------------------------------------------------------------------- */

export const authProviderEnum = pgEnum('auth_provider', ['google', 'microsoft', 'apple']);
export const integrationIdEnum = pgEnum('integration_id', ['calendar', 'email', 'reminders', 'ai']);
export const integrationProviderEnum = pgEnum('integration_provider', ['google', 'microsoft', 'openrouter']);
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

export const goalMovementTypeEnum = pgEnum('goal_movement_type', ['APORTE', 'RESGATE', 'PAGAMENTO']);
export const goalPriorityEnum = pgEnum('goal_priority', ['ALTA', 'MEDIA', 'BAIXA']);
export const dayOfWeekEnum = pgEnum('day_of_week', ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB', 'DOM']);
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
    /** Apenas escopos de identidade concedidos no login (ex: openid, email, profile). */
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
    /** SHA-256 do token opaco guardado no cookie httpOnly (nunca salvar token puro). */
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
    /** Módulos ativos quando `planTier === 'custom'` (validados contra `FEATURE_DEPENDENCIES`). */
    customFeatures: text('custom_features').array().notNull().default(sql`'{}'::text[]`),
    priceBrl: numeric('price_brl', { precision: 10, scale: 2 }).notNull().default('0.00'),
    providerCustomerId: varchar('provider_customer_id', { length: 128 }),
    providerSubscriptionId: varchar('provider_subscription_id', { length: 128 }),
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
    initialBalance: numeric('initial_balance', { precision: 12, scale: 2 }).notNull().default('0.00'),
    deadlineMonth: varchar('deadline_month', { length: 7 }), // YYYY-MM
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
    monthKey: varchar('month_key', { length: 7 }).notNull(), // YYYY-MM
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
    monthKey: varchar('month_key', { length: 7 }).notNull(), // YYYY-MM
    description: varchar('description', { length: 160 }).notNull(),
    category: varchar('category', { length: 60 }).notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    /** Para INCOME: data de recebimento; para EXPENSE: data de vencimento (`dueDate`). */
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

export const monthlyTemplates = pgTable(
  'monthly_templates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 100 }).notNull(),
    incomes: jsonb('incomes')
      .$type<
        Array<{
          description: string;
          category: string;
          amount: number;
          paymentMethod: string;
          status: 'PAGO' | 'PENDENTE';
          isPlanned: boolean;
        }>
      >()
      .notNull()
      .default([]),
    expenses: jsonb('expenses')
      .$type<
        Array<{
          description: string;
          category: string;
          amount: number;
          paymentMethod: string;
          status: 'PAGO' | 'PENDENTE';
          isPlanned: boolean;
          isFixed: boolean;
          dueDay?: number;
        }>
      >()
      .notNull()
      .default([]),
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
    weekStartDate: date('week_start_date').notNull(), // segunda-feira YYYY-MM-DD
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
    weekStartDate: date('week_start_date').notNull(), // segunda-feira da semana
    logDate: date('log_date').notNull(), // dia exato YYYY-MM-DD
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
    weekStartDate: date('week_start_date'), // null = grade padrão recorrente
    day: dayOfWeekEnum('day').notNull(),
    startTime: varchar('start_time', { length: 5 }).notNull(), // HH:MM (slots de 30m)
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

// Eventos, marcos e prazos com data real (não recorrentes)
export const datedMilestones = pgTable(
  'dated_milestones',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    startDate: date('start_date').notNull(),
    endDate: date('end_date').notNull(), // igual a start_date em eventos de um dia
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
    planType: trainingTypeEnum('plan_type').notNull(), // ACADEMIA | ARTE_MARCIAL
    scheduleDays: dayOfWeekEnum('schedule_days').array().notNull().default(sql`'{}'::day_of_week[]`),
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
    scheduleDays: dayOfWeekEnum('schedule_days').array().notNull().default(sql`'{}'::day_of_week[]`),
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
    /** Envelope AES-256-GCM criptografado exclusivamente no servidor (nunca exposto ao cliente). */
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
```

---

## 4. Segurança de Autenticação OAuth & Criptografia de Tokens

### 4.1 Princípio do Menor Privilégio (Autorização Incremental)
- **Login (`/login`)**: solicita **apenas identidade** por padrão:
  - **Google**: `openid email profile` (PKCE S256 + `state`).
  - **Microsoft 365**: `openid email profile User.Read` (PKCE S256 + `state`).
  - **Apple**: `name email` com `response_mode=form_post`, `nonce` e autenticação *server-side* via `client_secret` JWT assinado com chave privada `.p8` (Apple não oferece APIs OAuth 2.0 públicas de e-mail/calendário).
- **Integrações (`/configuracoes/integracoes`)**: solicitam apenas o escopo mínimo obrigatório de cada módulo por padrão (`calendar.read`, `email.send`, `tasks.read`, `ai.inference`), deixando escopos sensíveis (`email.read`, `calendar.write`, `tasks.write`, `ai.write_suggestions`) em *opt-in* explícito.

### 4.2 Fluxo de Callback no Servidor (`/api/oauth/callback/[provider]`)
1. Ao iniciar o login ou conexão de integração, o servidor gera `state`, `nonce` (Apple) e `code_verifier` (PKCE), grava em cookie `httpOnly` + `Secure` + `SameSite=Lax` com TTL de 10 minutos.
2. No callback (`GET` para Google/Microsoft/OpenRouter; `POST form_post` para Apple):
   - Valida `state` por comparação em tempo constante (`crypto.timingSafeEqual`).
   - Troca `code` + `code_verifier` no endpoint de token do provedor (com `client_secret` exclusivo de servidor).
   - Valida assinatura e `nonce` do `id_token` (JWKS do provedor).
   - Cria/atualiza `users` e `accounts` em transação.
   - Emite cookie de sessão opaco (`__Host-lifin_session` em produção: `HttpOnly; Secure; SameSite=Lax; Path=/`), salvando apenas `SHA-256(token)` em `sessions`.
   - Redireciona para o `next` validado (caminho relativo interno, bloqueando open redirect).
3. **Revogação & Expiração**:
   - Tokens em `integration_connections` são cifrados com **AES-256-GCM** usando `TOKEN_ENCRYPTION_KEY` (32 bytes em base64/hex) + `encryption_key_version` para rotação sem downtime.
   - Ao desconectar/revogar na UI, o servidor chama o endpoint de revogação do provedor (quando disponível), apaga `access_token_enc`/`refresh_token_enc` e marca `status = 'revoked'` + `revoked_at = NOW()`.

---

## 5. Plano de Migração: Backup `.json` Local → PostgreSQL

O formato atual (`LifeOsJsonBackup`, `schemaVersion: 1` em `src/lib/jsonBackup.ts`) já é validado e portátil. A migração para a conta v1 seguirá 5 etapas idempotentes:

1. **Detecção no Primeiro Login Real**:
   - Após login OAuth na v1, o cliente verifica se existem chaves locais (`lifin-os:v2:ns:demo:*` ou `lifin-os:v2:ns:<email>:*`) ou permite upload manual do arquivo `lifin-os-backup-YYYY-MM-DD.json`.
   - Exibe uma prévia com contagens (meses, transações, metas, hábitos, tarefas, blocos) e escolha de modo: **`merge`** (mesclar sem sobrescrever) ou **`replace`** (substituir estado da nuvem).
2. **Endpoint Autenticado (`POST /api/migration/import-backup`)**:
   - Limite de `10 MB` (`MAX_BACKUP_JSON_BYTES`), validado com Zod + `parseJsonBackup`.
   - Executa tudo em uma **única transação PostgreSQL (`db.transaction`)** com `userId` derivado exclusivamente da sessão `httpOnly`.
3. **Mapeamento Estrutural (Local → Relacional)**:
   - `financeData.goals[]` → insere em `goals` (cria mapa `localGoalId → uuid`) e seus `movements[]` → `goal_movements` (`localMovId → uuid`).
   - `financeData.months[monthKey].incomes[]` e `.expenses[]` → `transactions` (`kind = 'INCOME' | 'EXPENSE'`), remapeando `goalId` e `goalMovementId` pelos UUIDs recém-criados.
   - `routineData.weeklyTasks[]` → `weekly_tasks` (com `weekStartDate` atual) + snapshots de `routineData.weekHistory`.
   - `routineData.dailyTasks[]` → `daily_habits` (`localHabitId → uuid`) + gera registros em `habit_logs` para a semana ativa e todas as semanas de `weekHistory`.
   - `routineData.blocks[]` → `schedule_blocks` (grade padrão `weekStartDate = null`).
   - `routineData.datedMilestones[]` → `dated_milestones` (dedupe por `startDate + title`).
   - `routineData.trainingAndStudyPlans[]`:
     - `type IN ('ACADEMIA', 'ARTE_MARCIAL')` → expande `items[]` em `training_items`.
     - `type === 'ESTUDO'` → expande `items[]` em `study_items`.
   - `routineData.performanceGoals[]` → `performance_goals`.
   - `performancePrefs` + `dashboardConfig` + `accountProfile` (`timezone`, `currency`) + `routineData.categories/roadmap/scheduleHours` → `user_preferences`.
   - `accountProfile.avatarDataUrl` → decodificado e enviado ao Object Storage (256×256 JPEG), gravando `users.avatar_url`.
4. **Idempotência & Deduplicação**:
   - Em modo `merge`, aplica deduplicação determinística por chave natural (`monthKey + kind + description + amount + transactionDate` em transações; `name` em metas; `habitId + logDate` com `ON CONFLICT DO NOTHING` em `habit_logs`).
5. **Verificação & Limpeza Local**:
   - O servidor retorna relatório `{ imported, skipped, warnings }`.
   - Somente após `200 OK` o cliente oferece a opção explícita de arquivar/limpar o snapshot antigo do `localStorage`.

---

## 6. Checklist de Variáveis de Ambiente (`dev`, `preview`, `main`)

Consulte o arquivo [`.env.example`](../.env.example) na raiz do repositório.

| Variável | Escopo | `dev` (Local) | `preview` (Staging/PR) | `main` (Produção) | Observações |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_APP_URL` | Público | `http://localhost:3000` | URL do preview Vercel | `https://app.lifinos.com` | Base para montar `redirect_uri` |
| `DATABASE_URL` | Servidor | Postgres local / branch dev | Branch preview (Neon/Supabase) | Postgres produção (pooled) | Nunca expor com `NEXT_PUBLIC_` |
| `DATABASE_URL_UNPOOLED` | Servidor | Opcional (= `DATABASE_URL`) | Recomendado | Obrigatório | Usado pelo `drizzle-kit migrate` |
| `AUTH_SESSION_SECRET` | Servidor | Aleatório ≥32 bytes | Segredo distinto | Segredo distinto (rotacionável) | Assinatura/HMAC de cookies de sessão |
| `TOKEN_ENCRYPTION_KEY` | Servidor | 32 bytes hex/base64 | Chave distinta | Chave em KMS/Secret Manager | AES-256-GCM para `integration_connections` |
| `TOKEN_ENCRYPTION_KEY_VERSION` | Servidor | `1` | `1` | `1` (incrementar na rotação) | Suporte a rotação de chave |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Público | App OAuth Dev | App OAuth Staging | App OAuth Prod (verificado) | Opcional em modo local |
| `GOOGLE_CLIENT_SECRET` | Servidor | Segredo Dev | Segredo Staging | Segredo Prod | Troca de `code` no callback |
| `NEXT_PUBLIC_MICROSOFT_CLIENT_ID` | Público | App Entra Dev | App Entra Staging | App Entra Prod | Opcional em modo local |
| `MICROSOFT_CLIENT_SECRET` | Servidor | Segredo Dev | Segredo Staging | Segredo Prod | Troca de `code` no callback |
| `NEXT_PUBLIC_APPLE_SERVICES_ID` | Público | Services ID Dev | Services ID Staging | Services ID Prod | Exige HTTPS no domínio cadastrado |
| `APPLE_TEAM_ID` / `APPLE_KEY_ID` / `APPLE_PRIVATE_KEY` | Servidor | Opcional local | Staging | Obrigatório (Prod) | Assinatura ES256 do `client_secret` JWT |
| `OPENROUTER_API_KEY` | Servidor | Opcional (usa motor local) | Chave com limite baixo | Chave com teto de gasto | Usado em `/api/assistant/suggest` |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` | Servidor | `sk_test_...` / `whsec_...` | `sk_test_...` / `whsec_...` | `sk_live_...` / `whsec_...` | Billing & sync de `subscriptions` |
| `STORAGE_BUCKET` / `STORAGE_ACCESS_KEY_ID` / `STORAGE_SECRET_ACCESS_KEY` / `STORAGE_ENDPOINT` | Servidor | MinIO / local | Bucket staging | Bucket prod (R2/S3) | Upload de avatar 256×256 |
| `NEXT_PUBLIC_ENABLE_DEMO_MODE` | Público | `true` | `true` | `false` (ou `true` se sandbox público) | Controla botão "Modo Local / Demo" |
