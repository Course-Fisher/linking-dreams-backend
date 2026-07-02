import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, asc, count, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../../../../common/database/database-connection';
import { schema } from '../../../../common/database/schema';
import { paginate } from '../../../../common/utils/pagination.util';
import { CourseOwnershipService } from '../../../../common/shared/course-ownership.service';
import { StudentCourseAccessService } from '../../../../common/shared/student-course-access.service';
import { CreateResourceDto } from './dto/create-resource.dto';
import { UpdateResourceDto } from './dto/update-resource.dto';

@Injectable()
export class ResourcesService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnershipService: CourseOwnershipService,
    private readonly studentAccess: StudentCourseAccessService,
  ) {}

  async findByCourseForStudent(
    courseId: number,
    session: UserSession,
    params: { page?: number; limit?: number },
  ) {
    const { page = 1, limit = 10 } = params;

    const offset = (page - 1) * limit;

    const hasAccess = await this.studentAccess.hasFullCourseAccess(
      courseId,
      session.user.id,
    );

    const conditions: (SQL | undefined)[] = [
      eq(schema.courseResources.courseId, courseId),
    ];
    if (!hasAccess) {
      conditions.push(eq(schema.courseResources.isFree, true));
    }

    const rows = await this.database.query.courseResources.findMany({
      where: and(...conditions),
      orderBy: asc(schema.courseResources.order),
      limit: limit + 1,
      offset,
    });

    return paginate(rows, limit, page);
  }

  async findByCourseForInstructor(
    courseId: number,
    session: UserSession,
    params: { page?: number; limit?: number },
  ) {
    await this.courseOwnershipService.validateCourseOwnership(
      courseId,
      session,
    );
    return this.findByCourseForAdmin(courseId, params);
  }

  async findByCourseForAdmin(
    courseId: number,
    params: { page?: number; limit?: number },
  ) {
    const { page = 1, limit = 10 } = params;

    const offset = (page - 1) * limit;

    const conditions: (SQL | undefined)[] = [
      eq(schema.courseResources.courseId, courseId),
    ];

    const rows = await this.database.query.courseResources.findMany({
      where: and(...conditions),
      orderBy: asc(schema.courseResources.order),
      limit: limit + 1,
      offset,
    });

    return paginate(rows, limit, page);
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

  async findOneForStudent(resourceId: number, session: UserSession) {
    const resource = await this.database.query.courseResources.findFirst({
      where: eq(schema.courseResources.id, resourceId),
    });

    if (!resource) {
      throw new NotFoundException();
    }

    if (!resource.isFree) {
      const hasAccess = await this.studentAccess.hasFullCourseAccess(
        resource.courseId,
        session.user.id,
      );
      if (!hasAccess) {
        throw new ForbiddenException(
          'You must be enrolled in this course to access this resource',
        );
      }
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

    const caseExpr = sql`CASE ${sql.join(
      orders.map(
        ({ id, order }) =>
          sql`WHEN ${schema.courseResources.id} = ${id} THEN ${order}`,
      ),
      sql` `,
    )} END`;

    await this.database
      .update(schema.courseResources)
      .set({ order: caseExpr })
      .where(
        and(
          inArray(
            schema.courseResources.id,
            orders.map((o) => o.id),
          ),
          eq(schema.courseResources.courseId, courseId),
        ),
      );

    return { success: true };
  }
}
