import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, eq, inArray, ne, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import {
  ACCESS_STATUSES,
  StudentCourseAccessService,
} from '@shared/student-course-access.service';
import { UpdateProgressDto } from './dto/update-progress.dto';

@Injectable()
export class ProgressService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly eventEmitter: EventEmitter2,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly studentAccess: StudentCourseAccessService,
  ) {}

  async recordProgress(
    lessonId: number,
    dto: UpdateProgressDto,
    session: UserSession,
  ) {
    const lesson = await this.database.query.lessons.findFirst({
      where: eq(schema.lessons.id, lessonId),
      columns: { id: true, sectionId: true, isFreePreview: true },
      with: {
        section: {
          columns: { courseId: true },
          with: {
            course: { columns: { id: true, teacherId: true, title: true } },
          },
        },
      },
    });

    if (!lesson) throw new NotFoundException('Lesson not found');

    const course = lesson.section.course;

    const canAccess =
      lesson.isFreePreview ||
      (await this.studentAccess.hasSectionAccess(
        lesson.sectionId,
        course.id,
        session.user.id,
      ));
    if (!canAccess) {
      throw new ForbiddenException('You must be enrolled in this course');
    }

    const now = new Date();
    const completing = dto.isCompleted === true;

    const [progress] = await this.database
      .insert(schema.lessonProgress)
      .values({
        studentId: session.user.id,
        lessonId,
        watchedSeconds: dto.watchedSeconds ?? 0,
        isCompleted: completing,
        lastWatchedAt: now,
        completedAt: completing ? now : null,
      })
      .onConflictDoUpdate({
        target: [
          schema.lessonProgress.studentId,
          schema.lessonProgress.lessonId,
        ],
        set: {
          ...(dto.watchedSeconds !== undefined
            ? { watchedSeconds: dto.watchedSeconds }
            : {}),
          ...(dto.isCompleted !== undefined
            ? {
                isCompleted: dto.isCompleted,
                completedAt: dto.isCompleted ? now : null,
              }
            : {}),
          lastWatchedAt: now,
        },
      })
      .returning();

    let courseCompleted = false;
    if (completing) {
      const fullEnrollment = await this.database.query.enrollments.findFirst({
        columns: { id: true, status: true },
        where: and(
          eq(schema.enrollments.studentId, session.user.id),
          eq(schema.enrollments.courseId, course.id),
          eq(schema.enrollments.accessType, 'full'),
          inArray(schema.enrollments.status, [...ACCESS_STATUSES]),
        ),
      });
      if (fullEnrollment) {
        courseCompleted =
          fullEnrollment.status === 'completed'
            ? true
            : await this.maybeCompleteCourse(
                course.id,
                fullEnrollment.id,
                session.user.id,
              );
      }
    }

    return { progress, courseCompleted };
  }

  async checkAndCompleteCourseIfEligible(
    courseId: number,
    studentId: string,
  ): Promise<boolean> {
    const enrollment = await this.database.query.enrollments.findFirst({
      where: and(
        eq(schema.enrollments.studentId, studentId),
        eq(schema.enrollments.courseId, courseId),
        eq(schema.enrollments.accessType, 'full'),
      ),
      columns: { id: true, status: true },
    });

    if (!enrollment || enrollment.status !== 'active') return false;

    return this.maybeCompleteCourse(courseId, enrollment.id, studentId);
  }

  async getCourseProgress(courseId: number, session: UserSession) {
    await this.requireEnrollment(courseId, session.user.id);

    const lessons = await this.publishedLessonIds(courseId);
    const lessonIds = lessons.map((l) => l.id);

    const progressRows = lessonIds.length
      ? await this.database
          .select({
            lessonId: schema.lessonProgress.lessonId,
            isCompleted: schema.lessonProgress.isCompleted,
            watchedSeconds: schema.lessonProgress.watchedSeconds,
            lastWatchedAt: schema.lessonProgress.lastWatchedAt,
          })
          .from(schema.lessonProgress)
          .where(
            and(
              eq(schema.lessonProgress.studentId, session.user.id),
              inArray(schema.lessonProgress.lessonId, lessonIds),
            ),
          )
      : [];

    const completedCount = progressRows.filter((p) => p.isCompleted).length;
    const totalLessons = lessonIds.length;
    const progressPercent =
      totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;

    return {
      courseId,
      totalLessons,
      completedLessons: completedCount,
      progressPercent,
      lessons: progressRows,
    };
  }

  async getProgressSummaryForCourses(
    courseIds: number[],
    studentId: string,
  ): Promise<
    Map<
      number,
      {
        totalLessons: number;
        completedLessons: number;
        progressPercent: number;
      }
    >
  > {
    const summary = new Map<
      number,
      {
        totalLessons: number;
        completedLessons: number;
        progressPercent: number;
      }
    >();
    if (courseIds.length === 0) return summary;

    const [totalsRows, completedRows] = await Promise.all([
      this.database
        .select({
          courseId: schema.sections.courseId,
          total: sql<number>`count(*)::int`,
        })
        .from(schema.lessons)
        .innerJoin(
          schema.sections,
          eq(schema.lessons.sectionId, schema.sections.id),
        )
        .where(
          and(
            inArray(schema.sections.courseId, courseIds),
            eq(schema.lessons.isPublished, true),
          ),
        )
        .groupBy(schema.sections.courseId),
      this.database
        .select({
          courseId: schema.sections.courseId,
          completed: sql<number>`count(*)::int`,
        })
        .from(schema.lessonProgress)
        .innerJoin(
          schema.lessons,
          eq(schema.lessonProgress.lessonId, schema.lessons.id),
        )
        .innerJoin(
          schema.sections,
          eq(schema.lessons.sectionId, schema.sections.id),
        )
        .where(
          and(
            eq(schema.lessonProgress.studentId, studentId),
            eq(schema.lessonProgress.isCompleted, true),
            inArray(schema.sections.courseId, courseIds),
          ),
        )
        .groupBy(schema.sections.courseId),
    ]);

    const totalsByCourse = new Map(
      totalsRows.map((r) => [r.courseId, r.total]),
    );
    const completedByCourse = new Map(
      completedRows.map((r) => [r.courseId, r.completed]),
    );

    for (const courseId of courseIds) {
      const totalLessons = totalsByCourse.get(courseId) ?? 0;
      const completedLessons = completedByCourse.get(courseId) ?? 0;
      const progressPercent =
        totalLessons > 0
          ? Math.round((completedLessons / totalLessons) * 100)
          : 0;
      summary.set(courseId, {
        totalLessons,
        completedLessons,
        progressPercent,
      });
    }

    return summary;
  }

  async getCourseProgressOverview(courseId: number, session: UserSession) {
    const canManage = await this.courseOwnership.validateCourseOwnership(
      courseId,
      session,
    );
    if (!canManage) {
      throw new ForbiddenException('You do not manage this course');
    }

    const lessons = await this.publishedLessonIds(courseId);
    const totalLessons = lessons.length;
    const lessonIds = lessons.map((l) => l.id);

    const enrollments = await this.database.query.enrollments.findMany({
      where: and(
        eq(schema.enrollments.courseId, courseId),
        ne(schema.enrollments.accessType, 'free'),
        ne(schema.enrollments.status, 'cancelled'),
      ),
      columns: {
        id: true,
        studentId: true,
        status: true,
        enrolledAt: true,
        completedAt: true,
      },
      with: {
        student: {
          columns: { id: true, name: true, email: true, image: true },
        },
      },
    });

    const counts = lessonIds.length
      ? await this.database
          .select({
            studentId: schema.lessonProgress.studentId,
            completedLessons: sql<number>`count(*)::int`,
            lastActivityAt: sql<Date | null>`max(${schema.lessonProgress.lastWatchedAt})`,
          })
          .from(schema.lessonProgress)
          .where(
            and(
              eq(schema.lessonProgress.isCompleted, true),
              inArray(schema.lessonProgress.lessonId, lessonIds),
            ),
          )
          .groupBy(schema.lessonProgress.studentId)
      : [];

    const byStudent = new Map(counts.map((c) => [c.studentId, c]));

    const students = enrollments.map((enrollment) => {
      const stats = byStudent.get(enrollment.studentId);
      const completedLessons = stats?.completedLessons ?? 0;
      const progressPercent =
        totalLessons > 0
          ? Math.round((completedLessons / totalLessons) * 100)
          : 0;

      return {
        enrollmentId: enrollment.id,
        student: enrollment.student,
        status: enrollment.status,
        enrolledAt: enrollment.enrolledAt,
        completedAt: enrollment.completedAt,
        totalLessons,
        completedLessons,
        progressPercent,
        lastActivityAt: stats?.lastActivityAt ?? null,
      };
    });

    return {
      courseId,
      totalLessons,
      totalStudents: students.length,
      students,
    };
  }

  private async maybeCompleteCourse(
    courseId: number,
    enrollmentId: number,
    studentId: string,
  ): Promise<boolean> {
    const lessons = await this.publishedLessonIds(courseId);
    if (lessons.length === 0) return false;
    const lessonIds = lessons.map((l) => l.id);

    const completed = await this.database
      .select({ lessonId: schema.lessonProgress.lessonId })
      .from(schema.lessonProgress)
      .where(
        and(
          eq(schema.lessonProgress.studentId, studentId),
          eq(schema.lessonProgress.isCompleted, true),
          inArray(schema.lessonProgress.lessonId, lessonIds),
        ),
      );

    if (completed.length < lessonIds.length) return false;
    if (!(await this.allQuizzesPassed(courseId, studentId))) return false;

    const course = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, courseId),
      columns: { teacherId: true, title: true },
    });

    await this.database
      .update(schema.enrollments)
      .set({ status: 'completed', completedAt: new Date() })
      .where(eq(schema.enrollments.id, enrollmentId));

    this.eventEmitter.emit('course.completed', {
      enrollmentId,
      studentId,
      teacherId: course?.teacherId ?? null,
      courseTitle: course?.title ?? 'your course',
      courseId,
    });

    return true;
  }

  private async allQuizzesPassed(
    courseId: number,
    studentId: string,
  ): Promise<boolean> {
    const quizzes = await this.database
      .select({ id: schema.quizzes.id })
      .from(schema.quizzes)
      .where(
        and(
          eq(schema.quizzes.courseId, courseId),
          eq(schema.quizzes.isPublished, true),
        ),
      );

    if (quizzes.length === 0) return true;
    const quizIds = quizzes.map((q) => q.id);

    const passedAttempts = await this.database
      .selectDistinct({ quizId: schema.quizAttempts.quizId })
      .from(schema.quizAttempts)
      .where(
        and(
          eq(schema.quizAttempts.studentId, studentId),
          eq(schema.quizAttempts.passed, true),
          inArray(schema.quizAttempts.quizId, quizIds),
        ),
      );

    return passedAttempts.length >= quizIds.length;
  }

  private async publishedLessonIds(courseId: number) {
    return this.database
      .select({ id: schema.lessons.id })
      .from(schema.lessons)
      .innerJoin(
        schema.sections,
        eq(schema.lessons.sectionId, schema.sections.id),
      )
      .where(
        and(
          eq(schema.sections.courseId, courseId),
          eq(schema.lessons.isPublished, true),
        ),
      );
  }

  private async requireEnrollment(courseId: number, studentId: string) {
    const enrollment = await this.database.query.enrollments.findFirst({
      where: and(
        eq(schema.enrollments.studentId, studentId),
        eq(schema.enrollments.courseId, courseId),
      ),
      columns: { id: true, status: true },
    });

    if (
      !enrollment ||
      enrollment.status === 'cancelled' ||
      enrollment.status === 'refunded'
    ) {
      throw new ForbiddenException('You must be enrolled in this course');
    }

    return enrollment;
  }
}
