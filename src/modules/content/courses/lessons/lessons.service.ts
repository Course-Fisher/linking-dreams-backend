import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, count, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import slugify from 'slugify';
import { UserSession } from '@thallesp/nestjs-better-auth';

import { DATABASE_CONNECTION } from '../../../../common/database/database-connection';
import { schema } from '../../../../common/database/schema';
import { paginate } from '../../../../common/utils/pagination.util';
import { CourseOwnershipService } from '../../../../common/shared/course-ownership.service';
import { CreateLessonDto } from './dto/create-lesson.dto';
import { UpdateLessonDto } from './dto/update-lesson.dto';

interface LessonsQueryParams {
  search?: string;
  page?: number;
  limit?: number;
}

@Injectable()
export class LessonsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnershipService: CourseOwnershipService,
  ) {}

  async create(
    sectionId: number,
    createLessonDto: CreateLessonDto,
    session: UserSession,
  ) {
    await this.courseOwnershipService.validateSectionOwnership(
      sectionId,
      session,
    );

    const sectionExists = await this.database.query.sections.findFirst({
      where: eq(schema.sections.id, sectionId),
    });
    if (!sectionExists) {
      throw new NotFoundException();
    }

    const {
      title,
      slug,
      type,
      description,
      videoUrl,
      videoDuration,
      content,
      isFreePreview,
      isPublished,
    } = createLessonDto;
    const finalSlug = slug
      ? slugify(slug, { lower: true })
      : slugify(title, { lower: true });

    const [{ count: maxOrder }] = await this.database
      .select({ count: count(schema.lessons.order) })
      .from(schema.lessons)
      .where(eq(schema.lessons.sectionId, sectionId))
      .limit(1);

    const [newLesson] = await this.database
      .insert(schema.lessons)
      .values({
        sectionId,
        title,
        slug: finalSlug,
        type,
        description,
        videoUrl: videoUrl ?? null,
        videoDuration: videoDuration ?? null,
        content: content ?? null,
        order: maxOrder + 1,
        isFreePreview: isFreePreview ?? false,
        isPublished: isPublished ?? false,
      })
      .returning();

    return newLesson;
  }

  async findAllBySection(sectionId: number, params: LessonsQueryParams) {
    const { search, page = 1, limit = 10 } = params;

    const offset = (page - 1) * limit;

    const conditions: (SQL | undefined)[] = [
      eq(schema.lessons.sectionId, sectionId),
    ];
    if (search)
      conditions.push(sql`${schema.lessons.title} ILIKE ${'%' + search + '%'}`);
    const whereCondition = and(...conditions);

    const lessons = await this.database.query.lessons.findMany({
      where: whereCondition,
      orderBy: asc(schema.lessons.order),
      limit: limit + 1,
      offset,
    });

    return paginate(lessons, limit, page);
  }

  async findOneForStudent(
    lessonId: number,
    sectionId: number,
    session: UserSession,
  ) {
    const lesson = await this.database.query.lessons.findFirst({
      where: and(
        eq(schema.lessons.id, lessonId),
        eq(schema.lessons.sectionId, sectionId),
        eq(schema.lessons.isPublished, true),
      ),
      with: {
        section: { columns: { isFree: true, courseId: true } },
      },
    });

    if (!lesson) {
      throw new NotFoundException();
    }

    const { section, ...lessonData } = lesson;
    const hasFreeAccess = lessonData.isFreePreview || section.isFree;

    if (!hasFreeAccess) {
      const enrollment = await this.database.query.enrollments.findFirst({
        where: and(
          eq(schema.enrollments.studentId, session.user.id),
          eq(schema.enrollments.courseId, section.courseId),
          inArray(schema.enrollments.status, ['active', 'completed']),
        ),
      });

      const sectionEnrollment = enrollment
        ? null
        : await this.database.query.sectionEnrollments.findFirst({
            where: and(
              eq(schema.sectionEnrollments.studentId, session.user.id),
              eq(schema.sectionEnrollments.sectionId, sectionId),
              inArray(schema.sectionEnrollments.status, [
                'active',
                'completed',
              ]),
            ),
          });

      if (!enrollment && !sectionEnrollment) {
        throw new ForbiddenException(
          'You must be enrolled in this course to access this lesson',
        );
      }
    }

    return lessonData;
  }

  async findOneForInstructor(
    lessonId: number,
    sectionId: number,
    session: UserSession,
  ) {
    await this.courseOwnershipService.validateSectionOwnership(
      sectionId,
      session,
    );

    const lesson = await this.database.query.lessons.findFirst({
      where: and(
        eq(schema.lessons.id, lessonId),
        eq(schema.lessons.sectionId, sectionId),
      ),
    });

    if (!lesson) {
      throw new NotFoundException();
    }

    return lesson;
  }

  async findOneForAdmin(lessonId: number, sectionId: number) {
    const lesson = await this.database.query.lessons.findFirst({
      where: and(
        eq(schema.lessons.id, lessonId),
        eq(schema.lessons.sectionId, sectionId),
      ),
    });

    if (!lesson) {
      throw new NotFoundException();
    }

    return lesson;
  }

  async update(
    lessonId: number,
    sectionId: number,
    updateLessonDto: UpdateLessonDto,
    session: UserSession,
  ) {
    await this.courseOwnershipService.validateSectionOwnership(
      sectionId,
      session,
    );

    const { title, slug, ...rest } = updateLessonDto;

    let newSlug: string | undefined;
    if (slug) {
      newSlug = slugify(slug, { lower: true });
    } else if (title) {
      newSlug = slugify(title, { lower: true });
    }

    const payload: Partial<typeof schema.lessons.$inferInsert> = {
      ...rest,
      ...(title && { title }),
      ...(newSlug && { slug: newSlug }),
    };

    const [updatedLesson] = await this.database
      .update(schema.lessons)
      .set(payload)
      .where(
        and(
          eq(schema.lessons.id, lessonId),
          eq(schema.lessons.sectionId, sectionId),
        ),
      )
      .returning();

    if (!updatedLesson) {
      throw new NotFoundException();
    }

    return updatedLesson;
  }

  async remove(lessonId: number, sectionId: number, session: UserSession) {
    await this.courseOwnershipService.validateSectionOwnership(
      sectionId,
      session,
    );

    const [deletedLesson] = await this.database
      .delete(schema.lessons)
      .where(
        and(
          eq(schema.lessons.id, lessonId),
          eq(schema.lessons.sectionId, sectionId),
        ),
      )
      .returning();

    if (!deletedLesson) {
      throw new NotFoundException();
    }

    return { success: true };
  }

  async reorder(
    sectionId: number,
    orders: { id: number; order: number }[],
    session: UserSession,
  ) {
    await this.courseOwnershipService.validateSectionOwnership(
      sectionId,
      session,
    );

    const caseExpr = sql`CASE ${sql.join(
      orders.map(
        ({ id, order }) => sql`WHEN ${schema.lessons.id} = ${id} THEN ${order}`,
      ),
      sql` `,
    )} END`;

    await this.database
      .update(schema.lessons)
      .set({ order: caseExpr })
      .where(
        and(
          inArray(
            schema.lessons.id,
            orders.map((o) => o.id),
          ),
          eq(schema.lessons.sectionId, sectionId),
        ),
      );

    return { success: true };
  }
}
