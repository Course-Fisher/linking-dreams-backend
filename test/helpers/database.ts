import { PGlite } from '@electric-sql/pglite';
import { getTableName, is, sql } from 'drizzle-orm';
import { PgTable } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/pglite';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { pushSchema } from 'drizzle-kit/api';

import { schema } from '@db/schema';

export type TestDatabase = NodePgDatabase<typeof schema>;

export interface TestDatabaseHandle {
  db: TestDatabase;
  reset: () => Promise<void>;
  close: () => Promise<void>;
}

const tableNames = Object.values(schema)
  .filter((value): value is PgTable => is(value, PgTable))
  .map((table) => getTableName(table));

export async function createTestDatabase(): Promise<TestDatabaseHandle> {
  const client = new PGlite();
  const pgliteDb = drizzle(client, { schema });
  const { apply } = await pushSchema(schema as any, pgliteDb as any);
  await apply();

  const db = pgliteDb as unknown as TestDatabase;
  const quoted = tableNames.map((name) => `"${name}"`).join(', ');

  return {
    db,
    reset: async () => {
      await db.execute(
        sql.raw(`TRUNCATE TABLE ${quoted} RESTART IDENTITY CASCADE`),
      );
    },
    close: () => client.close(),
  };
}
