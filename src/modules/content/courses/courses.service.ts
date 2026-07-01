import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, count, desc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import slugify from 'slugify';

import { EventEmitter2 } from '@nestjs/event-emitter';
import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
import { schema } from '../../../common/database/schema';
import { paginate } from '../../../common/utils/pagination.util';
import { AuthorizationService } from '../../../common/shared/authorization.service';
import { InstructorContextService } from '../../../common/shared/instructor-context.service';
import { CreateCourseDto } from './dto/create-course.dto';
import { UpdateCourseDto } from './dto/update-course.dto';

interface CoursesQueryParams {
  search?: string;
  isPublished?: boolean;
  page?: number;
  limit?: number;
  categoryId?: number;
  isFeatured?: boolean;
  level?: 'beginner' | 'intermediate' | 'advanced';
  type?: 'online' | 'offline' | 'private';
  sortBy?: 'newest' | 'popular' | 'trending';
}

@Injectable()
export class CoursesService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly authorizationService: AuthorizationService,
    private readonly eventEmitter: EventEmitter2,
    private readonly instructorContext: InstructorContextService,
  ) {}

  async create(createCourseDto: CreateCourseDto, session: UserSession) {
    const slug = slugify(createCourseDto.title, { lower: true });

    const existingCourse = await this.database.query.courses.findFirst({
      where: eq(schema.courses.slug, slug),
      columns: { id: true },
    });
    if (existingCourse) {
      throw new ForbiddenException('Course with this title already exists');
    }

    const [newCourse] = await this.database
      .insert(schema.courses)
      .values({
        ...createCourseDto,
        slug,
        teacherId: await this.instructorContext.resolveInstructorId(session),
        price: createCourseDto.price?.toString(),
        discountedPrice: createCourseDto.discountedPrice?.toString(),
      })
      .returning();

    return newCourse;
  }

  private buildCourseFilterConditions(params: {
    categoryId?: number;
    isFeatured?: boolean;
    level?: 'beginner' | 'intermediate' | 'advanced';
    type?: 'online' | 'offline' | 'private';
    isPublished?: boolean;
    search?: string;
  }): SQL[] {
    const conditions: SQL[] = [];

    if (params.categoryId !== undefined)
      conditions.push(eq(schema.courses.categoryId, params.categoryId));
    if (params.isFeatured !== undefined)
      conditions.push(eq(schema.courses.isFeatured, params.isFeatured));
    if (params.level) conditions.push(eq(schema.courses.level, params.level));
    if (params.type) conditions.push(eq(schema.courses.type, params.type));
    if (params.isPublished !== undefined)
      conditions.push(eq(schema.courses.isPublished, params.isPublished));
    if (params.search)
      conditions.push(
        sql`${schema.courses.title} ILIKE ${'%' + params.search + '%'}`,
      );

    return conditions;
  }

  async findAllForStudent(params: CoursesQueryParams) {
    const {
      search,
      page = 1,
      limit = 10,
      categoryId,
      isFeatured,
      level,
      type,
      sortBy = 'newest',
    } = params;

    const offset = (page - 1) * limit;

    const conditions: SQL[] = [
      eq(schema.courses.isPublished, true),
      ...this.buildCourseFilterConditions({
        categoryId,
        isFeatured,
        level,
        type,
        search,
      }),
    ];

    const orderBy = this.resolveOrderBy(sortBy);

    const courses = await this.database.query.courses.findMany({
      where: and(...conditions),
      limit: limit + 1,
      offset,
      orderBy,
      columns: {
        id: true,
        slug: true,
        title: true,
        description: true,
        isFree: true,
        level: true,
        type: true,
        price: true,
        isFeatured: true,
        thumbnail: true,
        discountedPrice: true,
        promotionalVideo: true,
        createdAt: true,
      },
      with: {
        category: {
          columns: {
            id: true,
            slug: true,
            title: true,
            description: true,
          },
        },
        teacher: { columns: { id: true, name: true } },
      },
    });

    const studentCourseIds = courses.map((c) => c.id);
    let studentCountMap = new Map<number, number>();
    if (studentCourseIds.length > 0) {
      const sectionCounts = await this.database
        .select({
          courseId: schema.sections.courseId,
          count: count(schema.sections.id),
        })
        .from(schema.sections)
        .where(inArray(schema.sections.courseId, studentCourseIds))
        .groupBy(schema.sections.courseId);
      studentCountMap = new Map(
        sectionCounts.map((c) => [c.courseId, c.count]),
      );
    }

    return paginate(
      courses.map((c) => ({
        ...c,
        sectionsCount: studentCountMap.get(c.id) ?? 0,
      })),
      limit,
      page,
    );
  }

  async findAllForInstructor(session: UserSession, params: CoursesQueryParams) {
    const {
      search,
      isPublished,
      page = 1,
      limit = 10,
      categoryId,
      isFeatured,
      level,
      type,
      sortBy = 'newest',
    } = params;

    const offset = (page - 1) * limit;

    const instructorId =
      await this.instructorContext.resolveInstructorId(session);

    const conditions: SQL[] = [
      eq(schema.courses.teacherId, instructorId),
      ...this.buildCourseFilterConditions({
        categoryId,
        isFeatured,
        level,
        type,
        isPublished,
        search,
      }),
    ];

    const orderBy = this.resolveOrderBy(sortBy);

    const courses = await this.database.query.courses.findMany({
      where: and(...conditions),
      limit: limit + 1,
      offset,
      orderBy,
      columns: {
        id: true,
        slug: true,
        title: true,
        description: true,
        isFree: true,
        level: true,
        type: true,
        price: true,
        isFeatured: true,
        thumbnail: true,
        discountedPrice: true,
        promotionalVideo: true,
        createdAt: true,
        isPublished: true,
        teacherId: true,
      },
      with: {
        category: {
          columns: {
            id: true,
            slug: true,
            title: true,
            description: true,
          },
        },
        teacher: { columns: { id: true, name: true, email: true } },
      },
    });

    const instructorCourseIds = courses.map((c) => c.id);
    let instructorCountMap = new Map<number, number>();
    if (instructorCourseIds.length > 0) {
      const sectionCounts = await this.database
        .select({
          courseId: schema.sections.courseId,
          count: count(schema.sections.id),
        })
        .from(schema.sections)
        .where(inArray(schema.sections.courseId, instructorCourseIds))
        .groupBy(schema.sections.courseId);
      instructorCountMap = new Map(
        sectionCounts.map((c) => [c.courseId, c.count]),
      );
    }

    return paginate(
      courses.map((c) => ({
        ...c,
        sectionsCount: instructorCountMap.get(c.id) ?? 0,
      })),
      limit,
      page,
    );
  }

  async findAllForAdmin(params: CoursesQueryParams) {
    const {
      search,
      isPublished,
      page = 1,
      limit = 10,
      categoryId,
      isFeatured,
      level,
      type,
      sortBy = 'newest',
    } = params;

    const offset = (page - 1) * limit;

    const conditions = this.buildCourseFilterConditions({
      categoryId,
      isFeatured,
      level,
      type,
      isPublished,
      search,
    });

    const orderBy = this.resolveOrderBy(sortBy);
    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const courses = await this.database.query.courses.findMany({
      where,
      limit: limit + 1,
      offset,
      orderBy,
      columns: {
        id: true,
        slug: true,
        title: true,
        description: true,
        isFree: true,
        level: true,
        type: true,
        price: true,
        isFeatured: true,
        thumbnail: true,
        discountedPrice: true,
        promotionalVideo: true,
        createdAt: true,
        isPublished: true,
        teacherId: true,
        categoryId: true,
        updatedAt: true,
      },
      with: {
        category: {
          columns: {
            id: true,
            slug: true,
            title: true,
            description: true,
          },
        },
        teacher: { columns: { id: true, name: true, email: true } },
      },
    });

    const adminCourseIds = courses.map((c) => c.id);
    let adminCountMap = new Map<number, number>();
    if (adminCourseIds.length > 0) {
      const sectionCounts = await this.database
        .select({
          courseId: schema.sections.courseId,
          count: count(schema.sections.id),
        })
        .from(schema.sections)
        .where(inArray(schema.sections.courseId, adminCourseIds))
        .groupBy(schema.sections.courseId);
      adminCountMap = new Map(sectionCounts.map((c) => [c.courseId, c.count]));
    }

    return paginate(
      courses.map((c) => ({
        ...c,
        sectionsCount: adminCountMap.get(c.id) ?? 0,
      })),
      limit,
      page,
    );
  }

  async findOneForStudent(id: number) {
    const course = await this.database.query.courses.findFirst({
      where: and(
        eq(schema.courses.id, id),
        eq(schema.courses.isPublished, true),
      ),
      columns: {
        id: true,
        slug: true,
        title: true,
        description: true,
        isFree: true,
        level: true,
        type: true,
        price: true,
        isFeatured: true,
        thumbnail: true,
        discountedPrice: true,
        promotionalVideo: true,
        createdAt: true,
      },
      with: {
        category: {
          columns: {
            id: true,
            slug: true,
            title: true,
            description: true,
          },
        },
        teacher: { columns: { id: true, name: true } },
        sections: {
          where: eq(schema.sections.isPublished, true),
          columns: { id: true, slug: true, title: true },
        },
      },
    });

    if (!course) throw new NotFoundException();
    return course;
  }

  async findOneForInstructor(id: number, session: UserSession) {
    const instructorId =
      await this.instructorContext.resolveInstructorId(session);
    const course = await this.database.query.courses.findFirst({
      where: and(
        eq(schema.courses.id, id),
        eq(schema.courses.teacherId, instructorId),
      ),
      columns: {
        id: true,
        slug: true,
        title: true,
        description: true,
        isFree: true,
        level: true,
        type: true,
        price: true,
        isFeatured: true,
        thumbnail: true,
        discountedPrice: true,
        promotionalVideo: true,
        createdAt: true,
        isPublished: true,
        teacherId: true,
      },
      with: {
        category: {
          columns: {
            id: true,
            slug: true,
            title: true,
            description: true,
          },
        },
        teacher: { columns: { id: true, name: true, email: true } },
      },
    });

    if (!course) throw new NotFoundException();
    return course;
  }

  async findOneForAdmin(id: number) {
    const course = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, id),
      columns: {
        id: true,
        slug: true,
        title: true,
        description: true,
        isFree: true,
        level: true,
        type: true,
        price: true,
        isFeatured: true,
        thumbnail: true,
        discountedPrice: true,
        promotionalVideo: true,
        createdAt: true,
        isPublished: true,
        teacherId: true,
        categoryId: true,
        updatedAt: true,
      },
      with: {
        category: {
          columns: {
            id: true,
            slug: true,
            title: true,
            description: true,
          },
        },
        teacher: { columns: { id: true, name: true, email: true } },
        sections: {
          columns: {
            id: true,
            slug: true,
            title: true,
            isPublished: true,
            order: true,
            isFree: true,
            description: true,
          },
        },
      },
    });

    if (!course) throw new NotFoundException();
    return course;
  }

  async update(
    id: number,
    updateCourseDto: UpdateCourseDto,
    session: UserSession,
  ) {
    const { title, price, discountedPrice, isPublished, ...rest } =
      updateCourseDto;

    const existingCourse = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, id),
      columns: { isPublished: true, teacherId: true },
    });

    if (!existingCourse) throw new NotFoundException();

    const isAdmin = this.authorizationService.isAdmin(session);
    const instructorId = isAdmin
      ? null
      : await this.instructorContext.tryResolveInstructorId(session);

    if (!isAdmin && existingCourse.teacherId !== instructorId) {
      throw new NotFoundException();
    }

    if (isPublished === true && !isAdmin) {
      const [profile] = await this.database
        .select({
          verificationStatus: schema.instructorProfiles.verificationStatus,
        })
        .from(schema.instructorProfiles)
        .where(eq(schema.instructorProfiles.userId, instructorId!))
        .limit(1);

      if (!profile || profile.verificationStatus !== 'approved') {
        throw new ForbiddenException(
          'Your instructor profile must be verified before publishing courses',
        );
      }
    }

    let newSlug: string | undefined;
    if (title) {
      newSlug = slugify(title, { lower: true });
      const slugConflict = await this.database.query.courses.findFirst({
        where: and(
          eq(schema.courses.slug, newSlug),
          sql`${schema.courses.id} != ${id}`,
        ),
        columns: { id: true },
      });
      if (slugConflict) {
        throw new ForbiddenException('Course with this title already exists');
      }
    }

    const shouldNotify = isPublished === true && !existingCourse.isPublished;
    const shouldNotifyUnpublish =
      isPublished === false && existingCourse.isPublished;

    const payload: Partial<typeof schema.courses.$inferInsert> = {
      ...rest,
      ...(title && { title, slug: newSlug }),
      ...(price !== undefined && { price: price?.toString() }),
      ...(discountedPrice !== undefined && {
        discountedPrice: discountedPrice?.toString(),
      }),
      isPublished,
    };

    const [updatedCourse] = await this.database
      .update(schema.courses)
      .set(payload)
      .where(eq(schema.courses.id, id))
      .returning();

    if (!updatedCourse) throw new NotFoundException();

    if (shouldNotify || shouldNotifyUnpublish) {
      const enrollments = await this.database
        .selectDistinct({ studentId: schema.enrollments.studentId })
        .from(schema.enrollments)
        .where(eq(schema.enrollments.courseId, id));

      this.eventEmitter.emit(
        shouldNotify ? 'course.published' : 'course.unpublished',
        {
          courseId: id,
          teacherId: updatedCourse.teacherId,
          title: updatedCourse.title,
          studentIds: enrollments.map((e) => e.studentId),
        },
      );
    }

    return { id: id, message: 'Course updated' };
  }

  async remove(id: number, session: UserSession) {
    const existingCourse = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, id),
      columns: { teacherId: true },
    });

    if (!existingCourse) throw new NotFoundException();

    const isAdmin = this.authorizationService.isAdmin(session);
    const instructorId = isAdmin
      ? null
      : await this.instructorContext.tryResolveInstructorId(session);

    if (!isAdmin && existingCourse.teacherId !== instructorId) {
      throw new NotFoundException();
    }

    const [deletedCourse] = await this.database
      .delete(schema.courses)
      .where(eq(schema.courses.id, id))
      .returning();

    if (!deletedCourse) throw new NotFoundException();

    return { success: true };
  }

  private resolveOrderBy(sortBy: CoursesQueryParams['sortBy']) {
    switch (sortBy) {
      case 'popular':
        return desc(schema.courses.id);
      case 'trending':
        return desc(schema.courses.id);
      case 'newest':
      default:
        return desc(schema.courses.createdAt);
    }
  }
}
