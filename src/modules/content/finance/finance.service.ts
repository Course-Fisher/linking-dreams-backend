import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
import { schema } from '../../../common/database/schema';
import { paginate } from '../../../common/utils/pagination.util';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

const SETTLED_ENROLLMENT_STATUSES = ['active', 'completed'] as const;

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
        splitPercentage: schema.instructorProfiles.splitPercentage,
        totalEarned: sql<string>`COALESCE(SUM(${schema.enrollments.pricePaid}::numeric * COALESCE(${schema.instructorProfiles.splitPercentage}::numeric, 0) / 100), '0')`,
      })
      .from(schema.courses)
      .innerJoin(schema.user, eq(schema.courses.teacherId, schema.user.id))
      .leftJoin(
        schema.instructorProfiles,
        eq(schema.instructorProfiles.userId, schema.courses.teacherId),
      )
      .leftJoin(
        schema.enrollments,
        and(
          eq(schema.enrollments.courseId, schema.courses.id),
          inArray(schema.enrollments.status, SETTLED_ENROLLMENT_STATUSES),
          eq(schema.enrollments.accessType, 'full'),
        ),
      )
      .groupBy(
        schema.courses.teacherId,
        schema.user.name,
        schema.user.email,
        schema.instructorProfiles.splitPercentage,
      )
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
        splitPercentage: row.splitPercentage,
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
        splitPercentage: schema.instructorProfiles.splitPercentage,
        totalEarned: sql<string>`COALESCE(SUM(${schema.enrollments.pricePaid}::numeric * COALESCE(${schema.instructorProfiles.splitPercentage}::numeric, 0) / 100), '0')`,
      })
      .from(schema.courses)
      .leftJoin(
        schema.instructorProfiles,
        eq(schema.instructorProfiles.userId, schema.courses.teacherId),
      )
      .leftJoin(
        schema.enrollments,
        and(
          eq(schema.enrollments.courseId, schema.courses.id),
          inArray(schema.enrollments.status, SETTLED_ENROLLMENT_STATUSES),
          eq(schema.enrollments.accessType, 'full'),
        ),
      )
      .where(eq(schema.courses.teacherId, instructorId))
      .groupBy(schema.instructorProfiles.splitPercentage);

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
      splitPercentage: earnedRow?.splitPercentage ?? null,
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

  async releasePayment(instructorId: string, releasedById: string) {
    const profile = await this.database.query.instructorProfiles.findFirst({
      where: eq(schema.instructorProfiles.userId, instructorId),
    });
    if (!profile || profile.splitPercentage === null) {
      throw new ConflictException(
        'No accepted revenue split for this instructor',
      );
    }
    const splitPercentage = Number(profile.splitPercentage);

    return this.database.transaction(async (tx) => {
      const unsettled = await tx
        .select({
          id: schema.enrollments.id,
          pricePaid: schema.enrollments.pricePaid,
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
          sum + Number(row.pricePaid ?? 0) * (splitPercentage / 100),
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
