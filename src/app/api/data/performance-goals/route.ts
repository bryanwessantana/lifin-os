import { and, eq } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@/db';
import { performanceGoals } from '@/db/schema';
import { requireSession } from '@/lib/server/auth';
import {
  parseUuid,
  validatePerformanceGoalCreate,
  validatePerformanceGoalPatch,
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

  const parsed = validatePerformanceGoalCreate(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: 'validation_error', message: parsed.error }, { status: 400 });
  }

  const [created] = await db
    .insert(performanceGoals)
    .values({
      ...(parsed.data.id ? { id: parsed.data.id } : {}),
      userId: auth.session.userId,
      title: parsed.data.title,
      area: parsed.data.area,
      metricLabel: parsed.data.metricLabel,
      currentValue: parsed.data.currentValue,
      targetValue: parsed.data.targetValue,
      unit: parsed.data.unit,
      deadline: parsed.data.deadline,
      status: parsed.data.status,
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

  const parsed = validatePerformanceGoalPatch(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: 'validation_error', message: parsed.error }, { status: 400 });
  }

  const [updated] = await db
    .update(performanceGoals)
    .set({ ...parsed.data.updates, updatedAt: new Date() })
    .where(
      and(eq(performanceGoals.id, parsed.data.id), eq(performanceGoals.userId, auth.session.userId)),
    )
    .returning();

  if (!updated) {
    return NextResponse.json(
      { error: 'not_found', message: 'Meta de performance não encontrada.' },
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
    .delete(performanceGoals)
    .where(and(eq(performanceGoals.id, parsedId.data), eq(performanceGoals.userId, auth.session.userId)))
    .returning({ id: performanceGoals.id });

  if (!deleted) {
    return NextResponse.json(
      { error: 'not_found', message: 'Meta de performance não encontrada.' },
      { status: 404 },
    );
  }

  return NextResponse.json({ ok: true, id: deleted.id }, { status: 200 });
}
