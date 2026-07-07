import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, count, eq, inArray, ne, sql, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import slugify from 'slugify';
import { UserSession } from '@thallesp/nestjs-better-auth';

import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
import { schema } from '../../../common/database/schema';
import { paginate } from '../../../common/utils/pagination.util';
import { CourseOwnershipService } from '../../../common/shared/course-ownership.service';
import {
  ACCESS_STATUSES,
  StudentCourseAccessService,
} from '../../../common/shared/student-course-access.service';
import { CreateSectionDto } from './dto/create-section.dto';
import { UpdateSectionDto } from './dto/update-section.dto';

interface SectionsQueryParams {
  search?: string;
  page?: number;
  limit?: number;
}

const SECTION_PUBLIC_COLUMNS = {
  id: true,
  slug: true,
  title: true,
  description: true,
  order: true,
  isFree: true,
} as const;

const LESSON_PREVIEW_COLUMNS = {
  id: true,
  slug: true,
  title: true,
  description: true,
  type: true,
  videoUrl: true,
  videoDuration: true,
  content: true,
  order: true,
  isFreePreview: true,
} as const;

@Injectable()
export class SectionsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnershipService: CourseOwnershipService,
    private readonly studentAccess: StudentCourseAccessService,
  ) {}

  async create(
    courseId: number,
    createSectionDto: CreateSectionDto,
    session: UserSession,
  ) {
    await this.courseOwnershipService.validateCourseOwnership(
      courseId,
      session,
    );

    const { title, price, ...rest } = createSectionDto;
    const slug = slugify(title, { lower: true });

    const existingSection = await this.database.query.sections.findFirst({
      where: and(
        eq(schema.sections.courseId, courseId),
        eq(schema.sections.slug, slug),
      ),
    });
    if (existingSection) {
      throw new ConflictException(`"${title}" section already exists`);
    }

    const [{ count: maxOrder }] = await this.database
      .select({ count: count(schema.sections.order) })
      .from(schema.sections)
      .where(eq(schema.sections.courseId, courseId))
      .limit(1);

    const [newSection] = await this.database
      .insert(schema.sections)
      .values({
        ...rest,
        slug,
        title,
        courseId,
        order: maxOrder + 1,
        price: price == null ? null : price.toString(),
      })
      .returning();

    return newSection;
  }

  async findAllByCourse(courseId: number, params: SectionsQueryParams) {
    const { search, page = 1, limit = 10 } = params;

    const offset = (page - 1) * limit;

    const conditions: (SQL | undefined)[] = [
      eq(schema.sections.courseId, courseId),
    ];
    if (search) {
      conditions.push(
        sql`${schema.sections.title} ILIKE ${'%' + search + '%'}`,
      );
    }

    const whereCondition = and(...conditions);

    const sections = await this.database.query.sections.findMany({
      where: whereCondition,
      orderBy: asc(schema.sections.order),
      limit: limit + 1,
      offset,
    });

    const sectionIds = sections.map((s) => s.id);
    let lessonCountMap = new Map<number, number>();
    if (sectionIds.length > 0) {
      const lessonCounts = await this.database
        .select({
          sectionId: schema.lessons.sectionId,
          count: count(schema.lessons.id),
        })
        .from(schema.lessons)
        .where(inArray(schema.lessons.sectionId, sectionIds))
        .groupBy(schema.lessons.sectionId);
      lessonCountMap = new Map(lessonCounts.map((c) => [c.sectionId, c.count]));
    }

    return paginate(
      sections.map((s) => ({
        ...s,
        lessonsCount: lessonCountMap.get(s.id) ?? 0,
      })),
      limit,
      page,
    );
  }

  async findAllByCourseForUser(courseId: number, session: UserSession | null) {
    const sections = await this.database.query.sections.findMany({
      where: and(
        eq(schema.sections.courseId, courseId),
        eq(schema.sections.isPublished, true),
      ),
      orderBy: asc(schema.sections.order),
      columns: SECTION_PUBLIC_COLUMNS,
      with: {
        lessons: {
          where: eq(schema.lessons.isPublished, true),
          orderBy: asc(schema.lessons.order),
          columns: LESSON_PREVIEW_COLUMNS,
        },
      },
    });

    if (sections.length === 0) return [];

    const userId = session?.user?.id;
    let fullAccess = false;
    let unlockedSectionIds = new Set<number>();
    if (userId) {
      fullAccess = await this.studentAccess.hasFullCourseAccess(
        courseId,
        userId,
      );
      if (!fullAccess) {
        const sectionEnrollments = await this.database
          .select({ sectionId: schema.sectionEnrollments.sectionId })
          .from(schema.sectionEnrollments)
          .where(
            and(
              eq(schema.sectionEnrollments.studentId, userId),
              inArray(
                schema.sectionEnrollments.sectionId,
                sections.map((s) => s.id),
              ),
              inArray(schema.sectionEnrollments.status, [...ACCESS_STATUSES]),
            ),
          );
        unlockedSectionIds = new Set(
          sectionEnrollments.map((e) => e.sectionId),
        );
      }
    }

    return sections.map((section) => {
      const unlocked =
        section.isFree || fullAccess || unlockedSectionIds.has(section.id);
      return {
        ...section,
        lessons: section.lessons.map((lesson) =>
          unlocked || lesson.isFreePreview
            ? lesson
            : { ...lesson, videoUrl: null, content: null },
        ),
      };
    });
  }

  async findOne(sectionId: number, courseId: number) {
    const section = await this.database.query.sections.findFirst({
      where: and(
        eq(schema.sections.id, sectionId),
        eq(schema.sections.courseId, courseId),
        eq(schema.sections.isPublished, true),
      ),
    });

    if (!section) {
      throw new NotFoundException();
    }

    return section;
  }

  async findOneForInstructor(
    sectionId: number,
    courseId: number,
    session: UserSession,
  ) {
    await this.courseOwnershipService.validateCourseOwnership(
      courseId,
      session,
    );

    const section = await this.database.query.sections.findFirst({
      where: and(
        eq(schema.sections.id, sectionId),
        eq(schema.sections.courseId, courseId),
      ),
    });

    if (!section) {
      throw new NotFoundException();
    }

    return section;
  }

  async findOneForAdmin(sectionId: number, courseId: number) {
    const section = await this.database.query.sections.findFirst({
      where: and(
        eq(schema.sections.id, sectionId),
        eq(schema.sections.courseId, courseId),
      ),
    });

    if (!section) {
      throw new NotFoundException();
    }

    return section;
  }

  async update(
    sectionId: number,
    courseId: number,
    updateSectionDto: UpdateSectionDto,
    session: UserSession,
  ) {
    await this.courseOwnershipService.validateCourseOwnership(
      courseId,
      session,
    );

    const { title, price, ...rest } = updateSectionDto;

    let newSlug: string | undefined;
    if (title) {
      newSlug = slugify(title, { lower: true });

      const existingSection = await this.database.query.sections.findFirst({
        where: and(
          eq(schema.sections.courseId, courseId),
          eq(schema.sections.slug, newSlug),
          ne(schema.sections.id, sectionId),
        ),
      });
      if (existingSection) {
        throw new ConflictException(`"${title}" section already exists`);
      }
    }

    const payload: Partial<typeof schema.sections.$inferInsert> = {
      ...rest,
      ...(title && { title }),
      ...(newSlug && { slug: newSlug }),
      ...(price !== undefined && {
        price: price === null ? null : price.toString(),
      }),
    };

    const [updatedSection] = await this.database
      .update(schema.sections)
      .set(payload)
      .where(
        and(
          eq(schema.sections.id, sectionId),
          eq(schema.sections.courseId, courseId),
        ),
      )
      .returning();

    if (!updatedSection) {
      throw new NotFoundException();
    }

    return updatedSection;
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
          sql`WHEN ${schema.sections.id} = ${id} THEN ${order}`,
      ),
      sql` `,
    )} END)::integer`;

    await this.database
      .update(schema.sections)
      .set({ order: caseExpr })
      .where(
        and(
          inArray(
            schema.sections.id,
            orders.map((o) => o.id),
          ),
          eq(schema.sections.courseId, courseId),
        ),
      );

    return { success: true };
  }

  async remove(sectionId: number, courseId: number, session: UserSession) {
    await this.courseOwnershipService.validateCourseOwnership(
      courseId,
      session,
    );

    const [deletedSection] = await this.database
      .delete(schema.sections)
      .where(
        and(
          eq(schema.sections.id, sectionId),
          eq(schema.sections.courseId, courseId),
        ),
      )
      .returning();

    if (!deletedSection) {
      throw new NotFoundException();
    }

    return { success: true };
  }
}
