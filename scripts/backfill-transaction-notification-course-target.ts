import 'dotenv/config';
import { and, eq, inArray, isNull } from 'drizzle-orm';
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
    const broken = await db
      .select({
        id: schema.notifications.id,
        relatedId: schema.notifications.relatedId,
      })
      .from(schema.notifications)
      .where(
        and(
          inArray(schema.notifications.type, ['transaction_completed']),
          isNull(schema.notifications.targetType),
        ),
      );

    console.log(`Found ${broken.length} transaction_completed notification(s).`);

    const transactionIds = broken
      .filter((n) => n.relatedId !== null)
      .map((n) => n.relatedId as number);

    if (transactionIds.length === 0) {
      console.log('Nothing to backfill.');
      return;
    }

    const transactions = await db
      .select({ id: schema.transactions.id, courseId: schema.transactions.courseId })
      .from(schema.transactions)
      .where(inArray(schema.transactions.id, transactionIds));

    const courseByTransaction = new Map(
      transactions.map((t) => [t.id, t.courseId]),
    );

    let updated = 0;
    let skipped = 0;

    for (const notification of broken) {
      if (notification.relatedId === null) {
        skipped += 1;
        continue;
      }

      const courseId = courseByTransaction.get(notification.relatedId);
      if (courseId === undefined) {
        skipped += 1;
        continue;
      }

      await db
        .update(schema.notifications)
        .set({
          relatedId: courseId,
          targetType: 'course',
          targetCourseId: courseId,
        })
        .where(eq(schema.notifications.id, notification.id));

      updated += 1;
    }

    console.log(
      `Rewrote ${updated} notification(s) to target their purchased course; skipped ${skipped}.`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error('Backfill failed:', error);
  process.exit(1);
});