import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { paginate } from '@utils/pagination.util';
import { PaginationQueryDto } from '@dto/pagination.dto';
import type {
  DaybookQueryDto,
  FinanceRangeQueryDto,
} from './dto/finance-query.dto';

const SETTLED_ENROLLMENT_STATUSES = ['active', 'completed'] as const;

interface DaybookRow {
  id: string;
  type: 'sale' | 'refund' | 'payout';
  occurred_at: Date | null;
  instructor_id: string;
  instructor_name: string;
  course_title: string | null;
  student_name: string | null;
  gross_amount: string | null;
  instructor_amount: string | null;
  direction: 'credit' | 'debit';
}

interface LedgerEarnedRow {
  instructor_id: string;
  name: string;
  email: string;
  opening_earned: string | null;
  period_earned: string | null;
}

interface LedgerSettledRow {
  instructor_id: string;
  opening_settled: string | null;
  period_settled: string | null;
}

function parseRangeStart(value?: string) {
  return value ? new Date(value) : null;
}

function parseRangeEnd(value?: string) {
  if (!value) return null;
  const date = new Date(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    date.setUTCHours(23, 59, 59, 999);
  }
  return date;
}

@Injectable()
export class FinanceService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  async getInstructorBalances(query: PaginationQueryDto) {
    const { page = 1, limit = 10 } = query;
    const offset = (page - 1) * limit;

    const rows = await this.database
      .select({
        instructorId: schema.courses.teacherId,
        name: schema.user.name,
        email: schema.user.email,
        totalEarned: sql<string>`COALESCE(SUM(${schema.enrollments.pricePaid}::numeric * COALESCE(${schema.courses.splitPercentage}::numeric, 0) / 100), '0')`,
      })
      .from(schema.courses)
      .innerJoin(schema.user, eq(schema.courses.teacherId, schema.user.id))
      .leftJoin(
        schema.enrollments,
        and(
          eq(schema.enrollments.courseId, schema.courses.id),
          inArray(schema.enrollments.status, SETTLED_ENROLLMENT_STATUSES),
          eq(schema.enrollments.accessType, 'full'),
        ),
      )
      .groupBy(schema.courses.teacherId, schema.user.name, schema.user.email)
      .orderBy(desc(sql`SUM(${schema.enrollments.pricePaid}::numeric)`))
      .limit(limit + 1)
      .offset(offset);

    const settledByInstructor = await this.getSettledTotals();

    const balances = rows.map((row) => {
      const earned = Number(row.totalEarned);
      const settled = Number(settledByInstructor.get(row.instructorId) ?? '0');
      return {
        instructorId: row.instructorId,
        name: row.name,
        email: row.email,
        totalEarned: earned.toFixed(2),
        totalSettled: settled.toFixed(2),
        balanceDue: (earned - settled).toFixed(2),
      };
    });

