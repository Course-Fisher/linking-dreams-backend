import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, asc, count, eq, sql, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { paginate } from '@utils/pagination.util';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { StudentCourseAccessService } from '@shared/student-course-access.service';
import { CreateSessionDto } from './dto/create-session.dto';
import { UpdateSessionDto } from './dto/update-session.dto';
import { MarkAttendanceDto } from './dto/mark-attendance.dto';

@Injectable()
export class AttendanceService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly studentAccess: StudentCourseAccessService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  private async assertSectionInCourse(sectionId: number, courseId: number) {
    const section = await this.database.query.sections.findFirst({
      where: and(
        eq(schema.sections.id, sectionId),
        eq(schema.sections.courseId, courseId),
      ),
      columns: { id: true },
    });
    if (!section) {
      throw new BadRequestException('Section does not belong to this course');
    }
  }

  async createSession(
    courseId: number,
    dto: CreateSessionDto,
    session: UserSession,
  ) {
    await this.courseOwnership.assertCourseOwnership(courseId, session);
    if (dto.sectionId !== undefined) {
      await this.assertSectionInCourse(dto.sectionId, courseId);
    }

    const [created] = await this.database
      .insert(schema.classSessions)
      .values({
        courseId,
        sectionId: dto.sectionId ?? null,
        scope: dto.sectionId ? 'section' : 'course',
        title: dto.title,
        scheduledAt: new Date(dto.scheduledAt),
        durationMinutes: dto.durationMinutes,
        meetingUrl: dto.meetingUrl,
      })
      .returning();

    return created;
  }

  async findSessionsForCourse(
    courseId: number,
    session: UserSession,
    params: {
      page?: number;
      limit?: number;
      scope?: 'course' | 'section';
      sectionId?: number;
    },
  ) {
    await this.requireCourseAccess(courseId, session);

    const { page = 1, limit = 10 } = params;
    const offset = (page - 1) * limit;

    const conditions: SQL[] = [eq(schema.classSessions.courseId, courseId)];
    if (params.sectionId !== undefined) {
      conditions.push(eq(schema.classSessions.sectionId, params.sectionId));
    } else {
      conditions.push(eq(schema.classSessions.scope, params.scope ?? 'course'));
    }

    const rows = await this.database
      .select({
        id: schema.classSessions.id,
        title: schema.classSessions.title,
        scheduledAt: schema.classSessions.scheduledAt,
        durationMinutes: schema.classSessions.durationMinutes,
        meetingUrl: schema.classSessions.meetingUrl,
      })
      .from(schema.classSessions)
      .where(and(...conditions))
      .orderBy(asc(schema.classSessions.scheduledAt))
      .limit(limit + 1)
      .offset(offset);

    return paginate(rows, limit, page);
  }

  async findSession(id: number, session: UserSession) {
    const classSession = await this.getSessionOrThrow(id);
    await this.requireCourseAccess(classSession.courseId, session);
    return {
      id: classSession.id,
      courseId: classSession.courseId,
      sectionId: classSession.sectionId,
      scope: classSession.scope,
      title: classSession.title,
      scheduledAt: classSession.scheduledAt,
      durationMinutes: classSession.durationMinutes,
      meetingUrl: classSession.meetingUrl,
    };
  }

  async updateSession(id: number, dto: UpdateSessionDto, session: UserSession) {
    const classSession = await this.getSessionOrThrow(id);
    await this.courseOwnership.assertCourseOwnership(
      classSession.courseId,
      session,
    );
    if (dto.sectionId !== undefined) {
      await this.assertSectionInCourse(dto.sectionId, classSession.courseId);
    }

    const [updated] = await this.database
      .update(schema.classSessions)
      .set({
        ...(dto.sectionId !== undefined && {
          sectionId: dto.sectionId,
          scope: 'section' as const,
        }),
        ...(dto.title !== undefined && { title: dto.title }),
        ...(dto.scheduledAt !== undefined && {
          scheduledAt: new Date(dto.scheduledAt),
        }),
        ...(dto.durationMinutes !== undefined && {
          durationMinutes: dto.durationMinutes,
        }),
        ...(dto.meetingUrl !== undefined && { meetingUrl: dto.meetingUrl }),
      })
      .where(eq(schema.classSessions.id, id))
      .returning();

    return updated;
  }

  async removeSession(id: number, session: UserSession) {
    const classSession = await this.getSessionOrThrow(id);
    await this.courseOwnership.assertCourseOwnership(
      classSession.courseId,
      session,
    );

    await this.database
      .delete(schema.classSessions)
      .where(eq(schema.classSessions.id, id));
    return { message: 'Session removed' };
  }

  async getRoster(id: number, session: UserSession) {
    const classSession = await this.getSessionOrThrow(id);
    await this.courseOwnership.assertCourseOwnership(
      classSession.courseId,
      session,
    );

    const enrolled = await this.database
      .select({
        studentId: schema.user.id,
        name: schema.user.name,
        email: schema.user.email,
      })
      .from(schema.enrollments)
      .innerJoin(schema.user, eq(schema.enrollments.studentId, schema.user.id))
      .where(
        and(
          eq(schema.enrollments.courseId, classSession.courseId),
          eq(schema.enrollments.status, 'active'),
        ),
      );

    const records = await this.database
      .select({
        studentId: schema.attendanceRecords.studentId,
        status: schema.attendanceRecords.status,
        markedAt: schema.attendanceRecords.markedAt,
      })
      .from(schema.attendanceRecords)
      .where(eq(schema.attendanceRecords.sessionId, id));

    const statusByStudent = new Map(records.map((r) => [r.studentId, r]));

    return enrolled.map((student) => ({
      ...student,
      status: statusByStudent.get(student.studentId)?.status ?? 'absent',
      markedAt: statusByStudent.get(student.studentId)?.markedAt ?? null,
    }));
  }

  async markAttendance(
    id: number,
    dto: MarkAttendanceDto,
    session: UserSession,
  ) {
    const classSession = await this.getSessionOrThrow(id);
    await this.courseOwnership.assertCourseOwnership(
      classSession.courseId,
      session,
    );

    await this.database
      .insert(schema.attendanceRecords)
      .values(
        dto.records.map((r) => ({
          sessionId: id,
          studentId: r.studentId,
          status: r.status,
          markedById: session.user.id,
          markedAt: new Date(),
        })),
      )
      .onConflictDoUpdate({
        target: [
          schema.attendanceRecords.sessionId,
          schema.attendanceRecords.studentId,
        ],
        set: {
          status: sql`excluded.status`,
          markedById: sql`excluded.marked_by_id`,
          markedAt: sql`excluded.marked_at`,
        },
      });

    return this.getRoster(id, session);
  }

  async getMyAttendance(courseId: number, session: UserSession) {
    const isEnrolled = await this.studentAccess.isEnrolled(
      courseId,
      session.user.id,
    );
    if (!isEnrolled) {
      throw new ForbiddenException('You must be enrolled in this course');
    }

    return this.database
      .select({
        sessionId: schema.classSessions.id,
        title: schema.classSessions.title,
        scheduledAt: schema.classSessions.scheduledAt,
        status: schema.attendanceRecords.status,
      })
      .from(schema.classSessions)
      .leftJoin(
        schema.attendanceRecords,
        and(
          eq(schema.attendanceRecords.sessionId, schema.classSessions.id),
          eq(schema.attendanceRecords.studentId, session.user.id),
        ),
      )
      .where(eq(schema.classSessions.courseId, courseId))
      .orderBy(asc(schema.classSessions.scheduledAt));
  }

  async getStudentAttendanceSummary(
    courseId: number,
    studentId: string,
    session: UserSession,
  ) {
    await this.courseOwnership.assertCourseOwnership(courseId, session);
    return this.computeStudentSummary(courseId, studentId);
  }

  async getCourseAttendanceSummary(courseId: number, session: UserSession) {
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const [{ total }] = await this.database
      .select({ total: count() })
      .from(schema.classSessions)
      .where(eq(schema.classSessions.courseId, courseId));

    const enrolled = await this.database
      .select({
        studentId: schema.user.id,
        name: schema.user.name,
        email: schema.user.email,
      })
      .from(schema.enrollments)
      .innerJoin(schema.user, eq(schema.enrollments.studentId, schema.user.id))
      .where(
        and(
          eq(schema.enrollments.courseId, courseId),
          eq(schema.enrollments.status, 'active'),
        ),
      );

    const statusRows = await this.database
      .select({
        studentId: schema.attendanceRecords.studentId,
        status: schema.attendanceRecords.status,
        cnt: count(),
      })
      .from(schema.attendanceRecords)
      .innerJoin(
        schema.classSessions,
        eq(schema.attendanceRecords.sessionId, schema.classSessions.id),
      )
      .where(eq(schema.classSessions.courseId, courseId))
      .groupBy(
        schema.attendanceRecords.studentId,
        schema.attendanceRecords.status,
      );

    const byStudent = new Map<string, { present: number; late: number }>();
    for (const row of statusRows) {
      const entry = byStudent.get(row.studentId) ?? { present: 0, late: 0 };
      if (row.status === 'present') entry.present = row.cnt;
      if (row.status === 'late') entry.late = row.cnt;
      byStudent.set(row.studentId, entry);
    }

    return enrolled.map((student) => {
      const { present = 0, late = 0 } = byStudent.get(student.studentId) ?? {};
      const absent = total - present - late;
      const percentage =
        total > 0 ? Math.round((present / total) * 10000) / 100 : 0;
      return { ...student, total, present, late, absent, percentage };
    });
  }

  private async computeStudentSummary(courseId: number, studentId: string) {
    const [{ total }] = await this.database
      .select({ total: count() })
      .from(schema.classSessions)
      .where(eq(schema.classSessions.courseId, courseId));

    const statusRows = await this.database
      .select({ status: schema.attendanceRecords.status, cnt: count() })
      .from(schema.attendanceRecords)
      .innerJoin(
        schema.classSessions,
        eq(schema.attendanceRecords.sessionId, schema.classSessions.id),
      )
      .where(
        and(
          eq(schema.classSessions.courseId, courseId),
          eq(schema.attendanceRecords.studentId, studentId),
        ),
      )
      .groupBy(schema.attendanceRecords.status);

    const present = statusRows.find((r) => r.status === 'present')?.cnt ?? 0;
    const late = statusRows.find((r) => r.status === 'late')?.cnt ?? 0;
    const absent = total - present - late;
    const percentage =
      total > 0 ? Math.round((present / total) * 10000) / 100 : 0;

    return { total, present, late, absent, percentage };
  }

  async checkIn(courseId: number, session: UserSession) {
    const isEnrolled = await this.studentAccess.isEnrolled(
      courseId,
      session.user.id,
    );
    if (!isEnrolled) {
      throw new ForbiddenException('You must be enrolled in this course');
    }

    const course = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, courseId),
      columns: { teacherId: true, title: true },
    });
    if (!course) throw new NotFoundException('Course not found');

    if (course.teacherId) {
      this.eventEmitter.emit('student.checked-in', {
        courseId,
        teacherId: course.teacherId,
        studentId: session.user.id,
        studentName: session.user.name,
        courseTitle: course.title,
      });
    }

    return { success: true };
  }

  private async getSessionOrThrow(id: number) {
    const [classSession] = await this.database
      .select()
      .from(schema.classSessions)
      .where(eq(schema.classSessions.id, id))
      .limit(1);
    if (!classSession) throw new NotFoundException('Session not found');
    return classSession;
  }

  private async requireCourseAccess(courseId: number, session: UserSession) {
    const canManage = await this.courseOwnership.validateCourseOwnership(
      courseId,
      session,
    );
    if (canManage) return;

    const isEnrolled = await this.studentAccess.isEnrolled(
      courseId,
      session.user.id,
    );
    if (!isEnrolled) {
      throw new ForbiddenException('You must be enrolled in this course');
    }
  }
}
