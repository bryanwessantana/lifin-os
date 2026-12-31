import { and, eq, inArray } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@/db';
import { transactions } from '@/db/schema';
import { isSameFixedSeries } from '@/lib/months';
import { requireSession } from '@/lib/server/auth';
import { validateTransactionSeries } from '@/lib/server/dataValidation';

/**
 * Aplica, em uma única transação, as alterações nas ocorrências futuras de uma Conta Fixa.
 * Só toca em saídas pendentes do próprio usuário e não recria meses que já têm a ocorrência.
 */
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

  const parsed = validateTransactionSeries(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: 'validation_error', message: parsed.error }, { status: 400 });
  }
  const { creates, updates, deletes } = parsed.data;

  const existing =
    creates.length > 0
      ? await db
          .select({
            monthKey: transactions.monthKey,
            description: transactions.description,
            category: transactions.category,
            isFixed: transactions.isFixed,
            fixedBillKey: transactions.fixedBillKey,
          })
          .from(transactions)
          .where(
            and(
              eq(transactions.userId, userId),
              eq(transactions.kind, 'EXPENSE'),
              inArray(transactions.monthKey, [...new Set(creates.map((c) => c.monthKey))]),
            ),
          )
      : [];
  const isDuplicate = (item: (typeof creates)[number]) =>
    existing.some(
      (row) =>
        row.monthKey === item.monthKey &&
        isSameFixedSeries(
          { ...row, fixedBillId: row.fixedBillKey ?? undefined },
          { ...item, fixedBillId: item.fixedBillKey ?? undefined },
        ),
    );
  const toInsert = creates.filter((item) => !isDuplicate(item));

  const pendingOwned = and(
    eq(transactions.userId, userId),
    eq(transactions.kind, 'EXPENSE'),
    eq(transactions.status, 'PENDENTE'),
  );
  const queries = [
    ...(toInsert.length > 0
      ? [db.insert(transactions).values(toInsert.map((item) => ({ ...item, userId })))]
      : []),
    ...updates.map(({ id, updates: changes }) =>
      db
        .update(transactions)
        .set({ ...changes, updatedAt: new Date() })
        .where(and(eq(transactions.id, id), pendingOwned)),
    ),
    ...(deletes.length > 0
      ? [db.delete(transactions).where(and(inArray(transactions.id, deletes), pendingOwned))]
      : []),
  ];

  const [first, ...rest] = queries;
  // `batch` executa tudo em uma transação no driver HTTP do Neon
  if (first) await db.batch([first, ...rest]);

  return NextResponse.json(
    { ok: true, skippedIds: creates.filter(isDuplicate).map((item) => item.id) },
    { status: 200 },
  );
}
