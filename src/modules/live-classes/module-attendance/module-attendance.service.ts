import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { StudentCourseAccessService } from '@shared/student-course-access.service';
import { CourseModulesService } from '../course-modules/course-modules.service';
import { MarkModuleAttendanceDto } from './dto/mark-module-attendance.dto';

@Injectable()
export class ModuleAttendanceService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly studentAccess: StudentCourseAccessService,
    private readonly courseModulesService: CourseModulesService,
  ) {}

  async getRoster(moduleId: number, session: UserSession) {
    const courseId =
      await this.courseModulesService.resolveModuleCourseId(moduleId);
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const audienceIds = await this.studentAccess.getModuleAudienceStudentIds(
      moduleId,
      courseId,
    );
    if (audienceIds.length === 0) return [];

    const students = await this.database
      .select({
        studentId: schema.user.id,
        name: schema.user.name,
        email: schema.user.email,
      })
      .from(schema.user)
      .where(inArray(schema.user.id, audienceIds));

    const records = await this.database
      .select({
        studentId: schema.moduleAttendance.studentId,
        status: schema.moduleAttendance.status,
        markedAt: schema.moduleAttendance.markedAt,
      })
      .from(schema.moduleAttendance)
      .where(eq(schema.moduleAttendance.moduleId, moduleId));

    const byStudent = new Map(records.map((r) => [r.studentId, r]));

    return students.map((student) => ({
      ...student,
      status: byStudent.get(student.studentId)?.status ?? 'absent',
      markedAt: byStudent.get(student.studentId)?.markedAt ?? null,
    }));
  }

  async mark(
    moduleId: number,
    dto: MarkModuleAttendanceDto,
    session: UserSession,
    options: { allowClosed?: boolean } = {},
  ) {
    const courseId =
      await this.courseModulesService.resolveModuleCourseId(moduleId);
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    if (!options.allowClosed) {
      const courseModule = await this.database.query.courseModules.findFirst({
        where: eq(schema.courseModules.id, moduleId),
        columns: { status: true },
      });
      if (
        courseModule?.status === 'completed' ||
        courseModule?.status === 'cancelled'
      ) {
        throw new ForbiddenException(
          'Attendance is locked once the class has ended. Ask an admin to change it.',
        );
      }
    }

    await this.database
      .insert(schema.moduleAttendance)
      .values(
        dto.records.map((r) => ({
          moduleId,
          studentId: r.studentId,
          status: r.status,
          markedById: session.user.id,
          markedAt: new Date(),
        })),
      )
      .onConflictDoUpdate({
        target: [
          schema.moduleAttendance.moduleId,
          schema.moduleAttendance.studentId,
        ],
        set: {
          status: sql`excluded.status`,
          markedById: sql`excluded.marked_by_id`,
          markedAt: sql`excluded.marked_at`,
        },
      });

    return this.getRoster(moduleId, session);
  }

  async getMine(moduleId: number, session: UserSession) {
    const courseId =
      await this.courseModulesService.resolveModuleCourseId(moduleId);
    const hasAccess = await this.studentAccess.hasModuleAccess(
      moduleId,
      courseId,
      session.user.id,
    );
    if (!hasAccess) {
      throw new ForbiddenException('You do not have access to this module');
    }

    const record = await this.database.query.moduleAttendance.findFirst({
      where: and(
        eq(schema.moduleAttendance.moduleId, moduleId),
        eq(schema.moduleAttendance.studentId, session.user.id),
      ),
      columns: { status: true, markedAt: true },
    });

    return record ?? { status: 'absent' as const, markedAt: null };
  }
}
