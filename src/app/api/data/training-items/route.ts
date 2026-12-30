import { and, eq } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@/db';
import { trainingItems } from '@/db/schema';
import { requireSession } from '@/lib/server/auth';
import {
  parseUuid,
  validatePlanItemPatch,
  validateTrainingItemCreate,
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

  const parsed = validateTrainingItemCreate(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: 'validation_error', message: parsed.error }, { status: 400 });
  }

  const [created] = await db
    .insert(trainingItems)
    .values({
      ...(parsed.data.id ? { id: parsed.data.id } : {}),
      userId: auth.session.userId,
      planTitle: parsed.data.planTitle,
      planType: parsed.data.planType,
      scheduleDays: parsed.data.scheduleDays,
      durationMinutes: parsed.data.durationMinutes,
      focus: parsed.data.focus,
      name: parsed.data.name,
      details: parsed.data.details,
      completed: parsed.data.completed,
      sortOrder: parsed.data.sortOrder,
    })
    .onConflictDoUpdate({
      target: trainingItems.id,
      set: {
        planTitle: parsed.data.planTitle,
        planType: parsed.data.planType,
        scheduleDays: parsed.data.scheduleDays,
        durationMinutes: parsed.data.durationMinutes,
        focus: parsed.data.focus,
        name: parsed.data.name,
        details: parsed.data.details,
        completed: parsed.data.completed,
        sortOrder: parsed.data.sortOrder,
        updatedAt: new Date(),
      },
      setWhere: eq(trainingItems.userId, auth.session.userId),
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

  const parsed = validatePlanItemPatch(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: 'validation_error', message: parsed.error }, { status: 400 });
  }

  const [updated] = await db
    .update(trainingItems)
    .set({ ...parsed.data.updates, updatedAt: new Date() })
    .where(and(eq(trainingItems.id, parsed.data.id), eq(trainingItems.userId, auth.session.userId)))
    .returning();

  if (!updated) {
    // Fallback resiliente: se o item ainda não foi inserido (ex.: clique rápido após criação,
    // restauração de desfazer ou item local migrado), realiza upsert seguro vinculado ao usuário.
    const fallbackCreate = validateTrainingItemCreate(body);
    if (fallbackCreate.ok) {
      const [inserted] = await db
        .insert(trainingItems)
        .values({
          id: parsed.data.id,
          userId: auth.session.userId,
          planTitle: fallbackCreate.data.planTitle,
          planType: fallbackCreate.data.planType,
          scheduleDays: fallbackCreate.data.scheduleDays,
          durationMinutes: fallbackCreate.data.durationMinutes,
          focus: fallbackCreate.data.focus,
          name: fallbackCreate.data.name,
          details: fallbackCreate.data.details,
          completed: parsed.data.updates.completed ?? fallbackCreate.data.completed,
          sortOrder: fallbackCreate.data.sortOrder,
        })
        .onConflictDoUpdate({
          target: trainingItems.id,
          set: { ...parsed.data.updates, updatedAt: new Date() },
          setWhere: eq(trainingItems.userId, auth.session.userId),
        })
        .returning();

      if (inserted) {
        return NextResponse.json({ item: inserted }, { status: 200 });
      }
    }

    return NextResponse.json(
      { error: 'not_found', message: 'Item de treino não encontrado.' },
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
    .delete(trainingItems)
    .where(and(eq(trainingItems.id, parsedId.data), eq(trainingItems.userId, auth.session.userId)))
    .returning({ id: trainingItems.id });

  if (!deleted) {
    return NextResponse.json(
      { error: 'not_found', message: 'Item de treino não encontrado.' },
      { status: 404 },
    );
  }

  return NextResponse.json({ ok: true, id: deleted.id }, { status: 200 });
}
