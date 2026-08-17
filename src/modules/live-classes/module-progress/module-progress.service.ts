import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, eq, inArray, ne, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import {
  ACCESS_STATUSES,
  StudentCourseAccessService,
} from '@shared/student-course-access.service';
import { CourseModulesService } from '../course-modules/course-modules.service';
import { UpdateModuleProgressDto } from './dto/update-module-progress.dto';

@Injectable()
export class ModuleProgressService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly eventEmitter: EventEmitter2,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly studentAccess: StudentCourseAccessService,
    private readonly courseModulesService: CourseModulesService,
  ) {}

  async recordProgress(
    moduleId: number,
    dto: UpdateModuleProgressDto,
    session: UserSession,
  ) {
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

    const now = new Date();
    const completing = dto.isCompleted === true;

    const [progress] = await this.database
      .insert(schema.moduleProgress)
      .values({
        studentId: session.user.id,
        moduleId,
        watchedSeconds: dto.watchedSeconds ?? 0,
        isCompleted: completing,
        lastWatchedAt: now,
        completedAt: completing ? now : null,
      })
      .onConflictDoUpdate({
        target: [
          schema.moduleProgress.studentId,
          schema.moduleProgress.moduleId,
        ],
        set: {
          ...(dto.watchedSeconds !== undefined
            ? { watchedSeconds: dto.watchedSeconds }
            : {}),
          ...(dto.isCompleted !== undefined
            ? {
                isCompleted: dto.isCompleted,
                completedAt: dto.isCompleted ? now : null,
              }
            : {}),
          lastWatchedAt: now,
        },
      })
      .returning();

    let courseCompleted = false;
    if (completing) {
      const fullEnrollment = await this.database.query.enrollments.findFirst({
        columns: { id: true, status: true },
        where: and(
          eq(schema.enrollments.studentId, session.user.id),
          eq(schema.enrollments.courseId, courseId),
          eq(schema.enrollments.accessType, 'full'),
          inArray(schema.enrollments.status, [...ACCESS_STATUSES]),
        ),
      });
      if (fullEnrollment) {
        courseCompleted =
          fullEnrollment.status === 'completed'
            ? true
            : await this.maybeCompleteCourse(
                courseId,
                fullEnrollment.id,
                session.user.id,
              );
      }
    }

    return {
      progress: {
        moduleId: progress.moduleId,
        isCompleted: progress.isCompleted,
        watchedSeconds: progress.watchedSeconds,
        lastWatchedAt: progress.lastWatchedAt,
        completedAt: progress.completedAt,
      },
      courseCompleted,
    };
  }

  async getCourseProgress(courseId: number, session: UserSession) {
    const modules = await this.publishedModuleIds(courseId);
    const moduleIds = modules.map((m) => m.id);

    const progressRows = moduleIds.length
      ? await this.database
          .select({
            moduleId: schema.moduleProgress.moduleId,
            isCompleted: schema.moduleProgress.isCompleted,
            watchedSeconds: schema.moduleProgress.watchedSeconds,
            lastWatchedAt: schema.moduleProgress.lastWatchedAt,
          })
          .from(schema.moduleProgress)
          .where(
            and(
              eq(schema.moduleProgress.studentId, session.user.id),
              inArray(schema.moduleProgress.moduleId, moduleIds),
            ),
          )
      : [];

    const completedCount = progressRows.filter((p) => p.isCompleted).length;
    const totalModules = moduleIds.length;
    const progressPercent =
      totalModules > 0 ? Math.round((completedCount / totalModules) * 100) : 0;

    return {
      courseId,
      totalModules,
      completedModules: completedCount,
      progressPercent,
      modules: progressRows,
    };
  }

  async getProgressSummaryForCourses(
    courseIds: number[],
    studentId: string,
  ): Promise<
    Map<
      number,
      {
        totalModules: number;
        completedModules: number;
        progressPercent: number;
        unlockedModules: number;
        hasLockedModules: boolean;
      }
    >
  > {
    const summary = new Map<
      number,
      {
        totalModules: number;
        completedModules: number;
        progressPercent: number;
        unlockedModules: number;
        hasLockedModules: boolean;
      }
    >();
    if (courseIds.length === 0) return summary;

    const [publishedRows, completedRows, accessibleByCourse] =
      await Promise.all([
        this.database
          .select({
            courseId: schema.courseModules.courseId,
            id: schema.courseModules.id,
          })
          .from(schema.courseModules)
          .where(
            and(
              inArray(schema.courseModules.courseId, courseIds),
              eq(schema.courseModules.isPublished, true),
            ),
          ),
        this.database
          .select({
            courseId: schema.courseModules.courseId,
            completed: sql<number>`count(*)::int`,
          })
          .from(schema.moduleProgress)
          .innerJoin(
            schema.courseModules,
            eq(schema.moduleProgress.moduleId, schema.courseModules.id),
          )
          .where(
            and(
              eq(schema.moduleProgress.studentId, studentId),
              eq(schema.moduleProgress.isCompleted, true),
              inArray(schema.courseModules.courseId, courseIds),
            ),
          )
          .groupBy(schema.courseModules.courseId),
        Promise.all(
          courseIds.map(
            async (courseId) =>
              [
                courseId,
                new Set(
                  await this.studentAccess.getAccessibleModuleIds(
                    courseId,
                    studentId,
                  ),
                ),
              ] as const,
          ),
        ),
      ]);

    const publishedIdsByCourse = new Map<number, number[]>();
    for (const row of publishedRows) {
      const ids = publishedIdsByCourse.get(row.courseId) ?? [];
      ids.push(row.id);
      publishedIdsByCourse.set(row.courseId, ids);
    }
    const completedByCourse = new Map(
      completedRows.map((r) => [r.courseId, r.completed]),
    );
    const accessibleByCourseMap = new Map(accessibleByCourse);

    for (const courseId of courseIds) {
      const publishedIds = publishedIdsByCourse.get(courseId) ?? [];
      const totalModules = publishedIds.length;
      const completedModules = completedByCourse.get(courseId) ?? 0;
      const progressPercent =
        totalModules > 0
          ? Math.round((completedModules / totalModules) * 100)
          : 0;
      const accessibleIds = accessibleByCourseMap.get(courseId) ?? new Set();
      const unlockedModules = publishedIds.filter((id) =>
        accessibleIds.has(id),
      ).length;
      summary.set(courseId, {
        totalModules,
        completedModules,
        progressPercent,
        unlockedModules,
        hasLockedModules: unlockedModules < totalModules,
      });
    }

    return summary;
  }

  async getCourseProgressOverview(courseId: number, session: UserSession) {
    const canManage = await this.courseOwnership.validateCourseOwnership(
      courseId,
      session,
    );
    if (!canManage) {
      throw new ForbiddenException('You do not manage this course');
    }

    const modules = await this.publishedModuleIds(courseId);
    const totalModules = modules.length;
    const moduleIds = modules.map((m) => m.id);

    const enrollments = await this.database.query.enrollments.findMany({
      where: and(
        eq(schema.enrollments.courseId, courseId),
        ne(schema.enrollments.accessType, 'free'),
        ne(schema.enrollments.status, 'cancelled'),
      ),
      columns: {
        id: true,
        studentId: true,
        status: true,
        enrolledAt: true,
        completedAt: true,
      },
      with: {
        student: {
          columns: { id: true, name: true, email: true, image: true },
        },
      },
    });

    const counts = moduleIds.length
      ? await this.database
          .select({
            studentId: schema.moduleProgress.studentId,
            completedModules: sql<number>`count(*)::int`,
            lastActivityAt: sql<Date | null>`max(${schema.moduleProgress.lastWatchedAt})`,
          })
          .from(schema.moduleProgress)
          .where(
            and(
              eq(schema.moduleProgress.isCompleted, true),
              inArray(schema.moduleProgress.moduleId, moduleIds),
            ),
          )
          .groupBy(schema.moduleProgress.studentId)
      : [];

    const byStudent = new Map(counts.map((c) => [c.studentId, c]));

    const students = enrollments.map((enrollment) => {
      const stats = byStudent.get(enrollment.studentId);
      const completedModules = stats?.completedModules ?? 0;
      const progressPercent =
        totalModules > 0
          ? Math.round((completedModules / totalModules) * 100)
          : 0;

      return {
        enrollmentId: enrollment.id,
        student: enrollment.student,
        status: enrollment.status,
        enrolledAt: enrollment.enrolledAt,
        completedAt: enrollment.completedAt,
        totalModules,
        completedModules,
        progressPercent,
        lastActivityAt: stats?.lastActivityAt ?? null,
      };
    });

    return {
      courseId,
      totalModules,
      totalStudents: students.length,
      students,
    };
  }

  private async maybeCompleteCourse(
    courseId: number,
    enrollmentId: number,
    studentId: string,
  ): Promise<boolean> {
    const modules = await this.publishedModuleIds(courseId);
    if (modules.length === 0) return false;
    const moduleIds = modules.map((m) => m.id);

    const completed = await this.database
      .select({ moduleId: schema.moduleProgress.moduleId })
      .from(schema.moduleProgress)
      .where(
        and(
          eq(schema.moduleProgress.studentId, studentId),
          eq(schema.moduleProgress.isCompleted, true),
          inArray(schema.moduleProgress.moduleId, moduleIds),
        ),
      );

    if (completed.length < moduleIds.length) return false;

    const course = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, courseId),
      columns: { teacherId: true, title: true },
    });

    await this.database
      .update(schema.enrollments)
      .set({ status: 'completed', completedAt: new Date() })
      .where(eq(schema.enrollments.id, enrollmentId));

    this.eventEmitter.emit('course.completed', {
      enrollmentId,
      studentId,
      teacherId: course?.teacherId ?? null,
      courseTitle: course?.title ?? 'your course',
      courseId,
    });

    return true;
  }

  private async publishedModuleIds(courseId: number) {
    return this.database
      .select({ id: schema.courseModules.id })
      .from(schema.courseModules)
      .where(
        and(
          eq(schema.courseModules.courseId, courseId),
          eq(schema.courseModules.isPublished, true),
        ),
      );
  }

  async getMine(moduleId: number, session: UserSession) {
    const progress = await this.database.query.moduleProgress.findFirst({
      where: and(
        eq(schema.moduleProgress.moduleId, moduleId),
        eq(schema.moduleProgress.studentId, session.user.id),
      ),
    });
    return (
      progress ?? {
        moduleId,
        studentId: session.user.id,
        isCompleted: false,
        watchedSeconds: 0,
        lastWatchedAt: null,
        completedAt: null,
      }
    );
  }

  async getSummary(moduleId: number, session: UserSession) {
    const courseId =
      await this.courseModulesService.resolveModuleCourseId(moduleId);
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const audienceIds = await this.studentAccess.getModuleAudienceStudentIds(
      moduleId,
      courseId,
    );
    if (audienceIds.length === 0) {
      return { moduleId, totalStudents: 0, completedCount: 0, students: [] };
    }

    const rows = await this.database
      .select({
        studentId: schema.user.id,
        name: schema.user.name,
        email: schema.user.email,
        isCompleted: schema.moduleProgress.isCompleted,
        watchedSeconds: schema.moduleProgress.watchedSeconds,
        lastWatchedAt: schema.moduleProgress.lastWatchedAt,
        completedAt: schema.moduleProgress.completedAt,
      })
      .from(schema.user)
      .leftJoin(
        schema.moduleProgress,
        and(
          eq(schema.moduleProgress.studentId, schema.user.id),
          eq(schema.moduleProgress.moduleId, moduleId),
        ),
      )
      .where(inArray(schema.user.id, audienceIds));

    const students = rows.map((r) => {
      const isCompleted = r.isCompleted ?? false;
      return {
        studentId: r.studentId,
        student: { id: r.studentId, name: r.name, email: r.email },
        status: isCompleted
          ? 'completed'
          : (r.watchedSeconds ?? 0) > 0
            ? 'in_progress'
            : 'not_started',
        progressPercent: isCompleted ? 100 : 0,
        completedAt: r.completedAt,
        lastActivityAt: r.lastWatchedAt,
      };
    });

    return {
      moduleId,
      totalStudents: students.length,
      completedCount: students.filter((s) => s.status === 'completed').length,
      students,
    };
  }
}
