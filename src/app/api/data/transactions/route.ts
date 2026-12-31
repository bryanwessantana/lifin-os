import { and, eq } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@/db';
import { goalMovements, goals, transactions } from '@/db/schema';
import { requireSession } from '@/lib/server/auth';
import {
  parseUuid,
  validateTransactionCreate,
  validateTransactionPatch,
} from '@/lib/server/dataValidation';

export async function POST(request: NextRequest) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const userId = auth.session.userId;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json', message: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = validateTransactionCreate(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: 'validation_error', message: parsed.error }, { status: 400 });
  }

  const data = parsed.data;
  if (data.goalId) {
    const ownedGoal = await db
      .select({ id: goals.id })
      .from(goals)
      .where(and(eq(goals.id, data.goalId), eq(goals.userId, userId)))
      .limit(1);
    if (!ownedGoal[0]) {
      return NextResponse.json(
        { error: 'goal_not_found', message: 'Meta vinculada não encontrada.' },
        { status: 404 },
      );
    }
  }

  // Saída pendente ainda não tem movimento na meta: gravar o ID violaria a chave estrangeira
  const hasMovement =
    data.kind === 'EXPENSE' &&
    Boolean(data.goalId) &&
    data.status === 'PAGO' &&
    Number(data.amount) > 0;
  let movementId = hasMovement ? data.goalMovementId : null;
  if (hasMovement && data.goalId) {
    const [mov] = await db
      .insert(goalMovements)
      .values({
        ...(movementId ? { id: movementId } : {}),
        userId,
        goalId: data.goalId,
        monthKey: data.monthKey,
        date: data.paidDate ?? data.transactionDate,
        type: 'APORTE',
        amount: data.amount,
        description: data.description,
        paymentMethod: data.paymentMethod,
      })
      .onConflictDoNothing()
      .returning({ id: goalMovements.id });
    if (mov) movementId = mov.id;
  }

  const [created] = await db
    .insert(transactions)
    .values({
      ...(data.id ? { id: data.id } : {}),
      userId,
      kind: data.kind,
      monthKey: data.monthKey,
      description: data.description,
      category: data.category,
      amount: data.amount,
      transactionDate: data.transactionDate,
      paidDate: data.paidDate,
      paymentMethod: data.paymentMethod,
      status: data.status,
      isPlanned: data.isPlanned,
      isFixed: data.isFixed,
      fixedBillKey: data.fixedBillKey,
      goalId: data.goalId,
      goalMovementId: movementId,
      installmentCurrent: data.installmentCurrent,
      installmentTotal: data.installmentTotal,
      notes: data.notes,
    })
    .returning();

  return NextResponse.json({ item: created }, { status: 201 });
}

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

  const parsed = validateTransactionPatch(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: 'validation_error', message: parsed.error }, { status: 400 });
  }

  const { id } = parsed.data;
  // O movimento é criado mais abaixo; até lá o ID informado não pode ser gravado (FK)
  const { goalMovementId: requestedMovementId, ...updates } = parsed.data.updates;
  const existingRows = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.id, id), eq(transactions.userId, userId)))
    .limit(1);
  const existing = existingRows[0];
  if (!existing) {
    return NextResponse.json(
      { error: 'not_found', message: 'Lançamento não encontrado.' },
      { status: 404 },
    );
  }

  if (updates.goalId) {
    const ownedGoal = await db
      .select({ id: goals.id })
      .from(goals)
      .where(and(eq(goals.id, updates.goalId), eq(goals.userId, userId)))
      .limit(1);
    if (!ownedGoal[0]) {
      return NextResponse.json(
        { error: 'goal_not_found', message: 'Meta vinculada não encontrada.' },
        { status: 404 },
      );
    }
  }

  const [updated] = await db
    .update(transactions)
    .set({
      ...updates,
      updatedAt: new Date(),
    })
    .where(and(eq(transactions.id, id), eq(transactions.userId, userId)))
    .returning();

  // Sincroniza movimentação de meta vinculada quando status/valor/meta mudam
  if (updated.kind === 'EXPENSE') {
    const shouldHaveMov =
      Boolean(updated.goalId) && updated.status === 'PAGO' && Number(updated.amount) > 0;
    if (!shouldHaveMov && existing.goalMovementId) {
      await db
        .delete(goalMovements)
        .where(
          and(eq(goalMovements.id, existing.goalMovementId), eq(goalMovements.userId, userId)),
        );
      await db
        .update(transactions)
        .set({ goalMovementId: null })
        .where(and(eq(transactions.id, id), eq(transactions.userId, userId)));
    } else if (shouldHaveMov && updated.goalId) {
      if (existing.goalMovementId) {
        await db
          .update(goalMovements)
          .set({
            goalId: updated.goalId,
            monthKey: updated.monthKey,
            date: updated.paidDate ?? updated.transactionDate,
            amount: updated.amount,
            description: updated.description,
            paymentMethod: updated.paymentMethod,
          })
          .where(
            and(eq(goalMovements.id, existing.goalMovementId), eq(goalMovements.userId, userId)),
          );
      } else {
        const [mov] = await db
          .insert(goalMovements)
          .values({
            ...(requestedMovementId ? { id: requestedMovementId } : {}),
            userId,
            goalId: updated.goalId,
            monthKey: updated.monthKey,
            date: updated.paidDate ?? updated.transactionDate,
            type: 'APORTE',
            amount: updated.amount,
            description: updated.description,
            paymentMethod: updated.paymentMethod,
          })
          .onConflictDoNothing()
          .returning({ id: goalMovements.id });
        if (mov) {
          await db
            .update(transactions)
            .set({ goalMovementId: mov.id })
            .where(and(eq(transactions.id, id), eq(transactions.userId, userId)));
        }
      }
    }
  }

  return NextResponse.json({ item: updated }, { status: 200 });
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
    .delete(transactions)
    .where(and(eq(transactions.id, parsedId.data), eq(transactions.userId, userId)))
    .returning();

  if (!deleted) {
    return NextResponse.json(
      { error: 'not_found', message: 'Lançamento não encontrado.' },
      { status: 404 },
    );
  }

  if (deleted.goalMovementId) {
    await db
      .delete(goalMovements)
      .where(and(eq(goalMovements.id, deleted.goalMovementId), eq(goalMovements.userId, userId)));
  }

  return NextResponse.json({ ok: true, id: deleted.id }, { status: 200 });
}
