import 'dotenv/config';
import { and, eq, or } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { schema } from '../src/common/database/schema';
import { hashPassword, SCRYPT_PARAMS } from '../src/config/password';

const USERNAME = 'linkingdreamsadmin';
const NEW_PASSWORD = 'CourseFisher@111';

const DATABASE_URL = (process.env.DATABASE_URL ?? '')
  .replace('sslmode=verify-full', 'sslmode=require')
  .replace(/[?&]channel_binding=require/, '');

async function main() {
  if (!DATABASE_URL) throw new Error('DATABASE_URL is not set');

  const pool = new Pool({ connectionString: DATABASE_URL });
  const db = drizzle(pool, { schema });

  try {
    const user = await db.query.user.findFirst({
      where: or(
        eq(schema.user.username, USERNAME),
        eq(schema.user.email, USERNAME),
      ),
      columns: { id: true, email: true },
    });
    if (!user) throw new Error(`No user matching "${USERNAME}"`);

    const updated = await db
      .update(schema.account)
      .set({ password: await hashPassword(NEW_PASSWORD, SCRYPT_PARAMS) })
      .where(
        and(
          eq(schema.account.userId, user.id),
          eq(schema.account.providerId, 'credential'),
        ),
      )
      .returning({ id: schema.account.id });

    if (updated.length === 0) {
      throw new Error(`${user.email} has no password account to update`);
    }
    console.log(`Password updated for ${user.email}`);
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
