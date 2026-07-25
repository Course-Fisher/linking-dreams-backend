import { Inject, Injectable } from '@nestjs/common';
import { count, eq, isNotNull, ne, sql, and, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';

interface RevenueQueryParams {
  range?: 'day' | 'weekly' | 'monthly' | '3month';
  from?: string;
  to?: string;
}

@Injectable()
export class AdminService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  async getOverview() {
    const [
      totalCourses,
      totalStudents,
      totalEnrollments,
      totalRevenue,
      publishedCourses,
      activeEnrollments,
      completedEnrollments,
      pendingTransactions,
      pendingVerificationTransactions,
      pendingInstructorApplications,
      pendingRefunds,
      pendingCourseReviews,
    ] = await Promise.all([
      this.database.select({ count: count() }).from(schema.courses),
      this.database
        .select({ count: count() })
        .from(schema.user)
        .where(eq(schema.user.role, 'user')),
      this.database
        .select({ count: count() })
        .from(schema.enrollments)
        .where(ne(schema.enrollments.accessType, 'free')),
      this.database
        .select({
          total: sql<string>`COALESCE(SUM(${schema.enrollments.pricePaid}::numeric), '0')`,
        })
        .from(schema.enrollments)
        .where(ne(schema.enrollments.accessType, 'free')),
      this.database
        .select({ count: count() })
        .from(schema.courses)
        .where(eq(schema.courses.isPublished, true)),
      this.database
        .select({ count: count() })
        .from(schema.enrollments)
        .where(
          and(
            eq(schema.enrollments.status, 'active'),
            ne(schema.enrollments.accessType, 'free'),
          ),
        ),
      this.database
        .select({ count: count() })
        .from(schema.enrollments)
        .where(
          and(
            eq(schema.enrollments.status, 'completed'),
            ne(schema.enrollments.accessType, 'free'),
          ),
        ),
      this.database
        .select({ count: count() })
        .from(schema.transactions)
        .where(eq(schema.transactions.status, 'pending')),
      this.database
        .select({ count: count() })
        .from(schema.transactions)
        .where(
          and(
            eq(schema.transactions.status, 'pending'),
            isNotNull(schema.transactions.paymentProofUrl),
          ),
        ),
      this.database
        .select({ count: count() })
        .from(schema.instructorProfiles)
        .where(eq(schema.instructorProfiles.verificationStatus, 'pending')),
      this.database
        .select({ count: count() })
        .from(schema.refundRequests)
        .where(eq(schema.refundRequests.status, 'pending')),
      this.database
        .select({ count: count() })
        .from(schema.courses)
        .where(eq(schema.courses.status, 'pending')),
    ]);

    return {
      totalCourses: totalCourses[0]?.count || 0,
      totalStudents: totalStudents[0]?.count || 0,
      totalEnrollments: totalEnrollments[0]?.count || 0,
      totalRevenue: totalRevenue[0]?.total || '0',
      publishedCourses: publishedCourses[0]?.count || 0,
      draftCourses:
        (totalCourses[0]?.count || 0) - (publishedCourses[0]?.count || 0),
      activeEnrollments: activeEnrollments[0]?.count || 0,
      completedEnrollments: completedEnrollments[0]?.count || 0,
      pendingTransactions: pendingTransactions[0]?.count || 0,
      pendingVerificationTransactions:
        pendingVerificationTransactions[0]?.count || 0,
      pendingInstructorApplications:
        pendingInstructorApplications[0]?.count || 0,
      pendingRefunds: pendingRefunds[0]?.count || 0,
      pendingCourseReviews: pendingCourseReviews[0]?.count || 0,
    };
  }

  async getRevenue(params: RevenueQueryParams) {
    const { range, from, to } = params;

    let dateFilter: SQL | undefined = undefined;

    if (from && to) {
      dateFilter = and(
        sql`${schema.enrollments.enrolledAt} >= ${from}`,
        sql`${schema.enrollments.enrolledAt} <= ${to}`,
      );
    } else if (range) {
      const now = new Date();
      let startDate: Date;

      switch (range) {
        case 'day':
          startDate = new Date(now.setHours(0, 0, 0, 0));
          break;
        case 'weekly':
          startDate = new Date(now.setDate(now.getDate() - 7));
          break;
        case 'monthly':
          startDate = new Date(now.getFullYear(), now.getMonth(), 1);
          break;
        case '3month':
          startDate = new Date(now.setMonth(now.getMonth() - 3));
          break;
      }

      dateFilter = sql`${schema.enrollments.enrolledAt} >= ${startDate.toISOString()}`;
    }

    const accessFilter = ne(schema.enrollments.accessType, 'free');
    const whereCondition: SQL | undefined = dateFilter
      ? and(dateFilter, accessFilter)
      : accessFilter;

    const totalRevenue = await this.database
      .select({
        total: sql<string>`COALESCE(SUM(${schema.enrollments.pricePaid}::numeric), '0')`,
      })
      .from(schema.enrollments)
      .where(whereCondition);

    const byMonth = await this.database
      .select({
        month: sql<string>`TO_CHAR(${schema.enrollments.enrolledAt}, 'YYYY-MM')`,
        amount: sql<string>`COALESCE(SUM(${schema.enrollments.pricePaid}::numeric), '0')`,
      })
      .from(schema.enrollments)
      .where(whereCondition)
      .groupBy(sql`TO_CHAR(${schema.enrollments.enrolledAt}, 'YYYY-MM')`)
      .orderBy(sql`TO_CHAR(${schema.enrollments.enrolledAt}, 'YYYY-MM')`);

    const byCourseResult = await this.database
      .select({
        courseId: schema.courses.id,
        courseTitle: schema.courses.title,
        amount: sql<string>`COALESCE(SUM(${schema.enrollments.pricePaid}::numeric), '0')`,
      })
      .from(schema.enrollments)
      .innerJoin(
        schema.courses,
        eq(schema.enrollments.courseId, schema.courses.id),
      )
      .where(whereCondition)
      .groupBy(schema.courses.id)
      .orderBy(sql`SUM(${schema.enrollments.pricePaid})`);

    return {
      total: totalRevenue[0]?.total || '0',
      byMonth: byMonth.map((m) => ({ month: m.month, amount: m.amount })),
      byCourse: byCourseResult.map((c) => ({
        courseId: c.courseId,
        courseTitle: c.courseTitle,
        amount: c.amount,
      })),
    };
  }
}
