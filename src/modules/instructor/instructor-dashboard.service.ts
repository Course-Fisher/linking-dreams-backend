import { Inject, Injectable } from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, count, eq, sql, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../../common/database/database-connection';
import { schema } from '../../common/database/schema';
import { CloudinaryService } from '../../common/cloudinary/cloudinary.service';
import { InstructorDocumentsService } from './documents/documents.service';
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
  ) {}

  async getOverview(session: UserSession) {
    const userId = session.user.id;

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
        .where(eq(schema.courses.teacherId, userId)),
      this.database
        .select({
          total: sql<string>`COALESCE(SUM(${schema.enrollments.pricePaid}::numeric), '0')`,
        })
        .from(schema.enrollments)
        .innerJoin(
          schema.courses,
          eq(schema.enrollments.courseId, schema.courses.id),
        )
        .where(eq(schema.courses.teacherId, userId)),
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
    const userId = session.user.id;
    const { range, from, to } = query;

    let interval = sql`INTERVAL '30 days'`;
    if (range === 'day') interval = sql`INTERVAL '1 day'`;
    if (range === 'weekly') interval = sql`INTERVAL '7 days'`;
    if (range === 'monthly') interval = sql`INTERVAL '30 days'`;
    if (range === '3month') interval = sql`INTERVAL '90 days'`;

    const where: (SQL | undefined)[] = [eq(schema.courses.teacherId, userId)];

    if (from && to) {
      where.push(sql`enrolled_at BETWEEN ${from} AND ${to}`);
    } else {
      where.push(sql`enrolled_at > NOW() - ${interval}`);
    }

    const revenueData = await this.database.execute(sql`
      SELECT 
        DATE_TRUNC('day', enrolled_at) as date,
        SUM(price_paid::numeric) as revenue,
        COUNT(e.id) as enrollments
      FROM enrollments e
      JOIN courses c ON e.course_id = c.id
      WHERE c.teacher_id = ${userId}
      AND ${and(...where)}
      GROUP BY DATE_TRUNC('day', enrolled_at)
      ORDER BY date ASC
    `);

    return revenueData.rows;
  }

  async getDocuments(session: UserSession) {
    const profile = await this.database.query.instructorProfiles.findFirst({
      where: eq(schema.instructorProfiles.userId, session.user.id),
      columns: { id: true },
    });

    if (!profile) {
      return [];
    }

    const docs = await this.documentsService.findByProfile(profile.id);

    return docs.map((doc) => {
      if (doc.cloudinaryPublicId) {
        return {
          ...doc,
          downloadUrl: this.cloudinary.signUrl(doc.cloudinaryPublicId, {
            expiresIn: 3600,
          }),
        };
      }
      return { ...doc, downloadUrl: doc.url };
    });
  }
}
