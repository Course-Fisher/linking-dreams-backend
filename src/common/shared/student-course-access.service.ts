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

  async getAccessibleSectionIds(
    courseId: number,
    studentId: string,
  ): Promise<number[]> {
    const [sections, fullAccess] = await Promise.all([
      this.database.query.sections.findMany({
        columns: { id: true, isFree: true },
        where: eq(schema.sections.courseId, courseId),
      }),
      this.hasFullCourseAccess(courseId, studentId),
    ]);

    if (fullAccess) return sections.map((s) => s.id);

    const purchased = await this.database
      .select({ sectionId: schema.sectionEnrollments.sectionId })
      .from(schema.sectionEnrollments)
      .where(
        and(
          eq(schema.sectionEnrollments.studentId, studentId),
          eq(schema.sectionEnrollments.courseId, courseId),
          inArray(schema.sectionEnrollments.status, [...ACCESS_STATUSES]),
        ),
      );

    return [
      ...new Set([
        ...sections.filter((s) => s.isFree).map((s) => s.id),
        ...purchased.map((p) => p.sectionId),
      ]),
    ];
  }

  async getSectionAudienceStudentIds(
    sectionId: number,
    courseId: number,
  ): Promise<string[]> {
    const [section, fullAccess, sectionRows] = await Promise.all([
      this.database.query.sections.findFirst({
        columns: { isFree: true },
        where: eq(schema.sections.id, sectionId),
      }),
      this.database
        .select({ studentId: schema.enrollments.studentId })
        .from(schema.enrollments)
        .where(
          and(
            eq(schema.enrollments.courseId, courseId),
            eq(schema.enrollments.accessType, 'full'),
            inArray(schema.enrollments.status, [...ACCESS_STATUSES]),
          ),
        ),
      this.database
        .select({ studentId: schema.sectionEnrollments.studentId })
        .from(schema.sectionEnrollments)
        .where(
          and(
            eq(schema.sectionEnrollments.sectionId, sectionId),
            inArray(schema.sectionEnrollments.status, [...ACCESS_STATUSES]),
          ),
        ),
    ]);

    const ids = new Set<string>([
      ...fullAccess.map((r) => r.studentId),
      ...sectionRows.map((r) => r.studentId),
    ]);

    if (section?.isFree) {
      const all = await this.database
        .select({ studentId: schema.enrollments.studentId })
        .from(schema.enrollments)
        .where(
          and(
            eq(schema.enrollments.courseId, courseId),
            inArray(schema.enrollments.status, [...ACCESS_STATUSES]),
          ),
        );
      for (const r of all) ids.add(r.studentId);
    }

    return [...ids];
  }

  async getEnrolledStudentIds(
    courseId: number,
    studentIds: string[],
  ): Promise<Set<string>> {
    if (studentIds.length === 0) return new Set();
    const rows = await this.database
      .select({ studentId: schema.enrollments.studentId })
      .from(schema.enrollments)
      .where(
        and(
          eq(schema.enrollments.courseId, courseId),
          inArray(schema.enrollments.studentId, studentIds),
          inArray(schema.enrollments.status, [...ACCESS_STATUSES]),
        ),
      );
    return new Set(rows.map((r) => r.studentId));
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
