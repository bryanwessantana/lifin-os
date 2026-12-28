import { and, eq } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@/db';
import { dailyHabits, habitLogs } from '@/db/schema';
import { requireSession } from '@/lib/server/auth';
import { parseUuid, validateHabitLogToggle } from '@/lib/server/dataValidation';

async function upsertOrToggleLog(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const userId = auth.session.userId;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json', message: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = validateHabitLogToggle(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: 'validation_error', message: parsed.error }, { status: 400 });
  }

  const { habitId, weekStartDate, dayOfWeek, logDate, completed } = parsed.data;

  const [ownedHabit] = await db
    .select({ id: dailyHabits.id })
    .from(dailyHabits)
    .where(and(eq(dailyHabits.id, habitId), eq(dailyHabits.userId, userId)))
    .limit(1);

  if (!ownedHabit) {
    return NextResponse.json(
      { error: 'not_found', message: 'Hábito não encontrado.' },
      { status: 404 },
    );
  }

  const [existing] = await db
    .select()
    .from(habitLogs)
    .where(
      and(
        eq(habitLogs.habitId, habitId),
        eq(habitLogs.logDate, logDate),
        eq(habitLogs.userId, userId),
      ),
    )
    .limit(1);

  const nextCompleted = completed !== undefined ? completed : !(existing?.completed ?? false);

  if (!nextCompleted) {
    if (existing) {
      await db
        .delete(habitLogs)
        .where(and(eq(habitLogs.id, existing.id), eq(habitLogs.userId, userId)));
    }
    return NextResponse.json({ ok: true, habitId, logDate, completed: false }, { status: 200 });
  }

  const [saved] = await db
    .insert(habitLogs)
    .values({
      userId,
      habitId,
      weekStartDate,
      logDate,
      dayOfWeek,
      completed: true,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [habitLogs.habitId, habitLogs.logDate],
      set: { completed: true, updatedAt: new Date() },
    })
    .returning();

  return NextResponse.json({ ok: true, item: saved, completed: true }, { status: 200 });
}

export async function POST(request: NextRequest) {
  return upsertOrToggleLog(request);
}

export async function PATCH(request: NextRequest) {
  return upsertOrToggleLog(request);
}

export async function DELETE(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const userId = auth.session.userId;

  let rawId: unknown = request.nextUrl.searchParams.get('id');
  if (!rawId) {
    try {
      const body = (await request.json()) as { id?: unknown };
      rawId = body?.id;
    } catch {
      // ignora
    }
  }

  const parsedId = parseUuid(rawId);
  if (!parsedId.ok) {
    return NextResponse.json({ error: 'validation_error', message: parsedId.error }, { status: 400 });
  }

  const [deleted] = await db
    .delete(habitLogs)
    .where(and(eq(habitLogs.id, parsedId.data), eq(habitLogs.userId, userId)))
    .returning({ id: habitLogs.id });

  if (!deleted) {
    return NextResponse.json(
      { error: 'not_found', message: 'Registro de hábito não encontrado.' },
      { status: 404 },
    );
  }

  return NextResponse.json({ ok: true, id: deleted.id }, { status: 200 });
}
