import { Inject, Injectable } from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, count, countDistinct, eq, ne, sql, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import {
  CloudinaryService,
  resolveAssetFormat,
} from '@cloudinary/cloudinary.service';
import { InstructorContextService } from '@shared/instructor-context.service';
import { InstructorDocumentsService } from '../../users/instructor-documents/instructor-documents.service';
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
    const userId = this.instructorContext.resolveInstructorId(session);

    const [
      totalCourses,
      totalEnrollments,
      totalStudents,
      totalRevenue,
      publishedCourses,
      activeEnrollments,
      completedEnrollments,
      averageRating,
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
        .select({ count: countDistinct(schema.enrollments.studentId) })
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
          total: sql<string>`COALESCE(SUM(
            CASE WHEN ${schema.ledgerEntries.type} = 'sale' THEN ${schema.ledgerEntries.grossAmount}
                 WHEN ${schema.ledgerEntries.type} = 'refund' THEN -${schema.ledgerEntries.grossAmount}
            END), '0')`,
        })
        .from(schema.ledgerEntries)
        .where(eq(schema.ledgerEntries.instructorId, userId)),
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
        .select({
          average: sql<string>`COALESCE(AVG(${schema.reviews.rating}), '0')`,
        })
        .from(schema.reviews)
        .innerJoin(
          schema.courses,
          eq(schema.reviews.courseId, schema.courses.id),
        )
        .where(eq(schema.courses.teacherId, userId)),
    ]);

    return {
      totalCourses: totalCourses[0]?.count || 0,
      publishedCourses: publishedCourses[0]?.count || 0,
      draftCourses:
        (totalCourses[0]?.count || 0) - (publishedCourses[0]?.count || 0),
      totalStudents: totalStudents[0]?.count || 0,
      totalEnrollments: totalEnrollments[0]?.count || 0,
      activeEnrollments: activeEnrollments[0]?.count || 0,
      completedEnrollments: completedEnrollments[0]?.count || 0,
      totalRevenue: totalRevenue[0]?.total || '0',
      averageRating: averageRating[0]?.average || '0',
    };
  }

  async getRevenue(session: UserSession, query: RevenueQueryParams) {
    const userId = this.instructorContext.resolveInstructorId(session);
    const { range, from, to } = query;

    let dateFilter: SQL | undefined;

    if (from && to) {
      dateFilter = and(
        sql`${schema.ledgerEntries.occurredAt} >= ${from}`,
        sql`${schema.ledgerEntries.occurredAt} <= ${to}`,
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
      dateFilter = sql`${schema.ledgerEntries.occurredAt} >= ${startDate!.toISOString()}`;
    }

    const signedGross = sql<string>`COALESCE(SUM(
      CASE WHEN ${schema.ledgerEntries.type} = 'sale' THEN ${schema.ledgerEntries.grossAmount}
           WHEN ${schema.ledgerEntries.type} = 'refund' THEN -${schema.ledgerEntries.grossAmount}
      END), '0')`;
    const signedShare = sql<string>`COALESCE(SUM(
      CASE WHEN ${schema.ledgerEntries.type} = 'sale' THEN ${schema.ledgerEntries.amount}
           WHEN ${schema.ledgerEntries.type} = 'refund' THEN -${schema.ledgerEntries.amount}
      END), '0')`;

    const whereCondition: SQL | undefined = dateFilter
      ? and(eq(schema.ledgerEntries.instructorId, userId), dateFilter)
      : eq(schema.ledgerEntries.instructorId, userId);

    const totalRevenue = await this.database
      .select({ total: signedGross, earned: signedShare })
      .from(schema.ledgerEntries)
      .where(whereCondition);

    const byMonth = await this.database
      .select({
        month: sql<string>`TO_CHAR(${schema.ledgerEntries.occurredAt}, 'YYYY-MM')`,
        amount: signedGross,
        earned: signedShare,
      })
      .from(schema.ledgerEntries)
      .where(whereCondition)
      .groupBy(sql`TO_CHAR(${schema.ledgerEntries.occurredAt}, 'YYYY-MM')`)
      .orderBy(sql`TO_CHAR(${schema.ledgerEntries.occurredAt}, 'YYYY-MM')`);

    const byCourseResult = await this.database
      .select({
        courseId: schema.courses.id,
        courseTitle: schema.courses.title,
        amount: signedGross,
        earned: signedShare,
      })
      .from(schema.ledgerEntries)
      .innerJoin(
        schema.courses,
        eq(schema.ledgerEntries.courseId, schema.courses.id),
      )
      .where(whereCondition)
      .groupBy(schema.courses.id)
      .orderBy(sql`SUM(${schema.ledgerEntries.grossAmount}) DESC`);

    return {
      total: totalRevenue[0]?.total || '0',
      earned: totalRevenue[0]?.earned || '0',
      byMonth: byMonth.map((m) => ({
        month: m.month,
        amount: m.amount,
        earned: m.earned,
      })),
      byCourse: byCourseResult.map((c) => ({
        courseId: c.courseId,
        courseTitle: c.courseTitle,
        amount: c.amount,
        earned: c.earned,
      })),
    };
  }

  async getEnrollmentTrend(session: UserSession, query: RevenueQueryParams) {
    const userId = this.instructorContext.resolveInstructorId(session);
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
              resourceType: file.resourceType ?? undefined,
              format: resolveAssetFormat(file),
            })
          : file.url,
      })),
    }));
  }
}
