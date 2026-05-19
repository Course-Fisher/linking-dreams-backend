import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, asc, count, eq, lt } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../../../../common/database/database-connection';
import { schema } from '../../../../common/database/schema';
import { cursorPage } from '../../../../common/utils/pagination.util';
import { CourseOwnershipService } from '../../../../common/shared/course-ownership.service';
import { CreateResourceDto } from './dto/create-resource.dto';
import { UpdateResourceDto } from './dto/update-resource.dto';

@Injectable()
export class ResourcesService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnershipService: CourseOwnershipService,
  ) {}

  async findByCourseForStudent(
    courseId: number,
    session: UserSession,
    params: { cursor?: string; limit?: number },
  ) {
    const { cursor, limit = 10 } = params;

    const enrollment = await this.database.query.enrollments.findFirst({
      where: and(
        eq(schema.enrollments.studentId, session.user.id),
        eq(schema.enrollments.courseId, courseId),
        eq(schema.enrollments.status, 'active'),
      ),
    });

    const conditions: any[] = [eq(schema.courseResources.courseId, courseId)];
    if (!enrollment) {
      conditions.push(eq(schema.courseResources.isFree, true));
    }
    if (cursor) {
      conditions.push(lt(schema.courseResources.createdAt, new Date(cursor)));
    }

    const rows = await this.database.query.courseResources.findMany({
      where: and(...conditions),
      orderBy: asc(schema.courseResources.order),
      limit: limit + 1,
    });

    return cursorPage(rows, limit, 'createdAt');
  }

  async findByCourseForInstructor(
    courseId: number,
    session: UserSession,
    params: { cursor?: string; limit?: number },
  ) {
    await this.courseOwnershipService.validateCourseOwnership(
      courseId,
      session,
    );
    return this.findByCourseForAdmin(courseId, params);
  }

  async findByCourseForAdmin(
    courseId: number,
    params: { cursor?: string; limit?: number },
  ) {
    const { cursor, limit = 10 } = params;

    const conditions: any[] = [eq(schema.courseResources.courseId, courseId)];
    if (cursor) {
      conditions.push(lt(schema.courseResources.createdAt, new Date(cursor)));
    }

    const rows = await this.database.query.courseResources.findMany({
      where: and(...conditions),
      orderBy: asc(schema.courseResources.order),
      limit: limit + 1,
    });

    return cursorPage(rows, limit, 'createdAt');
  }

  async create(courseId: number, dto: CreateResourceDto, session: UserSession) {
    await this.courseOwnershipService.validateCourseOwnership(
      courseId,
      session,
    );

    const [{ count: maxOrder }] = await this.database
      .select({ count: count(schema.courseResources.order) })
      .from(schema.courseResources)
      .where(eq(schema.courseResources.courseId, courseId))
      .limit(1);

    const [resource] = await this.database
      .insert(schema.courseResources)
      .values({
        courseId,
        title: dto.title,
        url: dto.url,
        description: dto.description ?? null,
        isFree: dto.isFree ?? false,
        order: maxOrder + 1,
      })
      .returning();

    return resource;
  }

  async findOneForStudent(resourceId: number) {
    const resource = await this.database.query.courseResources.findFirst({
      where: eq(schema.courseResources.id, resourceId),
    });

    if (!resource) {
      throw new NotFoundException();
    }

    return resource;
  }

  async findOneForInstructor(resourceId: number, session: UserSession) {
    const resource = await this.database.query.courseResources.findFirst({
      where: eq(schema.courseResources.id, resourceId),
    });
    if (!resource) {
      throw new NotFoundException();
    }
    await this.courseOwnershipService.validateCourseOwnership(
      resource.courseId,
      session,
    );
    return resource;
  }

  async findOneForAdmin(resourceId: number) {
    const resource = await this.database.query.courseResources.findFirst({
      where: eq(schema.courseResources.id, resourceId),
    });

    if (!resource) {
      throw new NotFoundException();
    }

    return resource;
  }

  async update(
    resourceId: number,
    dto: UpdateResourceDto,
    session: UserSession,
  ) {
    const resource = await this.database.query.courseResources.findFirst({
      where: eq(schema.courseResources.id, resourceId),
    });
    if (!resource) {
      throw new NotFoundException();
    }
    await this.courseOwnershipService.validateCourseOwnership(
      resource.courseId,
      session,
    );

    const [updated] = await this.database
      .update(schema.courseResources)
      .set({
        ...(dto.title !== undefined && { title: dto.title }),
        ...(dto.url !== undefined && { url: dto.url }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.isFree !== undefined && { isFree: dto.isFree }),
      })
      .where(eq(schema.courseResources.id, resourceId))
      .returning();

    return updated;
  }

  async remove(resourceId: number, session: UserSession) {
    const resource = await this.database.query.courseResources.findFirst({
      where: eq(schema.courseResources.id, resourceId),
    });
    if (!resource) {
      throw new NotFoundException();
    }
    await this.courseOwnershipService.validateCourseOwnership(
      resource.courseId,
      session,
    );

    await this.database
      .delete(schema.courseResources)
      .where(eq(schema.courseResources.id, resourceId));

    return { success: true };
  }

  async reorder(
    courseId: number,
    orders: { id: number; order: number }[],
    session: UserSession,
  ) {
    await this.courseOwnershipService.validateCourseOwnership(
      courseId,
      session,
    );

    await this.database.transaction(async (tx) => {
      for (const { id, order } of orders) {
        await tx
          .update(schema.courseResources)
          .set({ order })
          .where(
            and(
              eq(schema.courseResources.id, id),
              eq(schema.courseResources.courseId, courseId),
            ),
          );
      }
    });

    return { success: true };
  }
}
