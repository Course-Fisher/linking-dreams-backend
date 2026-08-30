import 'dotenv/config';
import { and, eq, ne } from 'drizzle-orm';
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
    const stale = await db
      .select({
        userId: schema.user.id,
        name: schema.user.name,
        email: schema.user.email,
        role: schema.user.role,
      })
      .from(schema.instructorProfiles)
      .innerJoin(
        schema.user,
        eq(schema.user.id, schema.instructorProfiles.userId),
      )
      .where(
        and(
          eq(schema.instructorProfiles.verificationStatus, 'approved'),
          ne(schema.user.role, 'instructor'),
        ),
      );

    if (stale.length === 0) {
      console.log('Every approved instructor already has role=instructor.');
      return;
    }

    for (const person of stale) {
      await db
        .update(schema.user)
        .set({ role: 'instructor' })
        .where(eq(schema.user.id, person.userId));

      console.log(
        `${person.name} <${person.email}>: ${person.role} -> instructor`,
      );
    }

    console.log(`\nUpgraded ${stale.length} approved instructor(s).`);
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
