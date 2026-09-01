import { randomUUID } from 'node:crypto';

import { eq } from 'drizzle-orm';

import { schema } from '../../src/common/database/schema';
import { buildCredentialAccount, INSTRUCTOR_EMAIL } from '../utils/accounts';
import { type Database, isEntrypoint, runSeed } from '../utils/db';

export const SEED_INSTRUCTOR_EMAIL =
  process.env.SEED_INSTRUCTOR_EMAIL ?? INSTRUCTOR_EMAIL;
export const INSTRUCTOR_PASSWORD = 'Instructor@123';

const INSTRUCTOR_BIO =
  'Data scientist and educator with 10+ years building and teaching machine learning systems.';

export async function getOrCreateInstructor(db: Database): Promise<string> {
  const existing = await db.query.user.findFirst({
    where: eq(schema.user.email, SEED_INSTRUCTOR_EMAIL),
    columns: { id: true, name: true },
  });
  if (existing) {
    console.log(`Reusing instructor: ${existing.name} (${existing.id})`);
    return existing.id;
  }

  const userId = randomUUID();
  const now = new Date();

  await db.insert(schema.user).values({
    id: userId,
    name: 'Dr. Maya Chen',
    email: SEED_INSTRUCTOR_EMAIL,
    emailVerified: true,
    role: 'instructor',
    accountType: 'instructor',
    bio: INSTRUCTOR_BIO,
    createdAt: now,
    updatedAt: now,
  });
  await db
    .insert(schema.account)
    .values(await buildCredentialAccount(userId, INSTRUCTOR_PASSWORD));
  await db.insert(schema.instructorProfiles).values({
    userId,
    bio: INSTRUCTOR_BIO,
    qualifications:
      'PhD in Computer Science (Machine Learning), Stanford University',
    expertiseAreas: 'Machine Learning, Deep Learning, Data Science, Python',
    yearsOfExperience: 10,
    verificationStatus: 'approved',
    verifiedAt: now,
  });

  console.log(`Created instructor: ${SEED_INSTRUCTOR_EMAIL}`);
  return userId;
}

if (isEntrypoint(__filename)) {
  runSeed('instructor', async (db) => {
    await getOrCreateInstructor(db);
    console.table([
      {
        login: SEED_INSTRUCTOR_EMAIL,
        password: INSTRUCTOR_PASSWORD,
        signInWith: 'email',
      },
    ]);
  });
}
