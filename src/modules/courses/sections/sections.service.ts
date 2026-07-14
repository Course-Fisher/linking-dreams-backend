import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  ne,
  sql,
  type SQL,
} from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import slugify from 'slugify';
import { UserSession } from '@thallesp/nestjs-better-auth';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { paginate } from '@utils/pagination.util';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import {
  ACCESS_STATUSES,
  StudentCourseAccessService,
} from '@shared/student-course-access.service';
import { ResourcesService } from '../resources/resources.service';
import { CreateSectionDto } from './dto/create-section.dto';
import { UpdateSectionDto } from './dto/update-section.dto';
import {
  assertSectionPricingUnlocked,
  normalizeSectionPricing,
} from '../pricing-rules';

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
    private readonly resourcesService: ResourcesService,
  ) {}

  async create(
    courseId: number,
    createSectionDto: CreateSectionDto,
    session: UserSession,
  ) {
    await this.courseOwnershipService.assertCourseOwnership(courseId, session);

    const { title, price, ...rest } = createSectionDto;

    const course = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, courseId),
      columns: { isFree: true, isPublished: true },
    });
    if (!course) throw new NotFoundException();
    assertSectionPricingUnlocked(course.isPublished, null, price);
    const sectionPricing = normalizeSectionPricing(course.isFree, price);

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
        ...(sectionPricing.isFree !== undefined && {
          isFree: sectionPricing.isFree,
        }),
        price:
          sectionPricing.price == null ? null : sectionPricing.price.toString(),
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

  async findStudentsForSection(
    sectionId: number,
    session: UserSession,
    params: SectionsQueryParams,
  ) {
    await this.courseOwnershipService.assertSectionOwnership(sectionId, session);
    const { search, page = 1, limit = 10 } = params;
    const offset = (page - 1) * limit;

    const conditions: SQL[] = [
      eq(schema.sectionEnrollments.sectionId, sectionId),
      inArray(schema.sectionEnrollments.status, [...ACCESS_STATUSES]),
    ];
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        sql`(${schema.user.name} ILIKE ${pattern} OR ${schema.user.email} ILIKE ${pattern})`,
      );
    }

    const rows = await this.database
      .select({
        id: schema.user.id,
        name: schema.user.name,
        email: schema.user.email,
        image: schema.user.image,
        status: schema.sectionEnrollments.status,
        enrolledAt: schema.sectionEnrollments.enrolledAt,
      })
      .from(schema.sectionEnrollments)
      .innerJoin(
        schema.user,
        eq(schema.sectionEnrollments.studentId, schema.user.id),
      )
      .where(and(...conditions))
      .orderBy(desc(schema.sectionEnrollments.enrolledAt))
      .limit(limit + 1)
      .offset(offset);

    return paginate(rows, limit, page);
  }

  async findAllForEnrolledStudent(courseId: number, session: UserSession) {
    const userId = session.user.id;
    const enrolled = await this.studentAccess.isEnrolled(courseId, userId);
    if (!enrolled) {
      throw new ForbiddenException(
        'You must be enrolled in this course to view its content',
      );
    }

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

    const sectionIds = sections.map((s) => s.id);

    const fullAccess = await this.studentAccess.hasFullCourseAccess(
      courseId,
      userId,
    );
    let unlockedSectionIds = new Set<number>();
    if (!fullAccess) {
      const sectionEnrollments = await this.database
        .select({ sectionId: schema.sectionEnrollments.sectionId })
        .from(schema.sectionEnrollments)
        .where(
          and(
            eq(schema.sectionEnrollments.studentId, userId),
            inArray(schema.sectionEnrollments.sectionId, sectionIds),
            inArray(schema.sectionEnrollments.status, [...ACCESS_STATUSES]),
          ),
        );
      unlockedSectionIds = new Set(sectionEnrollments.map((e) => e.sectionId));
    }

    const isUnlocked = (section: (typeof sections)[number]) =>
      section.isFree || fullAccess || unlockedSectionIds.has(section.id);

    const [resources, quizRows, questionRows, sessionRows] = await Promise.all([
      this.resourcesService.findSectionScoped(sectionIds),
      this.database.query.quizzes.findMany({
        where: and(
          inArray(schema.quizzes.sectionId, sectionIds),
          eq(schema.quizzes.isPublished, true),
        ),
        columns: {
          id: true,
          sectionId: true,
          title: true,
          description: true,
          passingScore: true,
          order: true,
        },
        with: { questions: { columns: { id: true } } },
        orderBy: asc(schema.quizzes.order),
      }),
      this.database.query.courseQuestions.findMany({
        where: inArray(schema.courseQuestions.sectionId, sectionIds),
        columns: {
          id: true,
          sectionId: true,
          title: true,
          isResolved: true,
          createdAt: true,
        },
        with: {
          author: { columns: { id: true, name: true } },
          answers: { columns: { id: true } },
        },
        orderBy: [
          asc(schema.courseQuestions.isResolved),
          desc(schema.courseQuestions.createdAt),
        ],
      }),
      this.database.query.classSessions.findMany({
        where: inArray(schema.classSessions.sectionId, sectionIds),
        columns: {
          id: true,
          sectionId: true,
          title: true,
          scheduledAt: true,
          durationMinutes: true,
          meetingUrl: true,
        },
        orderBy: asc(schema.classSessions.scheduledAt),
      }),
    ]);

    const groupBySection = <T extends { sectionId: number | null }>(
      rows: T[],
    ) => {
      const map = new Map<number, T[]>();
      for (const row of rows) {
        if (row.sectionId == null) continue;
        const list = map.get(row.sectionId) ?? [];
        list.push(row);
        map.set(row.sectionId, list);
      }
      return map;
    };

    const resourcesBySection = groupBySection(resources);
    const quizzesBySection = groupBySection(quizRows);
    const questionsBySection = groupBySection(questionRows);
    const sessionsBySection = groupBySection(sessionRows);

    return sections.map((section) => {
      const unlocked = isUnlocked(section);
      return {
        ...section,
        isUnlocked: unlocked,
        lessonsCount: section.lessons.length,
        totalDurationSeconds: section.lessons.reduce(
          (sum, lesson) => sum + (lesson.videoDuration ?? 0),
          0,
        ),
        lessons: section.lessons.map((lesson) =>
          unlocked || lesson.isFreePreview
            ? lesson
            : { ...lesson, videoUrl: null, content: null },
        ),
        resources: (resourcesBySection.get(section.id) ?? []).map((r) => ({
          id: r.id,
          scope: r.scope,
          type: r.type,
          title: r.title,
          description: r.description,
          metadata: r.metadata,
          order: r.order,
          isFree: r.isFree,
          url: unlocked ? r.url : null,
          files: unlocked ? r.files : [],
        })),
        quizzes: unlocked
          ? (quizzesBySection.get(section.id) ?? []).map((q) => ({
              id: q.id,
              title: q.title,
              description: q.description,
              passingScore: q.passingScore,
              order: q.order,
              questionCount: q.questions.length,
            }))
          : [],
        questions: (questionsBySection.get(section.id) ?? []).map((q) => ({
          id: q.id,
          title: q.title,
          isResolved: q.isResolved,
          answerCount: q.answers.length,
          author: q.author,
          createdAt: q.createdAt,
        })),
        sessions: unlocked
          ? (sessionsBySection.get(section.id) ?? []).map((s) => ({
              id: s.id,
              title: s.title,
              scheduledAt: s.scheduledAt,
              durationMinutes: s.durationMinutes,
              meetingUrl: s.meetingUrl,
            }))
          : [],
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
    await this.courseOwnershipService.assertCourseOwnership(courseId, session);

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
    await this.courseOwnershipService.assertCourseOwnership(courseId, session);

    const { title, price, ...rest } = updateSectionDto;

    const course = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, courseId),
      columns: { isFree: true, isPublished: true },
    });
    if (!course) throw new NotFoundException();

    let sectionPricing: { isFree?: boolean; price: number | null } | undefined;
    if (price !== undefined || course.isFree) {
      const existingSection = await this.database.query.sections.findFirst({
        where: and(
          eq(schema.sections.id, sectionId),
          eq(schema.sections.courseId, courseId),
        ),
        columns: { price: true },
      });
      if (!existingSection) throw new NotFoundException();

      assertSectionPricingUnlocked(
        course.isPublished,
        existingSection.price,
        price,
      );
      sectionPricing = normalizeSectionPricing(course.isFree, price);
    }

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
      ...(sectionPricing && {
        ...(sectionPricing.isFree !== undefined && {
          isFree: sectionPricing.isFree,
        }),
        price:
          sectionPricing.price == null ? null : sectionPricing.price.toString(),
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
    await this.courseOwnershipService.assertCourseOwnership(courseId, session);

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
    await this.courseOwnershipService.assertCourseOwnership(courseId, session);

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
