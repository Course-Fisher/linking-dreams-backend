import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, asc, count, eq, inArray, or, sql, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { paginate } from '@utils/pagination.util';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { DocumentsService } from '@shared/documents.service';
import { StudentCourseAccessService } from '@shared/student-course-access.service';
import { CreateResourceDto } from './dto/create-resource.dto';
import { UpdateResourceDto } from './dto/update-resource.dto';

interface ResourceScopeFilter {
  sectionId?: number;
  lessonId?: number;
  studentId?: string;
  type?: string;
}

const RESOURCE_PUBLIC_COLUMNS = {
  id: true,
  courseId: true,
  sectionId: true,
  lessonId: true,
  scope: true,
  type: true,
  title: true,
  url: true,
  description: true,
  metadata: true,
  order: true,
  isFree: true,
} as const;

@Injectable()
export class ResourcesService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnershipService: CourseOwnershipService,
    private readonly studentAccess: StudentCourseAccessService,
    private readonly documentsService: DocumentsService,
  ) {}

  private async withDocuments<T extends { id: number }>(resource: T) {
    const doc = await this.documentsService.findByOwner(
      'resource',
      resource.id,
    );
    return { ...resource, files: doc?.files ?? [] };
  }

  private async withDocumentsMany<T extends { id: number }>(resources: T[]) {
    if (resources.length === 0) return [];
    const docs = await this.documentsService.findByOwners(
      'resource',
      resources.map((r) => r.id),
    );
    const filesByOwner = new Map(
      docs.map((d) => [d.ownerId, d.files] as const),
    );
    return resources.map((r) => ({
      ...r,
      files: filesByOwner.get(r.id) ?? [],
    }));
  }

  private scopeConditions(
    filter: ResourceScopeFilter,
    viewerStudentId?: string,
  ): SQL[] {
    const conditions: SQL[] = [];
    if (filter.lessonId !== undefined) {
      conditions.push(eq(schema.courseResources.scope, 'lesson'));
      conditions.push(eq(schema.courseResources.lessonId, filter.lessonId));
    } else if (filter.sectionId !== undefined) {
      conditions.push(eq(schema.courseResources.scope, 'section'));
      conditions.push(eq(schema.courseResources.sectionId, filter.sectionId));
    } else if (filter.studentId !== undefined) {
      conditions.push(eq(schema.courseResources.scope, 'student'));
      conditions.push(eq(schema.courseResources.studentId, filter.studentId));
    } else if (viewerStudentId) {
      conditions.push(
        or(
          eq(schema.courseResources.scope, 'course'),
          and(
            eq(schema.courseResources.scope, 'student'),
            eq(schema.courseResources.studentId, viewerStudentId),
          ),
        )!,
      );
    } else {
      conditions.push(eq(schema.courseResources.scope, 'course'));
    }
    if (filter.type !== undefined) {
      conditions.push(
        eq(
          schema.courseResources.type,
          filter.type as (typeof schema.resourceTypeEnum.enumValues)[number],
        ),
      );
    }
    return conditions;
  }

  async findSectionScoped(sectionIds: number[]) {
    if (sectionIds.length === 0) return [];
    const rows = await this.database.query.courseResources.findMany({
      where: and(
        eq(schema.courseResources.scope, 'section'),
        inArray(schema.courseResources.sectionId, sectionIds),
      ),
      columns: RESOURCE_PUBLIC_COLUMNS,
      orderBy: asc(schema.courseResources.order),
    });
    return this.withDocumentsMany(rows);
  }

  async countForCourse(courseId: number): Promise<number> {
    const [row] = await this.database
      .select({ count: count() })
      .from(schema.courseResources)
      .where(eq(schema.courseResources.courseId, courseId));
    return row.count;
  }

  async findByCourse(
    courseId: number,
    session: UserSession | undefined | null,
    params: { page?: number; limit?: number } & ResourceScopeFilter,
  ) {
    const { page = 1, limit = 10 } = params;

    const offset = (page - 1) * limit;

    const hasAccess =
      !!session &&
      (params.lessonId
        ? await this.studentAccess.hasLessonAccess(
            params.lessonId,
            courseId,
            session.user.id,
          )
        : params.sectionId
          ? await this.studentAccess.hasSectionAccess(
              params.sectionId,
              courseId,
              session.user.id,
            )
          : await this.studentAccess.hasFullCourseAccess(
              courseId,
              session.user.id,
            ));
    if (!hasAccess) {
      throw new ForbiddenException(
        'You must be enrolled in this course to access its resources',
      );
    }

    const conditions: (SQL | undefined)[] = [
      eq(schema.courseResources.courseId, courseId),
      ...this.scopeConditions(params, session.user.id),
    ];

    const rows = await this.database.query.courseResources.findMany({
      where: and(...conditions),
      columns: RESOURCE_PUBLIC_COLUMNS,
      orderBy: asc(schema.courseResources.order),
      limit: limit + 1,
      offset,
    });

    return paginate(await this.withDocumentsMany(rows), limit, page);
  }

  async findByCourseForInstructor(
    courseId: number,
    session: UserSession,
    params: { page?: number; limit?: number } & ResourceScopeFilter,
  ) {
    await this.courseOwnershipService.validateCourseOwnership(
      courseId,
      session,
    );
    return this.findByCourseForAdmin(courseId, params);
  }

  async findByCourseForAdmin(
    courseId: number,
    params: { page?: number; limit?: number } & ResourceScopeFilter,
  ) {
    const { page = 1, limit = 10 } = params;

    const offset = (page - 1) * limit;

    const conditions: (SQL | undefined)[] = [
      eq(schema.courseResources.courseId, courseId),
      ...this.scopeConditions(params),
    ];

    const rows = await this.database.query.courseResources.findMany({
      where: and(...conditions),
      orderBy: asc(schema.courseResources.order),
      limit: limit + 1,
      offset,
    });

    return paginate(await this.withDocumentsMany(rows), limit, page);
  }

  async findForUser(
    courseId: number,
    studentId: string,
    session: UserSession,
    params: { page?: number; limit?: number },
  ) {
    await this.courseOwnershipService.validateCourseOwnership(
      courseId,
      session,
    );
    const { page = 1, limit = 10 } = params;
    const offset = (page - 1) * limit;

    const rows = await this.database.query.courseResources.findMany({
      where: and(
        eq(schema.courseResources.courseId, courseId),
        eq(schema.courseResources.scope, 'student'),
        eq(schema.courseResources.studentId, studentId),
      ),
      orderBy: asc(schema.courseResources.order),
      limit: limit + 1,
      offset,
    });

    return paginate(await this.withDocumentsMany(rows), limit, page);
  }

  private async resolveSectionCourseId(sectionId: number): Promise<number> {
    const section = await this.database.query.sections.findFirst({
      where: eq(schema.sections.id, sectionId),
      columns: { courseId: true },
    });
    if (!section) {
      throw new NotFoundException('Section not found');
    }
    return section.courseId;
  }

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

  private async resolveLessonSectionId(lessonId: number): Promise<number> {
    const lesson = await this.database.query.lessons.findFirst({
      where: eq(schema.lessons.id, lessonId),
      columns: { sectionId: true },
    });
    if (!lesson) {
      throw new NotFoundException('Lesson not found');
    }
    return lesson.sectionId;
  }

  private async assertLessonInCourse(lessonId: number, courseId: number) {
    const lesson = await this.database.query.lessons.findFirst({
      where: eq(schema.lessons.id, lessonId),
      columns: { id: true },
      with: { section: { columns: { courseId: true } } },
    });
    if (!lesson || lesson.section.courseId !== courseId) {
      throw new BadRequestException('Lesson does not belong to this course');
    }
  }

  async createForLesson(
    lessonId: number,
    dto: CreateResourceDto,
    session: UserSession,
  ) {
    const sectionId = await this.resolveLessonSectionId(lessonId);
    await this.courseOwnershipService.assertSectionOwnership(
      sectionId,
      session,
    );
    const courseId = await this.resolveSectionCourseId(sectionId);
    return this.create(courseId, { ...dto, lessonId }, session);
  }

  async createForSection(
    sectionId: number,
    dto: CreateResourceDto,
    session: UserSession,
  ) {
    await this.courseOwnershipService.assertSectionOwnership(
      sectionId,
      session,
    );
    const courseId = await this.resolveSectionCourseId(sectionId);
    return this.create(courseId, { ...dto, sectionId }, session);
  }

  async findBySectionForInstructor(
    sectionId: number,
    session: UserSession,
    params: { page?: number; limit?: number } & Omit<
      ResourceScopeFilter,
      'sectionId'
    >,
  ) {
    await this.courseOwnershipService.assertSectionOwnership(
      sectionId,
      session,
    );
    const courseId = await this.resolveSectionCourseId(sectionId);
    return this.findByCourseForInstructor(courseId, session, {
      ...params,
      sectionId,
    });
  }

  async findBySection(
    sectionId: number,
    session: UserSession,
    params: { page?: number; limit?: number } & Omit<
      ResourceScopeFilter,
      'sectionId'
    >,
  ) {
    const courseId = await this.resolveSectionCourseId(sectionId);
    return this.findByCourse(courseId, session, {
      ...params,
      sectionId,
    });
  }

  async findByLessonForInstructor(
    lessonId: number,
    session: UserSession,
    params: { page?: number; limit?: number } & Omit<
      ResourceScopeFilter,
      'lessonId'
    >,
  ) {
    const sectionId = await this.resolveLessonSectionId(lessonId);
    await this.courseOwnershipService.assertSectionOwnership(
      sectionId,
      session,
    );
    const courseId = await this.resolveSectionCourseId(sectionId);
    return this.findByCourseForInstructor(courseId, session, {
      ...params,
      lessonId,
    });
  }

  async findByLesson(
    lessonId: number,
    session: UserSession,
    params: { page?: number; limit?: number } & Omit<
      ResourceScopeFilter,
      'lessonId'
    >,
  ) {
    const sectionId = await this.resolveLessonSectionId(lessonId);
    const courseId = await this.resolveSectionCourseId(sectionId);
    return this.findByCourse(courseId, session, {
      ...params,
      lessonId,
    });
  }

  async create(courseId: number, dto: CreateResourceDto, session: UserSession) {
    await this.courseOwnershipService.validateCourseOwnership(
      courseId,
      session,
    );

    const scope = dto.lessonId
      ? 'lesson'
      : dto.studentId
        ? 'student'
        : dto.sectionId
          ? 'section'
          : 'course';

    if (scope === 'lesson' && dto.lessonId) {
      await this.assertLessonInCourse(dto.lessonId, courseId);
    }

    if (scope === 'student' && dto.studentId) {
      const enrolled = await this.studentAccess.isEnrolled(
        courseId,
        dto.studentId,
      );
      if (!enrolled) {
        throw new ForbiddenException('Student is not enrolled in this course');
      }
    }

    const scopeConditions =
      scope === 'section'
        ? [eq(schema.courseResources.sectionId, dto.sectionId!)]
        : scope === 'lesson'
          ? [eq(schema.courseResources.lessonId, dto.lessonId!)]
          : scope === 'student'
            ? [eq(schema.courseResources.studentId, dto.studentId!)]
            : [];

    const [{ count: maxOrder }] = await this.database
      .select({ count: count(schema.courseResources.order) })
      .from(schema.courseResources)
      .where(
        and(eq(schema.courseResources.courseId, courseId), ...scopeConditions),
      )
      .limit(1);

    const [resource] = await this.database
      .insert(schema.courseResources)
      .values({
        courseId,
        sectionId: scope === 'section' ? dto.sectionId : null,
        lessonId: scope === 'lesson' ? dto.lessonId : null,
        studentId: scope === 'student' ? dto.studentId : null,
        scope,
        type: dto.type ?? 'link',
        title: dto.title,
        url: dto.url,
        description: dto.description ?? null,
        metadata: dto.metadata ?? {},
        isFree: dto.isFree ?? false,
        order: maxOrder + 1,
      })
      .returning();

    if (dto.files?.length) {
      await this.documentsService.upsertForOwner('resource', resource.id, {
        files: dto.files,
      });
    }

    return this.withDocuments(resource);
  }

  async findOne(resourceId: number, session: UserSession) {
    const resource = await this.database.query.courseResources.findFirst({
      where: eq(schema.courseResources.id, resourceId),
      columns: { ...RESOURCE_PUBLIC_COLUMNS, studentId: true },
    });

    if (!resource) {
      throw new NotFoundException();
    }

    const hasAccess =
      resource.scope === 'section' && resource.sectionId
        ? await this.studentAccess.hasSectionAccess(
            resource.sectionId,
            resource.courseId,
            session.user.id,
          )
        : resource.scope === 'lesson' && resource.lessonId
          ? await this.studentAccess.hasLessonAccess(
              resource.lessonId,
              resource.courseId,
              session.user.id,
            )
          : resource.scope === 'student'
            ? resource.studentId === session.user.id
            : await this.studentAccess.hasFullCourseAccess(
                resource.courseId,
                session.user.id,
              );
    if (!hasAccess) {
      throw new ForbiddenException(
        'You must be enrolled in this course to access this resource',
      );
    }

    const { studentId: _studentId, ...publicResource } = resource;
    return this.withDocuments(publicResource);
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
    return this.withDocuments(resource);
  }

  async findOneForAdmin(resourceId: number) {
    const resource = await this.database.query.courseResources.findFirst({
      where: eq(schema.courseResources.id, resourceId),
    });

    if (!resource) {
      throw new NotFoundException();
    }

    return this.withDocuments(resource);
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
    if (dto.sectionId !== undefined) {
      await this.assertSectionInCourse(dto.sectionId, resource.courseId);
    }
    if (dto.lessonId !== undefined) {
      await this.assertLessonInCourse(dto.lessonId, resource.courseId);
    }

    const [updated] = await this.database
      .update(schema.courseResources)
      .set({
        ...(dto.sectionId !== undefined && {
          sectionId: dto.sectionId,
          scope: 'section' as const,
        }),
        ...(dto.lessonId !== undefined && {
          lessonId: dto.lessonId,
          scope: 'lesson' as const,
        }),
        ...(dto.title !== undefined && { title: dto.title }),
        ...(dto.type !== undefined && { type: dto.type }),
        ...(dto.url !== undefined && { url: dto.url }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.metadata !== undefined && { metadata: dto.metadata }),
        ...(dto.isFree !== undefined && { isFree: dto.isFree }),
      })
      .where(eq(schema.courseResources.id, resourceId))
      .returning();

    if (dto.files !== undefined) {
      await this.documentsService.upsertForOwner('resource', resourceId, {
        files: dto.files,
      });
    }

    return this.withDocuments(updated);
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

    await this.documentsService.deleteForOwner('resource', resourceId);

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

    const caseExpr = sql`(CASE ${sql.join(
      orders.map(
        ({ id, order }) =>
          sql`WHEN ${schema.courseResources.id} = ${id} THEN ${order}`,
      ),
      sql` `,
    )} END)::integer`;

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
