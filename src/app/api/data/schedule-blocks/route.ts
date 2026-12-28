import { and, eq } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@/db';
import { scheduleBlocks } from '@/db/schema';
import { requireSession } from '@/lib/server/auth';
import {
  parseUuid,
  validateScheduleBlockCreate,
  validateScheduleBlockPatch,
} from '@/lib/server/dataValidation';

export async function POST(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json', message: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = validateScheduleBlockCreate(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: 'validation_error', message: parsed.error }, { status: 400 });
  }

  const [created] = await db
    .insert(scheduleBlocks)
    .values({
      ...(parsed.data.id ? { id: parsed.data.id } : {}),
      userId: auth.session.userId,
      weekStartDate: parsed.data.weekStartDate,
      day: parsed.data.day,
      startTime: parsed.data.startTime,
      durationSlots: parsed.data.durationSlots,
      title: parsed.data.title,
      category: parsed.data.category,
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

  const parsed = validateScheduleBlockPatch(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: 'validation_error', message: parsed.error }, { status: 400 });
  }

  const [updated] = await db
    .update(scheduleBlocks)
    .set({ ...parsed.data.updates, updatedAt: new Date() })
    .where(and(eq(scheduleBlocks.id, parsed.data.id), eq(scheduleBlocks.userId, auth.session.userId)))
    .returning();

  if (!updated) {
    return NextResponse.json(
      { error: 'not_found', message: 'Bloco da grade não encontrado.' },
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
    .delete(scheduleBlocks)
    .where(and(eq(scheduleBlocks.id, parsedId.data), eq(scheduleBlocks.userId, auth.session.userId)))
    .returning({ id: scheduleBlocks.id });

  if (!deleted) {
    return NextResponse.json(
      { error: 'not_found', message: 'Bloco da grade não encontrado.' },
      { status: 404 },
    );
  }

  return NextResponse.json({ ok: true, id: deleted.id }, { status: 200 });
}
