import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

function describe(error: unknown, depth = 0): string {
  if (!(error instanceof Error)) return String(error);
  const indent = '  '.repeat(depth);
  const code = (error as { code?: string }).code;
  const lines = [`${indent}${error.name}: ${error.message}`];
  if (code) lines.push(`${indent}  code: ${code}`);
  for (const key of [
    'detail',
    'hint',
    'where',
    'schema',
    'table',
    'constraint',
  ]) {
    const value = (error as unknown as Record<string, unknown>)[key];
    if (typeof value === 'string' || typeof value === 'number') {
      lines.push(`${indent}  ${key}: ${value}`);
    }
  }
  const nested = (error as { cause?: unknown }).cause;
  if (nested) lines.push(describe(nested, depth + 1));
  const aggregate = (error as { errors?: unknown[] }).errors;
  if (Array.isArray(aggregate)) {
    for (const inner of aggregate) lines.push(describe(inner, depth + 1));
  }
  return lines.join('\n');
}

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set');
  }

  const host = new URL(connectionString).host;
  console.log(`Migrating ${host} …`);

  const pool = new Pool({ connectionString, connectionTimeoutMillis: 15_000 });
  const db = drizzle(pool);

  try {
    await migrate(db, { migrationsFolder: './drizzle' });
    const applied = await pool.query<{ count: string }>(
      'select count(*)::text as count from drizzle.__drizzle_migrations',
    );
    console.log(`Done. ${applied.rows[0].count} migration(s) recorded.`);
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error('\nMigration failed:\n');
  console.error(describe(error));
  process.exit(1);
});
