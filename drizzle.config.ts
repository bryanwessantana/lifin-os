import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'drizzle-kit';

function parseEnvFile(filePath: string): Record<string, string> {
  if (!fs.existsSync(filePath)) return {};
  const result: Record<string, string> = {};
  const raw = fs.readFileSync(filePath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    result[key] = val;
  }
  return result;
}

/**
 * Replica a precedência do Next.js (`.env.local` > `.env`) mesmo quando o
 * `drizzle-kit` pré-carrega `.env` via `dotenv` antes de importar este arquivo.
 * Variáveis definidas explicitamente no shell continuam tendo prioridade máxima.
 */
function loadLocalEnvFiles() {
  const dotenvVars = parseEnvFile(path.resolve(process.cwd(), '.env'));
  const envLocalVars = parseEnvFile(path.resolve(process.cwd(), '.env.local'));

  for (const [key, val] of Object.entries(envLocalVars)) {
    const current = process.env[key];
    const cameFromDotEnv = key in dotenvVars && current === dotenvVars[key];
    if (current === undefined || current === '' || cameFromDotEnv) {
      process.env[key] = val;
    }
  }

  for (const [key, val] of Object.entries(dotenvVars)) {
    if ((process.env[key] === undefined || process.env[key] === '') && val !== '') {
      process.env[key] = val;
    }
  }
}

loadLocalEnvFiles();

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || '',
  },
  strict: true,
  verbose: true,
});
