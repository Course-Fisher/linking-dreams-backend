import { Inject, Injectable } from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, count, eq, ne, sql, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
import { schema } from '../../../common/database/schema';
import { CloudinaryService } from '../../../common/cloudinary/cloudinary.service';
import { InstructorContextService } from '../../../common/shared/instructor-context.service';
import { InstructorDocumentsService } from '../../learning/documents/documents.service';
interface RevenueQueryParams {
  range?: 'day' | 'weekly' | 'monthly' | '3month';
  from?: string;
  to?: string;
}

@Injectable()
export class InstructorDashboardService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly cloudinary: CloudinaryService,
    private readonly documentsService: InstructorDocumentsService,
    private readonly instructorContext: InstructorContextService,
  ) {}

  async getOverview(session: UserSession) {
    const userId = await this.instructorContext.resolveInstructorId(session);

    const [
      totalCourses,
      totalEnrollments,
      totalRevenue,
      publishedCourses,
      activeEnrollments,
      completedEnrollments,
      pendingTransactions,
    ] = await Promise.all([
      this.database
        .select({ count: count() })
        .from(schema.courses)
        .where(eq(schema.courses.teacherId, userId)),
      this.database
        .select({ count: count() })
        .from(schema.enrollments)
        .innerJoin(
          schema.courses,
          eq(schema.enrollments.courseId, schema.courses.id),
        )
        .where(
          and(
            eq(schema.courses.teacherId, userId),
            ne(schema.enrollments.accessType, 'free'),
          ),
        ),
      this.database
        .select({
          total: sql<string>`COALESCE(SUM(${schema.enrollments.pricePaid}::numeric), '0')`,
        })
        .from(schema.enrollments)
        .innerJoin(
          schema.courses,
          eq(schema.enrollments.courseId, schema.courses.id),
        )
        .where(
          and(
            eq(schema.courses.teacherId, userId),
            ne(schema.enrollments.accessType, 'free'),
          ),
        ),
      this.database
        .select({ count: count() })
        .from(schema.courses)
        .where(
          and(
            eq(schema.courses.teacherId, userId),
            eq(schema.courses.isPublished, true),
          ),
        ),
      this.database
        .select({ count: count() })
        .from(schema.enrollments)
        .innerJoin(
          schema.courses,
          eq(schema.enrollments.courseId, schema.courses.id),
        )
        .where(
          and(
            eq(schema.courses.teacherId, userId),
            eq(schema.enrollments.status, 'active'),
            ne(schema.enrollments.accessType, 'free'),
          ),
        ),
      this.database
        .select({ count: count() })
        .from(schema.enrollments)
        .innerJoin(
          schema.courses,
          eq(schema.enrollments.courseId, schema.courses.id),
        )
        .where(
          and(
            eq(schema.courses.teacherId, userId),
            eq(schema.enrollments.status, 'completed'),
            ne(schema.enrollments.accessType, 'free'),
          ),
        ),
      this.database
        .select({ count: count() })
        .from(schema.transactions)
        .innerJoin(
          schema.courses,
          eq(schema.transactions.courseId, schema.courses.id),
        )
        .where(
          and(
            eq(schema.courses.teacherId, userId),
            eq(schema.transactions.status, 'pending'),
          ),
        ),
    ]);

    const monthlyRevenue = await this.database.execute(sql`
      SELECT
        TO_CHAR(enrolled_at, 'Mon') as month,
        SUM(price_paid::numeric) as revenue
      FROM enrollments e
      JOIN courses c ON e.course_id = c.id
      WHERE c.teacher_id = ${userId}
      AND enrolled_at > NOW() - INTERVAL '6 months'
      GROUP BY TO_CHAR(enrolled_at, 'Mon'), DATE_TRUNC('month', enrolled_at)
      ORDER BY DATE_TRUNC('month', enrolled_at) ASC
    `);

    return {
      stats: {
        totalCourses: totalCourses[0]?.count || 0,
        publishedCourses: publishedCourses[0]?.count || 0,
        totalEnrollments: totalEnrollments[0]?.count || 0,
        activeEnrollments: activeEnrollments[0]?.count || 0,
        completedEnrollments: completedEnrollments[0]?.count || 0,
        totalRevenue: parseFloat(totalRevenue[0]?.total || '0'),
        pendingTransactions: pendingTransactions[0]?.count || 0,
      },
      revenueChart: monthlyRevenue.rows,
    };
  }

  async getRevenue(session: UserSession, query: RevenueQueryParams) {
    const userId = await this.instructorContext.resolveInstructorId(session);
    const { range, from, to } = query;

    let dateFilter: SQL | undefined;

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
      dateFilter = sql`${schema.enrollments.enrolledAt} >= ${startDate!.toISOString()}`;
    }

    const accessFilter = ne(schema.enrollments.accessType, 'free');
    const whereCondition: SQL | undefined = dateFilter
      ? and(eq(schema.courses.teacherId, userId), dateFilter, accessFilter)
      : and(eq(schema.courses.teacherId, userId), accessFilter);

    const totalRevenue = await this.database
      .select({
        total: sql<string>`COALESCE(SUM(${schema.enrollments.pricePaid}::numeric), '0')`,
      })
      .from(schema.enrollments)
      .innerJoin(
        schema.courses,
        eq(schema.enrollments.courseId, schema.courses.id),
      )
      .where(whereCondition);

    const byMonth = await this.database
      .select({
        month: sql<string>`TO_CHAR(${schema.enrollments.enrolledAt}, 'YYYY-MM')`,
        amount: sql<string>`COALESCE(SUM(${schema.enrollments.pricePaid}::numeric), '0')`,
      })
      .from(schema.enrollments)
      .innerJoin(
        schema.courses,
        eq(schema.enrollments.courseId, schema.courses.id),
      )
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

  async getEnrollmentTrend(session: UserSession, query: RevenueQueryParams) {
    const userId = await this.instructorContext.resolveInstructorId(session);
    const { range, from, to } = query;

    let dateFilter: SQL | undefined;

    if (from && to) {
      dateFilter = and(
        sql`${schema.enrollments.enrolledAt} >= ${from}`,
        sql`${schema.enrollments.enrolledAt} <= ${to}`,
      );
    } else {
      const months = range === '3month' ? 3 : 6;
      dateFilter = sql`${schema.enrollments.enrolledAt} >= NOW() - INTERVAL '${sql.raw(String(months))} months'`;
    }

    const trend = await this.database
      .select({
        month: sql<string>`TO_CHAR(${schema.enrollments.enrolledAt}, 'YYYY-MM')`,
        count: sql<string>`COUNT(${schema.enrollments.id})::text`,
      })
      .from(schema.enrollments)
      .innerJoin(
        schema.courses,
        eq(schema.enrollments.courseId, schema.courses.id),
      )
      .where(
        dateFilter
          ? and(
              eq(schema.courses.teacherId, userId),
              dateFilter,
              ne(schema.enrollments.accessType, 'free'),
            )
          : and(
              eq(schema.courses.teacherId, userId),
              ne(schema.enrollments.accessType, 'free'),
            ),
      )
      .groupBy(sql`TO_CHAR(${schema.enrollments.enrolledAt}, 'YYYY-MM')`)
      .orderBy(sql`TO_CHAR(${schema.enrollments.enrolledAt}, 'YYYY-MM')`);

    return trend.map((t) => ({ month: t.month, count: parseInt(t.count, 10) }));
  }

  async getDocuments(session: UserSession) {
    const profile = await this.database.query.instructorProfiles.findFirst({
      where: eq(schema.instructorProfiles.userId, session.user.id),
      columns: { id: true },
    });

    if (!profile) {
      return [];
    }

    const groups = await this.documentsService.findByProfile(profile.id);

    return groups.map((group) => ({
      ...group,
      files: group.files.map((file) => ({
        ...file,
        downloadUrl: file.cloudinaryPublicId
          ? this.cloudinary.signUrl(file.cloudinaryPublicId, {
              expiresIn: 3600,
            })
          : file.url,
      })),
    }));
  }
}
