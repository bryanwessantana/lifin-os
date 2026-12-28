import { and, eq } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@/db';
import { goals } from '@/db/schema';
import { requireSession } from '@/lib/server/auth';
import { parseUuid, validateGoalCreate, validateGoalPatch } from '@/lib/server/dataValidation';

export async function POST(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json', message: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = validateGoalCreate(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: 'validation_error', message: parsed.error }, { status: 400 });
  }

  const [created] = await db
    .insert(goals)
    .values({
      ...(parsed.data.id ? { id: parsed.data.id } : {}),
      userId: auth.session.userId,
      name: parsed.data.name,
      category: parsed.data.category,
      targetAmount: parsed.data.targetAmount,
      initialBalance: parsed.data.initialBalance,
      deadlineMonth: parsed.data.deadlineMonth,
      priority: parsed.data.priority,
      color: parsed.data.color,
      notes: parsed.data.notes,
    })
    .returning();

  return NextResponse.json({ item: created }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json', message: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = validateGoalPatch(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: 'validation_error', message: parsed.error }, { status: 400 });
  }

  const [updated] = await db
    .update(goals)
    .set({ ...parsed.data.updates, updatedAt: new Date() })
    .where(and(eq(goals.id, parsed.data.id), eq(goals.userId, auth.session.userId)))
    .returning();

  if (!updated) {
    return NextResponse.json(
      { error: 'not_found', message: 'Meta não encontrada.' },
      { status: 404 },
    );
  }

  return NextResponse.json({ item: updated }, { status: 200 });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;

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
    .delete(goals)
    .where(and(eq(goals.id, parsedId.data), eq(goals.userId, auth.session.userId)))
    .returning({ id: goals.id });

  if (!deleted) {
    return NextResponse.json(
      { error: 'not_found', message: 'Meta não encontrada.' },
      { status: 404 },
    );
  }

  return NextResponse.json({ ok: true, id: deleted.id }, { status: 200 });
}
