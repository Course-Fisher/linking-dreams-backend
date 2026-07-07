import 'dotenv/config';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { schema } from '../src/common/database/schema';

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set');
  }

  const pool = new Pool({ connectionString });
  const db = drizzle(pool, { schema });

  try {
    const unverified = await db
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(eq(schema.user.emailVerified, false));

    console.log(`Found ${unverified.length} unverified user(s).`);

    if (unverified.length === 0) {
      console.log('Nothing to backfill.');
      return;
    }

    const updated = await db
      .update(schema.user)
      .set({ emailVerified: true })
      .where(eq(schema.user.emailVerified, false))
      .returning({ id: schema.user.id, email: schema.user.email });

    console.log(`Marked ${updated.length} existing user(s) as email-verified.`);
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error('Backfill failed:', error);
  process.exit(1);
});
