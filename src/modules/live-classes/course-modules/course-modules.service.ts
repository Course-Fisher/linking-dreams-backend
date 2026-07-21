import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, asc, count, eq, inArray, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { paginate } from '@utils/pagination.util';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { StudentCourseAccessService } from '@shared/student-course-access.service';
import { CreateCourseModuleDto } from './dto/create-course-module.dto';
import { UpdateCourseModuleDto } from './dto/update-course-module.dto';
import { PriceSplitDto } from './dto/price-split.dto';

@Injectable()
export class CourseModulesService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly studentAccess: StudentCourseAccessService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async getModuleOrThrow(moduleId: number) {
    const courseModule = await this.database.query.courseModules.findFirst({
      where: eq(schema.courseModules.id, moduleId),
    });
    if (!courseModule) throw new NotFoundException('Module not found');
    return courseModule;
  }

  async resolveModuleCourseId(moduleId: number): Promise<number> {
    return (await this.getModuleOrThrow(moduleId)).courseId;
  }

  async create(
    courseId: number,
    dto: CreateCourseModuleDto,
    session: UserSession,
  ) {
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const [{ count: maxOrder }] = await this.database
      .select({ count: count(schema.courseModules.order) })
      .from(schema.courseModules)
      .where(eq(schema.courseModules.courseId, courseId))
      .limit(1);

    const { startTime, endTime, price, ...rest } = dto;

    const [created] = await this.database
      .insert(schema.courseModules)
      .values({
        ...rest,
        courseId,
        order: maxOrder + 1,
        startTime: startTime ? new Date(startTime) : null,
        endTime: endTime ? new Date(endTime) : null,
        price: price !== undefined ? String(price) : null,
      })
      .returning();

    if (created.isPublished) {
      this.emitPublished(created);
    }

    return created;
  }

  async findAllForInstructor(
    courseId: number,
    session: UserSession,
    params: { page?: number; limit?: number },
  ) {
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const { page = 1, limit = 10 } = params;
    const offset = (page - 1) * limit;

    const rows = await this.database.query.courseModules.findMany({
      where: eq(schema.courseModules.courseId, courseId),
      orderBy: asc(schema.courseModules.order),
      limit: limit + 1,
      offset,
    });

    return paginate(rows, limit, page);
  }

  async findAllForStudent(courseId: number, session: UserSession) {
    const accessibleIds = await this.studentAccess.getAccessibleModuleIds(
      courseId,
      session.user.id,
    );

    const rows = await this.database.query.courseModules.findMany({
      where: and(
        eq(schema.courseModules.courseId, courseId),
        eq(schema.courseModules.isPublished, true),
      ),
      orderBy: asc(schema.courseModules.order),
    });

    const accessible = new Set(accessibleIds);
    return rows.map((m) => ({ ...m, isUnlocked: accessible.has(m.id) }));
  }

  async findOneForInstructor(moduleId: number, session: UserSession) {
    const courseModule = await this.getModuleOrThrow(moduleId);
    await this.courseOwnership.assertCourseOwnership(
      courseModule.courseId,
      session,
    );
    return courseModule;
  }

  async findOneForStudent(moduleId: number, session: UserSession) {
    const courseModule = await this.getModuleOrThrow(moduleId);
    if (!courseModule.isPublished) throw new NotFoundException();

    const hasAccess = await this.studentAccess.hasModuleAccess(
      moduleId,
      courseModule.courseId,
      session.user.id,
    );
    if (!hasAccess) {
      throw new ForbiddenException('You do not have access to this module');
    }
    return courseModule;
  }

  async update(
    moduleId: number,
    dto: UpdateCourseModuleDto,
    session: UserSession,
  ) {
    const current = await this.getModuleOrThrow(moduleId);
    await this.courseOwnership.assertCourseOwnership(current.courseId, session);

    const { startTime, endTime, price, ...rest } = dto;

    const [updated] = await this.database
      .update(schema.courseModules)
      .set({
        ...rest,
        ...(startTime !== undefined && {
          startTime: startTime ? new Date(startTime) : null,
        }),
        ...(endTime !== undefined && {
          endTime: endTime ? new Date(endTime) : null,
        }),
        ...(price !== undefined && { price: String(price) }),
      })
      .where(eq(schema.courseModules.id, moduleId))
      .returning();

    if (updated.isPublished && !current.isPublished) {
      this.emitPublished(updated);
    }

    return updated;
  }

  async remove(moduleId: number, session: UserSession) {
    const current = await this.getModuleOrThrow(moduleId);
    await this.courseOwnership.assertCourseOwnership(current.courseId, session);

    await this.database
      .delete(schema.courseModules)
      .where(eq(schema.courseModules.id, moduleId));

    return { success: true };
  }

  async reorder(
    courseId: number,
    orders: { id: number; order: number }[],
    session: UserSession,
  ) {
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const caseExpr = sql`(CASE ${sql.join(
      orders.map(
        ({ id, order }) =>
          sql`WHEN ${schema.courseModules.id} = ${id} THEN ${order}`,
      ),
      sql` `,
    )} END)::integer`;

    await this.database
      .update(schema.courseModules)
      .set({ order: caseExpr })
      .where(
        and(
          inArray(
            schema.courseModules.id,
            orders.map((o) => o.id),
          ),
          eq(schema.courseModules.courseId, courseId),
        ),
      );

    return { success: true };
  }

  async setPriceSplit(
    courseId: number,
    dto: PriceSplitDto,
    session: UserSession,
  ) {
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const course = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, courseId),
      columns: { price: true },
    });
    if (!course) throw new NotFoundException('Course not found');

    const modules = await this.database.query.courseModules.findMany({
      where: eq(schema.courseModules.courseId, courseId),
      columns: { id: true },
    });
    if (modules.length === 0) {
      throw new BadRequestException('This course has no modules to price');
    }

    const moduleIds = new Set(modules.map((m) => m.id));
    const allocatedIds = new Set(dto.allocations.map((a) => a.moduleId));

    if (
      allocatedIds.size !== moduleIds.size ||
      [...moduleIds].some((id) => !allocatedIds.has(id))
    ) {
      throw new BadRequestException(
        'Allocations must cover every module of the course exactly once',
      );
    }

    const coursePrice = Math.round(Number(course.price ?? 0) * 100);
    const allocatedTotal = Math.round(
      dto.allocations.reduce((sum, a) => sum + a.price, 0) * 100,
    );
    if (allocatedTotal !== coursePrice) {
      throw new BadRequestException(
        `Allocated prices must sum to the course price (${course.price ?? 0}), got ${(allocatedTotal / 100).toFixed(2)}`,
      );
    }

    await this.database.transaction(async (tx) => {
      for (const allocation of dto.allocations) {
        await tx
          .update(schema.courseModules)
          .set({ price: String(allocation.price) })
          .where(eq(schema.courseModules.id, allocation.moduleId));
      }
    });

    return { success: true };
  }

  private emitPublished(
    courseModule: typeof schema.courseModules.$inferSelect,
  ) {
    this.eventEmitter.emit('module.published', {
      moduleId: courseModule.id,
      courseId: courseModule.courseId,
      title: courseModule.title,
    });
  }
}
