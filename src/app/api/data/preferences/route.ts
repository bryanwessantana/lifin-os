import { eq } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@/db';
import { userPreferences, users } from '@/db/schema';
import { requireSession } from '@/lib/server/auth';
import { validatePreferencesPatch } from '@/lib/server/dataValidation';

export async function PATCH(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const userId = auth.session.userId;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json', message: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = validatePreferencesPatch(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: 'validation_error', message: parsed.error }, { status: 400 });
  }

  const { preferences, profile, extraMeta } = parsed.data;
  const now = new Date();
  let updatedPrefs = null;

  const needsDashboardMerge = Boolean(preferences.dashboardConfig || extraMeta);
  const nextPreferences = { ...preferences };

  if (needsDashboardMerge) {
    const [existing] = await db
      .select({ dashboardConfig: userPreferences.dashboardConfig })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);

    const existingDash =
      existing?.dashboardConfig &&
      typeof existing.dashboardConfig === 'object' &&
      !Array.isArray(existing.dashboardConfig)
        ? (existing.dashboardConfig as Record<string, unknown>)
        : {};

    const existingUi =
      existingDash.ui && typeof existingDash.ui === 'object' && !Array.isArray(existingDash.ui)
        ? (existingDash.ui as Record<string, unknown>)
        : {};

    const existingRules =
      existingDash.rules &&
      typeof existingDash.rules === 'object' &&
      !Array.isArray(existingDash.rules)
        ? (existingDash.rules as Record<string, unknown>)
        : {};

    nextPreferences.dashboardConfig = {
      ...existingDash,
      ...(preferences.dashboardConfig ?? {}),
      ui: {
        ...existingUi,
        ...(extraMeta?.language ? { language: extraMeta.language } : {}),
      },
      rules: {
        ...existingRules,
        ...(extraMeta?.rules ?? {}),
      },
    };
  }

  if (Object.keys(nextPreferences).length > 0) {
    const [row] = await db
      .insert(userPreferences)
      .values({
        userId,
        ...nextPreferences,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: userPreferences.userId,
        set: {
          ...nextPreferences,
          updatedAt: now,
        },
      })
      .returning();
    updatedPrefs = row;
  }

  if (Object.keys(profile).length > 0) {
    await db
      .update(users)
      .set({
        ...profile,
        updatedAt: now,
      })
      .where(eq(users.id, userId));
  }

  return NextResponse.json({ ok: true, preferences: updatedPrefs }, { status: 200 });
}
