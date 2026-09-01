import { randomUUID } from 'node:crypto';

import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { schema } from '../src/common/database/schema';
import { buildCredentialAccount } from './seed/seed-helpers';

const EMAIL =
  process.env.TEST_USER_EMAIL ?? 'playstore.reviewer@coursefisher.com';
const PASSWORD = process.env.TEST_USER_PASSWORD ?? 'PlayStoreReview@123';

async function main(): Promise<void> {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool, { schema });

  try {
    const userId = randomUUID();
    const now = new Date();

    await db.insert(schema.user).values({
      id: userId,
      name: 'Play Store Reviewer',
      email: EMAIL,
      emailVerified: true,
      accountType: 'student',
      createdAt: now,
      updatedAt: now,
    });

    const account = await buildCredentialAccount(userId, PASSWORD);
    await db.insert(schema.account).values(account);

    console.log('\nTest student account created:\n');
    console.table([{ email: EMAIL, password: PASSWORD }]);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error('Failed to create test user:', error);
  process.exitCode = 1;
});
