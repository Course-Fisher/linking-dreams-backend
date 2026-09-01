import { randomUUID } from 'node:crypto';

import { eq } from 'drizzle-orm';

import { schema } from '../../src/common/database/schema';
import { buildCredentialAccount } from '../utils/accounts';
import { type Database, runSeed } from '../utils/db';

export const PLAYSTORE_EMAIL =
  process.env.TEST_USER_EMAIL ?? 'playstore.reviewer@coursefisher.com';
export const PLAYSTORE_PASSWORD =
  process.env.TEST_USER_PASSWORD ?? 'PlayStoreReview@123';

export async function getOrCreatePlaystoreUser(db: Database): Promise<string> {
  const existing = await db.query.user.findFirst({
    where: eq(schema.user.email, PLAYSTORE_EMAIL),
    columns: { id: true },
  });
  if (existing) {
    console.log(`Reusing Play Store reviewer: ${PLAYSTORE_EMAIL}`);
    return existing.id;
  }

  const userId = randomUUID();
  const now = new Date();

  await db.insert(schema.user).values({
    id: userId,
    name: 'Play Store Reviewer',
    email: PLAYSTORE_EMAIL,
    emailVerified: true,
    accountType: 'student',
    createdAt: now,
    updatedAt: now,
  });
  await db
    .insert(schema.account)
    .values(await buildCredentialAccount(userId, PLAYSTORE_PASSWORD));

  console.log(`Created Play Store reviewer: ${PLAYSTORE_EMAIL}`);
  return userId;
}

runSeed('playstore-user', async (db) => {
  await getOrCreatePlaystoreUser(db);
  console.table([
    {
      login: PLAYSTORE_EMAIL,
      password: PLAYSTORE_PASSWORD,
      signInWith: 'email',
    },
  ]);
});
