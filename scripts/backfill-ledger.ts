import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import { Pool } from 'pg';

import { schema } from '../src/common/database/schema';

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set');
  }

  const dryRun = process.argv.includes('--dry-run');
  const pool = new Pool({ connectionString });
  const db = drizzle(pool, { schema });

  try {
    if (dryRun) {
      const [counts] = (
        await db.execute(sql`
          SELECT
            (SELECT COUNT(*) FROM enrollments e
              INNER JOIN courses c ON c.id = e.course_id
              WHERE e.access_type = 'full' AND e.price_paid::numeric > 0) AS full_sales,
            (SELECT COUNT(*) FROM module_enrollments me WHERE me.price_paid::numeric > 0) AS module_sales,
            (SELECT COUNT(*) FROM refund_requests r WHERE r.status = 'approved') AS refunds,
            (SELECT COUNT(*) FROM settlements) AS settlements,
            (SELECT COUNT(*) FROM ledger_entries) AS existing_entries
        `)
      ).rows as unknown as Record<string, string>[];
      console.log('Dry run, nothing written.');
      console.table(counts);
      return;
    }

    const fullSales = await db.execute(sql`
      INSERT INTO ledger_entries (
        instructor_id, type, direction, gross_amount, split_percentage, amount,
        course_id, student_id, source_type, source_id, occurred_at
      )
      SELECT
        c.teacher_id,
        'sale',
        'credit',
        e.price_paid::numeric,
        COALESCE(c.split_percentage::numeric, 0),
        ROUND(e.price_paid::numeric * COALESCE(c.split_percentage::numeric, 0) / 100, 2),
        c.id,
        e.student_id,
        'enrollment',
        e.id::text,
        e.enrolled_at
      FROM enrollments e
      INNER JOIN courses c ON c.id = e.course_id
      WHERE e.access_type = 'full'
        AND e.price_paid IS NOT NULL
        AND e.price_paid::numeric > 0
      ON CONFLICT (source_type, source_id, type) DO NOTHING
    `);
    console.log(`Course sales booked: ${fullSales.rowCount ?? 0}`);

    const moduleSales = await db.execute(sql`
      INSERT INTO ledger_entries (
        instructor_id, type, direction, gross_amount, split_percentage, amount,
        course_id, module_id, student_id, source_type, source_id, occurred_at
      )
      SELECT
        c.teacher_id,
        'sale',
        'credit',
        me.price_paid::numeric,
        COALESCE(c.split_percentage::numeric, 0),
        ROUND(me.price_paid::numeric * COALESCE(c.split_percentage::numeric, 0) / 100, 2),
        c.id,
        me.module_id,
        me.student_id,
        'module_enrollment',
        me.id::text,
        me.enrolled_at
      FROM module_enrollments me
      INNER JOIN courses c ON c.id = me.course_id
      WHERE me.price_paid IS NOT NULL
        AND me.price_paid::numeric > 0
      ON CONFLICT (source_type, source_id, type) DO NOTHING
    `);
    console.log(`Module sales booked: ${moduleSales.rowCount ?? 0}`);

    const refunds = await db.execute(sql`
      INSERT INTO ledger_entries (
        instructor_id, type, direction, gross_amount, split_percentage, amount,
        course_id, student_id, transaction_id, source_type, source_id, occurred_at, note
      )
      SELECT
        c.teacher_id,
        'refund',
        'debit',
        t.amount::numeric,
        COALESCE(c.split_percentage::numeric, 0),
        ROUND(t.amount::numeric * COALESCE(c.split_percentage::numeric, 0) / 100, 2),
        c.id,
        r.student_id,
        t.id,
        'refund_request',
        r.id::text,
        COALESCE(r.reviewed_at, r.created_at),
        'Backfilled from refund request'
      FROM refund_requests r
      INNER JOIN transactions t ON t.id = r.transaction_id
      INNER JOIN courses c ON c.id = t.course_id
      WHERE r.status = 'approved'
      ON CONFLICT (source_type, source_id, type) DO NOTHING
    `);
    console.log(`Refunds booked: ${refunds.rowCount ?? 0}`);

    const settlements = await db
      .select({
        id: schema.settlements.id,
        instructorId: schema.settlements.instructorId,
        amount: schema.settlements.amount,
        createdAt: schema.settlements.createdAt,
      })
      .from(schema.settlements)
      .orderBy(schema.settlements.createdAt);

    let claimed = 0;
    for (const settlement of settlements) {
      await db.execute(sql`
        INSERT INTO ledger_entries (
          instructor_id, type, direction, gross_amount, split_percentage, amount,
          source_type, source_id, settlement_id, occurred_at
        )
        VALUES (
          ${settlement.instructorId}, 'payout', 'debit', ${settlement.amount}, 100,
          ${settlement.amount}, 'settlement', ${String(settlement.id)},
          ${settlement.id}, ${settlement.createdAt}
        )
        ON CONFLICT (source_type, source_id, type) DO NOTHING
      `);

      const result = await db.execute(sql`
        WITH running AS (
          SELECT
            id,
            SUM(amount) OVER (ORDER BY occurred_at, id) AS cumulative
          FROM ledger_entries
          WHERE instructor_id = ${settlement.instructorId}
            AND settlement_id IS NULL
            AND type = 'sale'
            AND occurred_at <= ${settlement.createdAt}
        )
        UPDATE ledger_entries l
        SET settlement_id = ${settlement.id}
        FROM running
        WHERE l.id = running.id
          AND running.cumulative <= ${settlement.amount}::numeric
      `);
      claimed += result.rowCount ?? 0;
    }
    console.log(
      `Settlements booked: ${settlements.length} (claimed ${claimed} sale entries)`,
    );

    const balances = await db.execute(sql`
      SELECT
        u.name,
        SUM(CASE WHEN l.type = 'sale' THEN l.amount ELSE 0 END) AS earned,
        SUM(CASE WHEN l.type = 'refund' THEN l.amount ELSE 0 END) AS refunded,
        SUM(CASE WHEN l.type = 'payout' THEN l.amount ELSE 0 END) AS paid,
        SUM(CASE WHEN l.direction = 'credit' THEN l.amount ELSE -l.amount END) AS balance_due
      FROM ledger_entries l
      INNER JOIN "user" u ON u.id = l.instructor_id
      GROUP BY u.name
      ORDER BY u.name
    `);
    console.log('\nReconstructed balances:');
    console.table(balances.rows);
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
