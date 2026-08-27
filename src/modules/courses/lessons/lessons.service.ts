import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, count, eq, inArray, ne, sql, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import slugify from 'slugify';
import { UserSession } from '@thallesp/nestjs-better-auth';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { paginate } from '@utils/pagination.util';
import { AuthorizationService } from '@shared/authorization.service';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { StudentCourseAccessService } from '@shared/student-course-access.service';
import { ResourcesService } from '../resources/resources.service';
import { AssignmentsService } from '../assignments/assignments.service';
import { AnnouncementsService } from '../announcements/announcements.service';
import { CreateLessonDto } from './dto/create-lesson.dto';
import { UpdateLessonDto } from './dto/update-lesson.dto';

interface LessonsQueryParams {
  search?: string;
  page?: number;
  limit?: number;
  publishedOnly?: boolean;
}

@Injectable()
export class LessonsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnershipService: CourseOwnershipService,
    private readonly studentAccess: StudentCourseAccessService,
    private readonly resourcesService: ResourcesService,
    private readonly assignmentsService: AssignmentsService,
    private readonly announcementsService: AnnouncementsService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  async create(
    sectionId: number,
    createLessonDto: CreateLessonDto,
    session: UserSession,
  ) {
    await this.courseOwnershipService.assertSectionOwnership(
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

    const existingLesson = await this.database.query.lessons.findFirst({
      where: and(
        eq(schema.lessons.sectionId, sectionId),
        eq(schema.lessons.slug, finalSlug),
      ),
      columns: { id: true },
    });
    if (existingLesson) {
      throw new ConflictException(
        `A lesson called "${title}" already exists in this section`,
      );
    }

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
        type: type ?? 'video',
        description,
        videoUrl: videoUrl ?? null,
        videoDuration: videoDuration ?? null,
        content: content ?? null,
        order: maxOrder + 1,
        isFreePreview: isFreePreview ?? false,
        isPublished: isPublished ?? false,
        createdBy: session.user.id,
        isAdminCreated: this.authorizationService.isAdmin(session),
      })
      .returning();

    return newLesson;
  }

  async findAllBySectionForStaff(
    sectionId: number,
    params: LessonsQueryParams,
  ) {
    const { search, page = 1, limit = 10, publishedOnly = false } = params;

    const offset = (page - 1) * limit;

    const conditions: (SQL | undefined)[] = [
      eq(schema.lessons.sectionId, sectionId),
    ];
    if (publishedOnly) conditions.push(eq(schema.lessons.isPublished, true));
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

  async findOneForInstructor(
    lessonId: number,
    sectionId: number,
    session: UserSession,
  ) {
    await this.courseOwnershipService.assertSectionOwnership(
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

  async findOneForEnrolledStudent(lessonId: number, session: UserSession) {
    const userId = session.user.id;

    const lesson = await this.database.query.lessons.findFirst({
      where: and(
        eq(schema.lessons.id, lessonId),
        eq(schema.lessons.isPublished, true),
      ),
      with: {
        section: {
          columns: { courseId: true, isPublished: true },
        },
      },
    });
    if (!lesson || !lesson.section.isPublished) {
      throw new NotFoundException('Lesson not found');
    }
    const courseId = lesson.section.courseId;

    const enrolled = await this.studentAccess.isEnrolled(courseId, userId);
    if (!enrolled) {
      throw new ForbiddenException(
        'You must be enrolled in this course to view this lesson',
      );
    }

    const hasAccess = await this.studentAccess.hasLessonAccess(
      lessonId,
      courseId,
      userId,
    );
    const unlocked = hasAccess || lesson.isFreePreview;

    const [resources, assignments, announcements] = await Promise.all([
      this.resourcesService.findByLessonsForStudent([lessonId], userId),
      this.assignmentsService.findByLessonsForStudent([lessonId], userId),
      this.announcementsService.findByLessonsForStudent([lessonId], userId),
    ]);

    const { createdBy, section, ...lessonFields } = lesson;

    return {
      ...(unlocked
        ? lessonFields
        : { ...lessonFields, videoUrl: null, content: null }),
      resources: resources.map((r) => ({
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
      assignments: assignments.map((a) => ({
        id: a.id,
        title: a.title,
        description: a.description,
        dueAt: a.dueAt,
        maxScore: a.maxScore,
        metadata: a.metadata,
        order: a.order,
        files: unlocked ? a.files : [],
      })),
      announcements,
    };
  }

  async update(
    lessonId: number,
    sectionId: number,
    updateLessonDto: UpdateLessonDto,
    session: UserSession,
  ) {
    await this.courseOwnershipService.assertSectionOwnership(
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

    if (newSlug) {
      const conflict = await this.database.query.lessons.findFirst({
        where: and(
          eq(schema.lessons.sectionId, sectionId),
          eq(schema.lessons.slug, newSlug),
          ne(schema.lessons.id, lessonId),
        ),
        columns: { id: true },
      });
      if (conflict) {
        throw new ConflictException(
          `A lesson called "${title ?? newSlug}" already exists in this section`,
        );
      }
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
    await this.courseOwnershipService.assertSectionOwnership(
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
    await this.courseOwnershipService.assertSectionOwnership(
      sectionId,
      session,
    );

    const caseExpr = sql`(CASE ${sql.join(
      orders.map(
        ({ id, order }) => sql`WHEN ${schema.lessons.id} = ${id} THEN ${order}`,
      ),
      sql` `,
    )} END)::integer`;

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