    return paginate(balances, limit, page);
  }

  private async getSettledTotals() {
    const rows = await this.database
      .select({
        instructorId: schema.settlements.instructorId,
        total: sql<string>`COALESCE(SUM(${schema.settlements.amount}::numeric), '0')`,
      })
      .from(schema.settlements)
      .groupBy(schema.settlements.instructorId);

    return new Map(rows.map((row) => [row.instructorId, row.total]));
  }

  async getInstructorBalance(instructorId: string) {
    const [earnedRow] = await this.database
      .select({
        totalEarned: sql<string>`COALESCE(SUM(${schema.enrollments.pricePaid}::numeric * COALESCE(${schema.courses.splitPercentage}::numeric, 0) / 100), '0')`,
      })
      .from(schema.courses)
      .leftJoin(
        schema.enrollments,
        and(
          eq(schema.enrollments.courseId, schema.courses.id),
          inArray(schema.enrollments.status, SETTLED_ENROLLMENT_STATUSES),
          eq(schema.enrollments.accessType, 'full'),
        ),
      )
      .where(eq(schema.courses.teacherId, instructorId));

    const [settledRow] = await this.database
      .select({
        total: sql<string>`COALESCE(SUM(${schema.settlements.amount}::numeric), '0')`,
      })
      .from(schema.settlements)
      .where(eq(schema.settlements.instructorId, instructorId));

    const earned = Number(earnedRow?.totalEarned ?? '0');
    const settled = Number(settledRow?.total ?? '0');

    return {
      instructorId,
      totalEarned: earned.toFixed(2),
      totalSettled: settled.toFixed(2),
      balanceDue: (earned - settled).toFixed(2),
    };
  }

  async getSettlementHistory(instructorId: string, query: PaginationQueryDto) {
    const { page = 1, limit = 10 } = query;
    const offset = (page - 1) * limit;

    const rows = await this.database.query.settlements.findMany({
      where: eq(schema.settlements.instructorId, instructorId),
      orderBy: [desc(schema.settlements.createdAt)],
      limit: limit + 1,
      offset,
      with: {
        releasedBy: { columns: { name: true } },
        enrollments: { columns: { id: true } },
      },
    });

    const settlements = rows.map((row) => ({
      id: row.id,
      instructorId: row.instructorId,
      amount: row.amount,
      releasedBy: row.releasedBy,
      createdAt: row.createdAt,
      enrollmentCount: row.enrollments.length,
    }));

    return paginate(settlements, limit, page);
  }

  async getDaybook(query: DaybookQueryDto) {
    const { page = 1, limit = 10, from, to, instructorId, type } = query;
    const offset = (page - 1) * limit;
    const fromTs = parseRangeStart(from);
    const toTs = parseRangeEnd(to);

    const result = await this.database.execute(sql`
      WITH entries AS (
        SELECT
          'sale-' || e.id::text AS id,
          'sale' AS type,
          e.enrolled_at AS occurred_at,
          c.teacher_id AS instructor_id,
          iu.name AS instructor_name,
          c.title AS course_title,
          su.name AS student_name,
          e.price_paid::numeric AS gross_amount,
          (e.price_paid::numeric * COALESCE(c.split_percentage::numeric, 0) / 100) AS instructor_amount,
          'credit' AS direction
        FROM enrollments e
        INNER JOIN courses c ON c.id = e.course_id
        INNER JOIN "user" iu ON iu.id = c.teacher_id
        LEFT JOIN "user" su ON su.id = e.student_id
        WHERE e.status IN ('active', 'completed')
          AND e.access_type = 'full'
          AND e.price_paid IS NOT NULL

        UNION ALL

        -- refund_requests has no amount column; the value is the transaction's.
        SELECT
          'refund-' || r.id::text,
          'refund',
          r.reviewed_at,
          c.teacher_id,
          iu.name,
          c.title,
          su.name,
          t.amount::numeric,
          (t.amount::numeric * COALESCE(c.split_percentage::numeric, 0) / 100),
          'debit'
        FROM refund_requests r
        INNER JOIN transactions t ON t.id = r.transaction_id
        INNER JOIN courses c ON c.id = t.course_id
        INNER JOIN "user" iu ON iu.id = c.teacher_id
        LEFT JOIN "user" su ON su.id = r.student_id
        WHERE r.status = 'approved' AND r.reviewed_at IS NOT NULL

        UNION ALL

        SELECT
          'payout-' || s.id::text,
          'payout',
          s.created_at,
          s.instructor_id,
          iu.name,
          NULL,
          NULL,
          s.amount::numeric,
          s.amount::numeric,
          'debit'
        FROM settlements s
        INNER JOIN "user" iu ON iu.id = s.instructor_id
      )
      SELECT * FROM entries
      WHERE TRUE
        ${fromTs ? sql`AND occurred_at >= ${fromTs}` : sql``}
        ${toTs ? sql`AND occurred_at <= ${toTs}` : sql``}
        ${instructorId ? sql`AND instructor_id = ${instructorId}` : sql``}
        ${type ? sql`AND type = ${type}` : sql``}
      ORDER BY occurred_at DESC, id DESC
      LIMIT ${limit + 1} OFFSET ${offset}
    `);

    const entries = (result.rows as unknown as DaybookRow[]).map((row) => ({
      id: row.id,
      type: row.type,
      occurredAt: row.occurred_at,
      instructorId: row.instructor_id,
      instructorName: row.instructor_name,
      courseTitle: row.course_title,
      studentName: row.student_name,
      grossAmount: Number(row.gross_amount ?? 0).toFixed(2),
      instructorAmount: Number(row.instructor_amount ?? 0).toFixed(2),
      direction: row.direction,
    }));

    return paginate(entries, limit, page);
  }

  async getLedger(query: FinanceRangeQueryDto) {
    const { page = 1, limit = 10, from, to, instructorId } = query;
    const offset = (page - 1) * limit;
    const fromTs = parseRangeStart(from);
    const toTs = parseRangeEnd(to);

    const earnedRows = await this.database.execute(sql`
      SELECT
        c.teacher_id AS instructor_id,
        iu.name AS name,
        iu.email AS email,
        COALESCE(SUM(
          CASE WHEN ${fromTs ? sql`e.enrolled_at < ${fromTs}` : sql`FALSE`}
          THEN e.price_paid::numeric * COALESCE(c.split_percentage::numeric, 0) / 100 END
        ), 0) AS opening_earned,
        COALESCE(SUM(
          CASE WHEN TRUE
            ${fromTs ? sql`AND e.enrolled_at >= ${fromTs}` : sql``}
            ${toTs ? sql`AND e.enrolled_at <= ${toTs}` : sql``}
          THEN e.price_paid::numeric * COALESCE(c.split_percentage::numeric, 0) / 100 END
        ), 0) AS period_earned
      FROM courses c
      INNER JOIN "user" iu ON iu.id = c.teacher_id
      LEFT JOIN enrollments e
        ON e.course_id = c.id
        AND e.status IN ('active', 'completed')
        AND e.access_type = 'full'
      WHERE TRUE ${instructorId ? sql`AND c.teacher_id = ${instructorId}` : sql``}
      GROUP BY c.teacher_id, iu.name, iu.email
      ORDER BY iu.name ASC
      LIMIT ${limit + 1} OFFSET ${offset}
    `);

    const settledRows = await this.database.execute(sql`
      SELECT
        s.instructor_id AS instructor_id,
        COALESCE(SUM(
          CASE WHEN ${fromTs ? sql`s.created_at < ${fromTs}` : sql`FALSE`}
          THEN s.amount::numeric END
        ), 0) AS opening_settled,
        COALESCE(SUM(
          CASE WHEN TRUE
            ${fromTs ? sql`AND s.created_at >= ${fromTs}` : sql``}
            ${toTs ? sql`AND s.created_at <= ${toTs}` : sql``}
          THEN s.amount::numeric END
        ), 0) AS period_settled
      FROM settlements s
      WHERE TRUE ${instructorId ? sql`AND s.instructor_id = ${instructorId}` : sql``}
      GROUP BY s.instructor_id
    `);

    const settledById = new Map(
      (settledRows.rows as unknown as LedgerSettledRow[]).map((row) => [
        row.instructor_id,
        row,
      ]),
    );

    const accounts = (earnedRows.rows as unknown as LedgerEarnedRow[]).map(
      (row) => {
        const settled = settledById.get(row.instructor_id);
        const opening =
          Number(row.opening_earned ?? 0) -
          Number(settled?.opening_settled ?? 0);
        const credits = Number(row.period_earned ?? 0);
        const debits = Number(settled?.period_settled ?? 0);

        return {
          instructorId: row.instructor_id,
          name: row.name,
          email: row.email,
          openingBalance: opening.toFixed(2),
          credits: credits.toFixed(2),
          debits: debits.toFixed(2),
          closingBalance: (opening + credits - debits).toFixed(2),
        };
      },
    );

    return paginate(accounts, limit, page);
  }

  async releasePayment(instructorId: string, releasedById: string) {
    return this.database.transaction(async (tx) => {
      const unsettled = await tx
        .select({
          id: schema.enrollments.id,
          pricePaid: schema.enrollments.pricePaid,
          splitPercentage: schema.courses.splitPercentage,
        })
        .from(schema.enrollments)
        .innerJoin(
          schema.courses,
          eq(schema.enrollments.courseId, schema.courses.id),
        )
        .leftJoin(
          schema.settlementEnrollments,
          eq(schema.settlementEnrollments.enrollmentId, schema.enrollments.id),
        )
        .where(
          and(
            eq(schema.courses.teacherId, instructorId),
            inArray(schema.enrollments.status, SETTLED_ENROLLMENT_STATUSES),
            eq(schema.enrollments.accessType, 'full'),
            isNull(schema.settlementEnrollments.id),
          ),
        );

      const amount = unsettled.reduce(
        (sum, row) =>
          sum +
          Number(row.pricePaid ?? 0) * (Number(row.splitPercentage ?? 0) / 100),
        0,
      );

      if (unsettled.length === 0 || amount <= 0) {
        throw new ConflictException('Nothing to release');
      }

      const [settlement] = await tx
        .insert(schema.settlements)
        .values({
          instructorId,
          amount: amount.toFixed(2),
          releasedById,
        })
        .returning();

      await tx.insert(schema.settlementEnrollments).values(
        unsettled.map((row) => ({
          settlementId: settlement.id,
          enrollmentId: row.id,
        })),
      );

      return settlement;
    });
  }
}
