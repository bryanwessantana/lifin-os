import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { datedMilestones } from '@/db/schema';

/**
 * Executa a consulta com fallback caso o banco ainda não tenha recebido
 * `npm run db:push` com a tabela `dated_milestones` (42P01), para que a conta continue abrindo.
 */
export async function withMissingTableFallback<T>(query: PromiseLike<T>, fallback: T): Promise<T> {
  try {
    return await query;
  } catch (err) {
    const e = err as { code?: string; cause?: { code?: string } } | null;
    if ((e?.code ?? e?.cause?.code) !== '42P01') throw err;
    console.warn('Tabela dated_milestones ausente no banco (execute `npm run db:push`).');
    return fallback;
  }
}

export function loadDatedMilestones(userId: string) {
  return withMissingTableFallback(
    db.select().from(datedMilestones).where(eq(datedMilestones.userId, userId)),
    [],
  );
}
