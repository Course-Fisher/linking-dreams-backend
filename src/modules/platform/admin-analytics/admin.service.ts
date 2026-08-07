import { Inject, Injectable } from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import {
  count,
  eq,
  inArray,
  isNotNull,
  ne,
  sql,
  and,
  type SQL,
} from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { MemberScopeService } from '@shared/member-scope.service';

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
    private readonly memberScope: MemberScopeService,
  ) {}

  private async scopeFilters(session: UserSession) {
    const condition = await this.memberScope.courseCondition(session);
    const courseIds = () => this.memberScope.courseIdsWhere(condition);
    const studentIds = () => this.memberScope.studentIdsWhere(condition);

    const instructorIds = this.memberScope.instructorIdsWhere(condition);
    const transactionIds = this.memberScope.transactionIdsWhere(condition);

    const enrollmentCourseIds = courseIds();
    const transactionCourseIds = courseIds();
    const studentUserIds = studentIds();

    return {
      courses: condition,
      enrollments: enrollmentCourseIds
        ? inArray(schema.enrollments.courseId, enrollmentCourseIds)
        : undefined,
      transactions: transactionCourseIds
        ? inArray(schema.transactions.courseId, transactionCourseIds)
        : undefined,
      students: studentUserIds
        ? inArray(schema.user.id, studentUserIds)
        : undefined,
      instructors: instructorIds
        ? inArray(schema.instructorProfiles.userId, instructorIds)
        : undefined,
      refunds: transactionIds
        ? inArray(schema.refundRequests.transactionId, transactionIds)
        : undefined,
    };
  }

  async getOverview(session: UserSession) {
    const scope = await this.scopeFilters(session);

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
      this.database
        .select({ count: count() })
        .from(schema.courses)
        .where(scope.courses),
      this.database
        .select({ count: count() })
        .from(schema.user)
        .where(and(eq(schema.user.role, 'user'), scope.students)),
      this.database
        .select({ count: count() })
        .from(schema.enrollments)
        .where(
          and(ne(schema.enrollments.accessType, 'free'), scope.enrollments),
        ),
      this.database
        .select({
          total: sql<string>`COALESCE(SUM(${schema.enrollments.pricePaid}::numeric), '0')`,
        })
        .from(schema.enrollments)
        .where(
          and(ne(schema.enrollments.accessType, 'free'), scope.enrollments),
        ),
      this.database
        .select({ count: count() })
        .from(schema.courses)
        .where(and(eq(schema.courses.isPublished, true), scope.courses)),
      this.database
        .select({ count: count() })
        .from(schema.enrollments)
        .where(
          and(
            eq(schema.enrollments.status, 'active'),
            ne(schema.enrollments.accessType, 'free'),
            scope.enrollments,
          ),
        ),
      this.database
        .select({ count: count() })
        .from(schema.enrollments)
        .where(
          and(
            eq(schema.enrollments.status, 'completed'),
            ne(schema.enrollments.accessType, 'free'),
            scope.enrollments,
          ),
        ),
      this.database
        .select({ count: count() })
        .from(schema.transactions)
        .where(
          and(eq(schema.transactions.status, 'pending'), scope.transactions),
        ),
      this.database
        .select({ count: count() })
        .from(schema.transactions)
        .where(
          and(
            eq(schema.transactions.status, 'pending'),
            isNotNull(schema.transactions.paymentProofUrl),
            scope.transactions,
          ),
        ),
      this.database
        .select({ count: count() })
        .from(schema.instructorProfiles)
        .where(
          and(
            eq(schema.instructorProfiles.verificationStatus, 'pending'),
            scope.instructors,
          ),
        ),
      this.database
        .select({ count: count() })
        .from(schema.refundRequests)
        .where(and(eq(schema.refundRequests.status, 'pending'), scope.refunds)),
      this.database
        .select({ count: count() })
        .from(schema.courses)
        .where(and(eq(schema.courses.status, 'pending'), scope.courses)),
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

  async getRevenue(session: UserSession, params: RevenueQueryParams) {
    const scope = await this.scopeFilters(session);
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
    const whereCondition: SQL | undefined = and(
      dateFilter,
      accessFilter,
      scope.enrollments,
    );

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
