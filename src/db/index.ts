import { neon } from '@neondatabase/serverless';
import { drizzle, type NeonHttpDatabase } from 'drizzle-orm/neon-http';
import * as schema from './schema';

export type LifinDb = NeonHttpDatabase<typeof schema>;

let cachedDb: LifinDb | null = null;

/** Indica se a conexão PostgreSQL (Neon) está configurada no servidor. */
export function isDatabaseConfigured(): boolean {
  return typeof window === 'undefined' && Boolean(process.env.DATABASE_URL?.trim());
}

/**
 * Retorna o cliente Drizzle tipado conectado via `@neondatabase/serverless`.
 * Inicializado sob demanda para não quebrar o build quando `DATABASE_URL` estiver ausente.
 */
export function getDb(): LifinDb {
  if (typeof window !== 'undefined') {
    throw new Error('O cliente de banco de dados (src/db/index.ts) é exclusivo do servidor.');
  }

  if (cachedDb) return cachedDb;

  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error(
      'DATABASE_URL não configurada. Defina a variável de ambiente no servidor antes de executar consultas.',
    );
  }

  const sqlClient = neon(url);
  cachedDb = drizzle(sqlClient, { schema });
  return cachedDb;
}

/**
 * Cliente Drizzle lazy: permite importar `db` em rotas e serviços sem exigir
 * `DATABASE_URL` em tempo de build estático.
 */
export const db: LifinDb = new Proxy({} as LifinDb, {
  get(_target, prop, receiver) {
    const instance = getDb();
    const value = Reflect.get(instance, prop, receiver);
    return typeof value === 'function' ? value.bind(instance) : value;
  },
});

export { schema };
