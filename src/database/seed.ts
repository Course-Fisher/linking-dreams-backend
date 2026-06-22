import 'dotenv/config';
import { sql } from 'drizzle-orm';
import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { schema } from '../common/database/schema';

export type Database = NodePgDatabase<typeof schema>;

const TABLES_TO_TRUNCATE = [
  'lesson_progress',
  'reviews',
  'wishlists',
  'notifications',
  'transactions',
  'enrollments',
  'course_resources',
  'announcements',
  'lessons',
  'sections',
  'courses',
  'categories',
  'banners',
  'instructor_documents',
  'instructor_profiles',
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
  await db.execute(sql.raw(`TRUNCATE TABLE ${tableList} RESTART IDENTITY CASCADE`));
}

async function main(): Promise<void> {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool, { schema });

  try {
    await truncateAll(db);
    console.log('Truncate complete.');
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error('Seed failed:', error);
  process.exitCode = 1;
});
