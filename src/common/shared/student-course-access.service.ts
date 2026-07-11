import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';

export const ACCESS_STATUSES = ['active', 'completed'] as const;

@Injectable()
export class StudentCourseAccessService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  async hasFullCourseAccess(
    courseId: number,
    studentId: string,
  ): Promise<boolean> {
    const enrollment = await this.database.query.enrollments.findFirst({
      columns: { id: true },
      where: and(
        eq(schema.enrollments.studentId, studentId),
        eq(schema.enrollments.courseId, courseId),
        eq(schema.enrollments.accessType, 'full'),
        inArray(schema.enrollments.status, [...ACCESS_STATUSES]),
      ),
    });
    return Boolean(enrollment);
  }

  async isEnrolled(courseId: number, studentId: string): Promise<boolean> {
    const enrollment = await this.database.query.enrollments.findFirst({
      columns: { id: true },
      where: and(
        eq(schema.enrollments.studentId, studentId),
        eq(schema.enrollments.courseId, courseId),
        inArray(schema.enrollments.status, [...ACCESS_STATUSES]),
      ),
    });
    return Boolean(enrollment);
  }

  async hasSectionAccess(
    sectionId: number,
    courseId: number,
    studentId: string,
  ): Promise<boolean> {
    const section = await this.database.query.sections.findFirst({
      columns: { isFree: true },
      where: eq(schema.sections.id, sectionId),
    });
    if (section?.isFree) return true;

    if (await this.hasFullCourseAccess(courseId, studentId)) return true;

    const sectionEnrollment =
      await this.database.query.sectionEnrollments.findFirst({
        columns: { id: true },
        where: and(
          eq(schema.sectionEnrollments.studentId, studentId),
          eq(schema.sectionEnrollments.sectionId, sectionId),
          inArray(schema.sectionEnrollments.status, [...ACCESS_STATUSES]),
        ),
      });
    return Boolean(sectionEnrollment);
  }

  async hasLessonAccess(
    lessonId: number,
    courseId: number,
    studentId: string,
  ): Promise<boolean> {
    const lesson = await this.database.query.lessons.findFirst({
      columns: { sectionId: true },
      where: eq(schema.lessons.id, lessonId),
    });
    if (!lesson) return false;
    return this.hasSectionAccess(lesson.sectionId, courseId, studentId);
  }
}
