import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, eq, inArray } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { StudentCourseAccessService } from '@shared/student-course-access.service';
import { CourseModulesService } from '../course-modules/course-modules.service';
import { UpdateModuleProgressDto } from './dto/update-module-progress.dto';

@Injectable()
export class ModuleProgressService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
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

    return progress;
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
    if (audienceIds.length === 0) return [];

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

    return rows.map((r) => ({
      studentId: r.studentId,
      name: r.name,
      email: r.email,
      isCompleted: r.isCompleted ?? false,
      watchedSeconds: r.watchedSeconds ?? 0,
      lastWatchedAt: r.lastWatchedAt,
      completedAt: r.completedAt,
    }));
  }
}
