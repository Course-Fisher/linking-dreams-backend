import { randomUUID } from 'node:crypto';

import 'dotenv/config';
import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { schema } from '../../src/common/database/schema';
import { PLATFORM_ORG_NAME, PLATFORM_ORG_SLUG } from '../../src/config/auth';
import { buildCredentialAccount } from './seed-helpers';

export type Database = NodePgDatabase<typeof schema>;

const ADMIN_EMAIL = 'linkingdreamsadmin@gmail.com';
const ADMIN_PASSWORD = 'SuperAdmin@123';

export interface SeededAccount {
  id: string;
  email: string;
  password: string;
  role: 'admin';
}

const TABLES_TO_TRUNCATE = [
  'invitation',
  'organization_role',
  'member',
  'organization',
  'session',
  'account',
  'verification',
  'user',
];

async function truncateAll(db: Database): Promise<void> {
  console.warn(
    `Truncating ${TABLES_TO_TRUNCATE.length} tables, this deletes ALL data in the connected database.`,
  );
  const tableList = TABLES_TO_TRUNCATE.map((table) => `"${table}"`).join(', ');
  await db.execute(
    sql.raw(`TRUNCATE TABLE ${tableList} RESTART IDENTITY CASCADE`),
  );
}

async function seedAdmin(db: Database): Promise<SeededAccount> {
  const userId = randomUUID();
  const now = new Date();
  await db.insert(schema.user).values({
    id: userId,
    name: 'Linking Dreams Admin',
    email: ADMIN_EMAIL,
    emailVerified: true,
    role: 'admin',
    createdAt: now,
    updatedAt: now,
  });
  const account = await buildCredentialAccount(userId, ADMIN_PASSWORD);
  await db.insert(schema.account).values(account);

  const organizationId = randomUUID();
  await db.insert(schema.organization).values({
    id: organizationId,
    name: PLATFORM_ORG_NAME,
    slug: PLATFORM_ORG_SLUG,
    kind: 'platform',
    createdAt: now,
  });
  await db.insert(schema.member).values({
    id: randomUUID(),
    organizationId,
    userId,
    role: 'owner',
    createdAt: now,
  });

  return {
    id: userId,
    email: ADMIN_EMAIL,
    password: ADMIN_PASSWORD,
    role: 'admin',
  };
}

function printSummary(admin: SeededAccount): void {
  console.log('\nSeed complete. Seeded account:\n');
  console.table([
    { email: admin.email, password: admin.password, role: admin.role },
  ]);
  console.log(
    `\nAdmin is a member (owner) of the platform org. Log in as ${admin.email} to get a session with an active organization.\n`,
  );
}

async function main(): Promise<void> {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool, { schema });

  try {
    await truncateAll(db);
    const admin = await seedAdmin(db);
    printSummary(admin);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error('Seed failed:', error);
  process.exitCode = 1;
});
