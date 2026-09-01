import { basename } from 'node:path';

import 'dotenv/config';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { schema } from '../../src/common/database/schema';

export type Database = NodePgDatabase<typeof schema>;

export function connectionString(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  return url
    .replace('sslmode=verify-full', 'sslmode=require')
    .replace(/[?&]channel_binding=require/, '');
}

export async function withDatabase<T>(
  run: (db: Database) => Promise<T>,
): Promise<T> {
  const pool = new Pool({ connectionString: connectionString() });
  try {
    return await run(drizzle(pool, { schema }));
  } finally {
    await pool.end();
  }
}

export function runSeed(name: string, run: (db: Database) => Promise<void>) {
  withDatabase(run).catch((error: unknown) => {
    console.error(`${name} seed failed:`, error);
    process.exitCode = 1;
  });
}

export function isEntrypoint(moduleFilename: string): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  return (
    basename(moduleFilename).replace(/\.[cm]?[jt]s$/, '') ===
    basename(entry).replace(/\.[cm]?[jt]s$/, '')
  );
}
