import { Inject, Injectable } from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import {
  and,
  asc,
  count,
  countDistinct,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lte,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import {
  CloudinaryService,
  resolveAssetFormat,
} from '@cloudinary/cloudinary.service';
import { CoursesService } from '@modules/courses/courses.service';
import { InstructorContextService } from '@shared/instructor-context.service';
import { InstructorDocumentsService } from '../../users/instructor-documents/instructor-documents.service';
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const LOOKBACK_HOURS = 18;
const LOOKAHEAD_DAYS = 7;
const TEACHING_WINDOW_LIMIT = 60;
const UPCOMING_LIMIT = 5;
const ASSUMED_CLASS_MINUTES = 90;

const HOME_COURSES_LIMIT = 6;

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
    private readonly coursesService: CoursesService,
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

  async getTeachingToday(session: UserSession) {
    const userId = this.instructorContext.resolveInstructorId(session);
    const now = new Date();

    const from = new Date(now.getTime() - LOOKBACK_HOURS * HOUR_MS);
    const to = new Date(now.getTime() + LOOKAHEAD_DAYS * DAY_MS);

    const rows = await this.database
      .select({
        id: schema.courseModules.id,
        courseId: schema.courseModules.courseId,
        courseTitle: schema.courses.title,
        title: schema.courseModules.title,
        status: schema.courseModules.status,
        isPublished: schema.courseModules.isPublished,
        joinClassUrl: schema.courseModules.joinClassUrl,
        recordedClassUrl: schema.courseModules.recordedClassUrl,
        liveStartedAt: schema.courseModules.liveStartedAt,
        liveEndedAt: schema.courseModules.liveEndedAt,
        cancellationReason: schema.courseModules.cancellationReason,
      })
      .from(schema.courseModules)
      .innerJoin(
        schema.courses,
        eq(schema.courses.id, schema.courseModules.courseId),
      )
      .where(
        and(
          eq(schema.courses.teacherId, userId),
          eq(schema.courseModules.type, 'regular'),
          isNotNull(schema.courseModules.liveStartedAt),
          gte(schema.courseModules.liveStartedAt, from),
          lte(schema.courseModules.liveStartedAt, to),
        ),
      )
      .orderBy(asc(schema.courseModules.liveStartedAt))
      .limit(TEACHING_WINDOW_LIMIT);

    const attendance = await this.countAttendanceMarked(rows.map((r) => r.id));

    const classes = rows.map((row) => ({
      ...row,
      id: String(row.id),
      courseId: String(row.courseId),
      attendanceMarked: attendance.get(row.id) ?? 0,
    }));

    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date(startOfToday.getTime() + DAY_MS);

    const isRunning = (item: (typeof classes)[number]) => {
      if (item.status === 'cancelled' || item.status === 'completed')
        return false;
      if (item.status === 'live') return true;
      const start = item.liveStartedAt ? new Date(item.liveStartedAt) : null;
      if (!start || start > now) return false;
      const end = item.liveEndedAt
        ? new Date(item.liveEndedAt)
        : new Date(start.getTime() + ASSUMED_CLASS_MINUTES * 60_000);
      return end >= now;
    };

    const live = classes.filter(isRunning);
    const liveIds = new Set(live.map((item) => item.id));
    const rest = classes.filter((item) => !liveIds.has(item.id));

    const today = rest.filter((item) => {
      const start = item.liveStartedAt ? new Date(item.liveStartedAt) : null;
      return !!start && start >= startOfToday && start < endOfToday;
    });

    const upcoming = rest
      .filter((item) => {
        const start = item.liveStartedAt ? new Date(item.liveStartedAt) : null;
        return (
          !!start &&
          start >= endOfToday &&
          item.status !== 'cancelled' &&
          item.status !== 'completed'
        );
      })
      .slice(0, UPCOMING_LIMIT);

    return { live, today, upcoming, serverTime: now.toISOString() };
  }

  async getActionItems(session: UserSession) {
    const userId = this.instructorContext.resolveInstructorId(session);

    const [
      ungradedSubmissions,
      openQueries,
      unansweredQuestions,
      pendingTransactions,
      unpublishedCourses,
      classesMissingLink,
    ] = await Promise.all([
      this.database
        .select({ count: count() })
        .from(schema.moduleAssignmentSubmissions)
        .innerJoin(
          schema.moduleAssignments,
          eq(
            schema.moduleAssignments.id,
            schema.moduleAssignmentSubmissions.assignmentId,
          ),
        )
        .innerJoin(
          schema.courses,
          eq(schema.courses.id, schema.moduleAssignments.courseId),
        )
        .where(
          and(
            eq(schema.courses.teacherId, userId),
            eq(schema.moduleAssignmentSubmissions.status, 'submitted'),
          ),
        ),
      this.database
        .select({ count: count() })
        .from(schema.moduleQueries)
        .innerJoin(
          schema.courses,
          eq(schema.courses.id, schema.moduleQueries.courseId),
        )
        .where(
          and(
            eq(schema.courses.teacherId, userId),
            eq(schema.moduleQueries.isResolved, false),
          ),
        ),
      this.database
        .select({ count: count() })
        .from(schema.courseQuestions)
        .innerJoin(
          schema.courses,
          eq(schema.courses.id, schema.courseQuestions.courseId),
        )
        .where(
          and(
            eq(schema.courses.teacherId, userId),
            sql`NOT EXISTS (SELECT 1 FROM ${schema.courseAnswers} WHERE ${schema.courseAnswers.questionId} = ${schema.courseQuestions.id})`,
          ),
        ),
      this.database
        .select({ count: count() })
        .from(schema.transactions)
        .innerJoin(
          schema.courses,
          eq(schema.courses.id, schema.transactions.courseId),
        )
        .where(
          and(
            eq(schema.courses.teacherId, userId),
            eq(schema.transactions.status, 'pending'),
          ),
        ),
      this.database
        .select({ count: count() })
        .from(schema.courses)
        .where(
          and(
            eq(schema.courses.teacherId, userId),
            eq(schema.courses.isPublished, false),
          ),
        ),
      this.database
        .select({ count: count() })
        .from(schema.courseModules)
        .innerJoin(
          schema.courses,
          eq(schema.courses.id, schema.courseModules.courseId),
        )
        .where(
          and(
            eq(schema.courses.teacherId, userId),
            eq(schema.courseModules.type, 'regular'),
            eq(schema.courseModules.isPublished, true),
            inArray(schema.courseModules.status, ['scheduled', 'upcoming']),
            or(
              isNull(schema.courseModules.joinClassUrl),
              eq(schema.courseModules.joinClassUrl, ''),
            ),
          ),
        ),
    ]);

    return {
      ungradedSubmissions: ungradedSubmissions[0]?.count ?? 0,
      openQueries: openQueries[0]?.count ?? 0,
      unansweredQuestions: unansweredQuestions[0]?.count ?? 0,
      pendingTransactions: pendingTransactions[0]?.count ?? 0,
      unpublishedCourses: unpublishedCourses[0]?.count ?? 0,
      classesMissingLink: classesMissingLink[0]?.count ?? 0,
    };
  }

  async getClasses(
    session: UserSession,
    query: {
      status?: string;
      courseId?: number;
      page?: number;
      limit?: number;
    },
  ) {
    const userId = this.instructorContext.resolveInstructorId(session);
    const page = query.page && query.page > 0 ? query.page : 1;
    const limit =
      query.limit && query.limit > 0 ? Math.min(query.limit, 100) : 20;

    const filters: SQL[] = [
      eq(schema.courses.teacherId, userId),
      eq(schema.courseModules.type, 'regular'),
    ];
    if (query.courseId) {
      filters.push(eq(schema.courseModules.courseId, query.courseId));
    }
    if (query.status && query.status !== 'all') {
      filters.push(
        eq(
          schema.courseModules.status,
          query.status as (typeof schema.moduleStatusEnum.enumValues)[number],
        ),
      );
    }
    const where = and(...filters);

    const [rows, total] = await Promise.all([
      this.database
        .select({
          id: schema.courseModules.id,
          courseId: schema.courseModules.courseId,
          courseTitle: schema.courses.title,
          title: schema.courseModules.title,
          status: schema.courseModules.status,
          isPublished: schema.courseModules.isPublished,
          joinClassUrl: schema.courseModules.joinClassUrl,
          recordedClassUrl: schema.courseModules.recordedClassUrl,
          liveStartedAt: schema.courseModules.liveStartedAt,
          liveEndedAt: schema.courseModules.liveEndedAt,
          cancellationReason: schema.courseModules.cancellationReason,
        })
        .from(schema.courseModules)
        .innerJoin(
          schema.courses,
          eq(schema.courses.id, schema.courseModules.courseId),
        )
        .where(where)
        .orderBy(
          sql`${schema.courseModules.liveStartedAt} DESC NULLS LAST`,
          asc(schema.courseModules.order),
        )
        .limit(limit)
        .offset((page - 1) * limit),
      this.database
        .select({ count: count() })
        .from(schema.courseModules)
        .innerJoin(
          schema.courses,
          eq(schema.courses.id, schema.courseModules.courseId),
        )
        .where(where),
    ]);

    const attendance = await this.countAttendanceMarked(rows.map((r) => r.id));
    const totalCount = total[0]?.count ?? 0;

    return {
      data: rows.map((row) => ({
        ...row,
        id: String(row.id),
        courseId: String(row.courseId),
        attendanceMarked: attendance.get(row.id) ?? 0,
      })),
      meta: {
        page,
        limit,
        total: totalCount,
        totalPages: Math.ceil(totalCount / limit),
      },
    };
  }

  async getHome(session: UserSession) {
    const [overview, revenue, enrollmentTrend, teaching, actionItems, courses] =
      await Promise.all([
        this.getOverview(session),
        this.getRevenue(session, {}),
        this.getEnrollmentTrend(session, {}),
        this.getTeachingToday(session),
        this.getActionItems(session),
        this.coursesService.findAllForInstructor(session, {
          page: 1,
          limit: HOME_COURSES_LIMIT,
        }),
      ]);

    return {
      overview,
      revenue,
      enrollmentTrend,
      teaching,
      actionItems,
      courses: courses.data,
    };
  }

  private async countAttendanceMarked(moduleIds: number[]) {
    if (moduleIds.length === 0) return new Map<number, number>();

    const rows = await this.database
      .select({
        moduleId: schema.moduleAttendance.moduleId,
        count: count(),
      })
      .from(schema.moduleAttendance)
      .where(inArray(schema.moduleAttendance.moduleId, moduleIds))
      .groupBy(schema.moduleAttendance.moduleId);

    return new Map(rows.map((row) => [row.moduleId, row.count]));
  }
}
