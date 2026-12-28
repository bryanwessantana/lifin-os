import { and, eq } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@/db';
import { goalMovements, goals, transactions } from '@/db/schema';
import { requireSession } from '@/lib/server/auth';
import {
  parseUuid,
  validateGoalMovementCreate,
  validateGoalMovementPatch,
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

  const parsed = validateGoalMovementCreate(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: 'validation_error', message: parsed.error }, { status: 400 });
  }

  const [ownedGoal] = await db
    .select({ id: goals.id, name: goals.name })
    .from(goals)
    .where(and(eq(goals.id, parsed.data.goalId), eq(goals.userId, userId)))
    .limit(1);

  if (!ownedGoal) {
    return NextResponse.json(
      { error: 'not_found', message: 'Meta não encontrada.' },
      { status: 404 },
    );
  }

  const [created] = await db
    .insert(goalMovements)
    .values({
      ...(parsed.data.id ? { id: parsed.data.id } : {}),
      userId,
      goalId: parsed.data.goalId,
      monthKey: parsed.data.monthKey,
      date: parsed.data.date,
      type: parsed.data.type,
      amount: parsed.data.amount,
      description: parsed.data.description,
      paymentMethod: parsed.data.paymentMethod,
    })
    .returning();

  // Espelha aportes como saída em "Reserva / Metas" quando solicitado ou padrão do fluxo
  let linkedTransactionId: string | null = null;
  if (parsed.data.type === 'APORTE') {
    const [tx] = await db
      .insert(transactions)
      .values({
        ...(parsed.data.linkedExpenseId ? { id: parsed.data.linkedExpenseId } : {}),
        userId,
        kind: 'EXPENSE',
        monthKey: parsed.data.monthKey,
        description: parsed.data.description || `Aporte ${ownedGoal.name}`,
        category: 'Reserva / Metas',
        amount: parsed.data.amount,
        transactionDate: parsed.data.date,
        paidDate: parsed.data.date,
        paymentMethod: parsed.data.paymentMethod ?? 'Cofrinho',
        status: 'PAGO',
        isPlanned: true,
        isFixed: false,
        goalId: ownedGoal.id,
        goalMovementId: created.id,
      })
      .returning({ id: transactions.id });
    linkedTransactionId = tx?.id ?? null;
  }

  return NextResponse.json({ item: created, linkedTransactionId }, { status: 201 });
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

  const parsed = validateGoalMovementPatch(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: 'validation_error', message: parsed.error }, { status: 400 });
  }

  const [updated] = await db
    .update(goalMovements)
    .set(parsed.data.updates)
    .where(and(eq(goalMovements.id, parsed.data.id), eq(goalMovements.userId, userId)))
    .returning();

  if (!updated) {
    return NextResponse.json(
      { error: 'not_found', message: 'Movimentação não encontrada.' },
      { status: 404 },
    );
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
    .delete(goalMovements)
    .where(and(eq(goalMovements.id, parsedId.data), eq(goalMovements.userId, userId)))
    .returning({ id: goalMovements.id });

  if (!deleted) {
    return NextResponse.json(
      { error: 'not_found', message: 'Movimentação não encontrada.' },
      { status: 404 },
    );
  }

  return NextResponse.json({ ok: true, id: deleted.id }, { status: 200 });
}
