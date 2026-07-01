import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, asc, eq, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
import { schema } from '../../../common/database/schema';
import { paginate } from '../../../common/utils/pagination.util';
import { CourseOwnershipService } from '../../../common/shared/course-ownership.service';
import { CreateSessionDto } from './dto/create-session.dto';
import { UpdateSessionDto } from './dto/update-session.dto';
import { MarkAttendanceDto } from './dto/mark-attendance.dto';

@Injectable()
export class AttendanceService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnership: CourseOwnershipService,
  ) {}

  async createSession(
    courseId: number,
    dto: CreateSessionDto,
    session: UserSession,
  ) {
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const [created] = await this.database
      .insert(schema.classSessions)
      .values({
        courseId,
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
    params: { page?: number; limit?: number },
  ) {
    await this.requireCourseAccess(courseId, session);

    const { page = 1, limit = 10 } = params;
    const offset = (page - 1) * limit;

    const rows = await this.database
      .select()
      .from(schema.classSessions)
      .where(eq(schema.classSessions.courseId, courseId))
      .orderBy(asc(schema.classSessions.scheduledAt))
      .limit(limit + 1)
      .offset(offset);

    return paginate(rows, limit, page);
  }

  async findSession(id: number, session: UserSession) {
    const classSession = await this.getSessionOrThrow(id);
    await this.requireCourseAccess(classSession.courseId, session);
    return classSession;
  }

  async updateSession(id: number, dto: UpdateSessionDto, session: UserSession) {
    const classSession = await this.getSessionOrThrow(id);
    await this.courseOwnership.assertCourseOwnership(
      classSession.courseId,
      session,
    );

    const [updated] = await this.database
      .update(schema.classSessions)
      .set({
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
    const enrollment = await this.database.query.enrollments.findFirst({
      where: and(
        eq(schema.enrollments.studentId, session.user.id),
        eq(schema.enrollments.courseId, courseId),
      ),
      columns: { status: true },
    });
    if (!enrollment || enrollment.status === 'cancelled') {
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

    const enrollment = await this.database.query.enrollments.findFirst({
      where: and(
        eq(schema.enrollments.studentId, session.user.id),
        eq(schema.enrollments.courseId, courseId),
      ),
      columns: { status: true },
    });
    if (!enrollment || enrollment.status === 'cancelled') {
      throw new ForbiddenException('You must be enrolled in this course');
    }
  }
}
