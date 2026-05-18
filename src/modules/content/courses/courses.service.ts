import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, desc, eq, sql, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import slugify from 'slugify';

import { EventEmitter2 } from '@nestjs/event-emitter';
import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
import { schema } from '../../../common/database/schema';
import { cursorPage } from '../../../common/utils/pagination.util';
import { AuthorizationService } from '../common/authorization.service';
import { CreateCourseDto } from './dto/create-course.dto';
import { UpdateCourseDto } from './dto/update-course.dto';

interface CoursesQueryParams {
  search?: string;
  isPublished?: boolean;
  cursor?: string;
  limit?: number;
  categoryId?: number;
  isFeatured?: boolean;
  level?: 'beginner' | 'intermediate' | 'advanced';
  sortBy?: 'newest' | 'popular' | 'trending';
}

@Injectable()
export class CoursesService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly authorizationService: AuthorizationService,
    private readonly eventEmitter: EventEmitter2,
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
        teacherId: session.user.id,
        price: createCourseDto.price?.toString(),
        discountedPrice: createCourseDto.discountedPrice?.toString(),
      })
      .returning();

    return newCourse;
  }

  async findAllForStudent(params: CoursesQueryParams) {
    const {
      search,
      cursor,
      limit = 10,
      categoryId,
      isFeatured,
      level,
      sortBy = 'newest',
    } = params;

    const conditions: (SQL | undefined)[] = [
      eq(schema.courses.isPublished, true),
    ];

    if (categoryId !== undefined)
      conditions.push(eq(schema.courses.categoryId, categoryId));
    if (isFeatured !== undefined)
      conditions.push(eq(schema.courses.isFeatured, isFeatured));
    if (level) conditions.push(eq(schema.courses.level, level));
    if (cursor) conditions.push(sql`${schema.courses.createdAt} < ${cursor}`);
    if (search)
      conditions.push(sql`${schema.courses.title} ILIKE ${'%' + search + '%'}`);

    const orderBy = this.resolveOrderBy(sortBy);

    const courses = await this.database.query.courses.findMany({
      where: and(...conditions),
      limit: limit + 1,
      orderBy,
      columns: {
        id: true,
        slug: true,
        title: true,
        description: true,
        isFree: true,
        level: true,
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

    return cursorPage(courses, limit, 'createdAt');
  }

  async findAllForInstructor(session: UserSession, params: CoursesQueryParams) {
    const {
      search,
      isPublished,
      cursor,
      limit = 10,
      categoryId,
      isFeatured,
      level,
      sortBy = 'newest',
    } = params;

    const conditions: (SQL | undefined)[] = [
      eq(schema.courses.teacherId, session.user.id),
    ];

    if (categoryId !== undefined)
      conditions.push(eq(schema.courses.categoryId, categoryId));
    if (isFeatured !== undefined)
      conditions.push(eq(schema.courses.isFeatured, isFeatured));
    if (level) conditions.push(eq(schema.courses.level, level));
    if (isPublished !== undefined)
      conditions.push(eq(schema.courses.isPublished, isPublished));
    if (cursor) conditions.push(sql`${schema.courses.createdAt} < ${cursor}`);
    if (search)
      conditions.push(sql`${schema.courses.title} ILIKE ${'%' + search + '%'}`);

    const orderBy = this.resolveOrderBy(sortBy);

    const courses = await this.database.query.courses.findMany({
      where: and(...conditions),
      limit: limit + 1,
      orderBy,
      columns: {
        id: true,
        slug: true,
        title: true,
        description: true,
        isFree: true,
        level: true,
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

    return cursorPage(courses, limit, 'createdAt');
  }

  async findAllForAdmin(params: CoursesQueryParams) {
    const {
      search,
      isPublished,
      cursor,
      limit = 10,
      categoryId,
      isFeatured,
      level,
      sortBy = 'newest',
    } = params;

    const conditions: (SQL | undefined)[] = [];

    if (categoryId !== undefined)
      conditions.push(eq(schema.courses.categoryId, categoryId));
    if (isFeatured !== undefined)
      conditions.push(eq(schema.courses.isFeatured, isFeatured));
    if (level) conditions.push(eq(schema.courses.level, level));
    if (isPublished !== undefined)
      conditions.push(eq(schema.courses.isPublished, isPublished));
    if (cursor) conditions.push(sql`${schema.courses.createdAt} < ${cursor}`);
    if (search)
      conditions.push(sql`${schema.courses.title} ILIKE ${'%' + search + '%'}`);

    const orderBy = this.resolveOrderBy(sortBy);
    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const courses = await this.database.query.courses.findMany({
      where,
      limit: limit + 1,
      orderBy,
      columns: {
        id: true,
        slug: true,
        title: true,
        description: true,
        isFree: true,
        level: true,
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

    return cursorPage(courses, limit, 'createdAt');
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
    const course = await this.database.query.courses.findFirst({
      where: and(
        eq(schema.courses.id, id),
        eq(schema.courses.teacherId, session.user.id),
      ),
      columns: {
        id: true,
        slug: true,
        title: true,
        description: true,
        isFree: true,
        level: true,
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

    if (!isAdmin && existingCourse.teacherId !== session.user.id) {
      throw new NotFoundException();
    }

    if (isPublished === true && !isAdmin) {
      const [profile] = await this.database
        .select({
          verificationStatus: schema.instructorProfiles.verificationStatus,
        })
        .from(schema.instructorProfiles)
        .where(eq(schema.instructorProfiles.userId, session.user.id))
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

    if (shouldNotify) {
      const enrollments = await this.database
        .selectDistinct({ studentId: schema.enrollments.studentId })
        .from(schema.enrollments)
        .where(eq(schema.enrollments.courseId, id));

      this.eventEmitter.emit('course.published', {
        courseId: id,
        teacherId: updatedCourse.teacherId,
        title: updatedCourse.title,
        studentIds: enrollments.map((e) => e.studentId),
      });
    }

    return { id: id, message: 'Course updated' };
  }

  async remove(id: number, session: UserSession) {
    const existingCourse = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, id),
      columns: { teacherId: true },
    });

    if (!existingCourse) throw new NotFoundException();

    if (
      !this.authorizationService.isAdmin(session) &&
      existingCourse.teacherId !== session.user.id
    ) {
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
