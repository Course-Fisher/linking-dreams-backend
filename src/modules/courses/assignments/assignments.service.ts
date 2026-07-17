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
import { CreateAssignmentDto } from './dto/create-assignment.dto';
import { UpdateAssignmentDto } from './dto/update-assignment.dto';

@Injectable()
export class AssignmentsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnershipService: CourseOwnershipService,
    private readonly studentAccess: StudentCourseAccessService,
    private readonly documentsService: DocumentsService,
  ) {}

  private async withDocuments<T extends { id: number }>(assignment: T) {
    const doc = await this.documentsService.findByOwner(
      'assignment',
      assignment.id,
    );
    return { ...assignment, files: doc?.files ?? [] };
  }

  private async withDocumentsMany<T extends { id: number }>(
    assignments: T[],
  ) {
    if (assignments.length === 0) return [];
    const docs = await this.documentsService.findByOwners(
      'assignment',
      assignments.map((a) => a.id),
    );
    const filesByOwner = new Map(
      docs.map((d) => [d.ownerId, d.files] as const),
    );
    return assignments.map((a) => ({
      ...a,
      files: filesByOwner.get(a.id) ?? [],
    }));
  }

  private recipientExists(studentId: string): SQL {
    return sql`EXISTS (SELECT 1 FROM ${schema.assignmentRecipients} WHERE ${schema.assignmentRecipients.assignmentId} = ${schema.assignments.id} AND ${schema.assignmentRecipients.studentId} = ${studentId})`;
  }

  private targetStudentIds(dto: {
    studentIds?: string[];
    studentId?: string;
  }): string[] {
    if (dto.studentIds?.length) return [...new Set(dto.studentIds)];
    return dto.studentId ? [dto.studentId] : [];
  }

  private async setAssignmentRecipients(
    courseId: number,
    assignmentId: number,
    studentIds: string[],
  ) {
    const enrolled = await this.studentAccess.getEnrolledStudentIds(
      courseId,
      studentIds,
    );
    const notEnrolled = studentIds.filter((id) => !enrolled.has(id));
    if (notEnrolled.length) {
      throw new ForbiddenException(
        'One or more target students are not enrolled in this course',
      );
    }
    await this.database
      .delete(schema.assignmentRecipients)
      .where(eq(schema.assignmentRecipients.assignmentId, assignmentId));
    if (studentIds.length) {
      await this.database
        .insert(schema.assignmentRecipients)
        .values(studentIds.map((studentId) => ({ assignmentId, studentId })));
    }
  }

  private async withRecipientsMany<T extends { id: number }>(
    rows: T[],
  ): Promise<(T & { recipientIds: string[] })[]> {
    if (rows.length === 0) return [];
    const recs = await this.database
      .select({
        assignmentId: schema.assignmentRecipients.assignmentId,
        studentId: schema.assignmentRecipients.studentId,
      })
      .from(schema.assignmentRecipients)
      .where(
        inArray(
          schema.assignmentRecipients.assignmentId,
          rows.map((r) => r.id),
        ),
      );
    const byAssignment = new Map<number, string[]>();
    for (const rec of recs) {
      const list = byAssignment.get(rec.assignmentId);
      if (list) list.push(rec.studentId);
      else byAssignment.set(rec.assignmentId, [rec.studentId]);
    }
    return rows.map((r) => ({
      ...r,
      recipientIds: byAssignment.get(r.id) ?? [],
    }));
  }

  private async isAssignmentRecipient(
    assignmentId: number,
    studentId: string,
  ): Promise<boolean> {
    const row = await this.database.query.assignmentRecipients.findFirst({
      columns: { id: true },
      where: and(
        eq(schema.assignmentRecipients.assignmentId, assignmentId),
        eq(schema.assignmentRecipients.studentId, studentId),
      ),
    });
    return Boolean(row);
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

  async findByLessonsForStudent(lessonIds: number[], studentId: string) {
    if (lessonIds.length === 0) return [];
    const rows = await this.database.query.assignments.findMany({
      where: and(
        inArray(schema.assignments.lessonId, lessonIds),
        or(
          sql`NOT EXISTS (SELECT 1 FROM ${schema.assignmentRecipients} WHERE ${schema.assignmentRecipients.assignmentId} = ${schema.assignments.id})`,
          this.recipientExists(studentId),
        ),
      ),
      orderBy: asc(schema.assignments.order),
    });
    return this.withDocumentsMany(rows);
  }

  async findByLessonForInstructor(
    lessonId: number,
    session: UserSession,
    params: { page?: number; limit?: number },
  ) {
    const sectionId = await this.resolveLessonSectionId(lessonId);
    await this.courseOwnershipService.assertSectionOwnership(
      sectionId,
      session,
    );

    const { page = 1, limit = 10 } = params;
    const offset = (page - 1) * limit;

    const rows = await this.database.query.assignments.findMany({
      where: eq(schema.assignments.lessonId, lessonId),
      orderBy: asc(schema.assignments.order),
      limit: limit + 1,
      offset,
    });

    return paginate(
      await this.withRecipientsMany(await this.withDocumentsMany(rows)),
      limit,
      page,
    );
  }

  async createForLesson(
    lessonId: number,
    dto: CreateAssignmentDto,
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

  async create(
    courseId: number,
    dto: CreateAssignmentDto,
    session: UserSession,
  ) {
    await this.courseOwnershipService.assertCourseOwnership(courseId, session);
    await this.assertLessonInCourse(dto.lessonId, courseId);
    const sectionId = await this.resolveLessonSectionId(dto.lessonId);

    const targetStudentIds = this.targetStudentIds(dto);
    if (targetStudentIds.length) {
      const enrolled = await this.studentAccess.getEnrolledStudentIds(
        courseId,
        targetStudentIds,
      );
      const notEnrolled = targetStudentIds.filter((id) => !enrolled.has(id));
      if (notEnrolled.length) {
        throw new ForbiddenException(
          'One or more target students are not enrolled in this course',
        );
      }
    }

    const [{ count: maxOrder }] = await this.database
      .select({ count: count(schema.assignments.order) })
      .from(schema.assignments)
      .where(eq(schema.assignments.lessonId, dto.lessonId))
      .limit(1);

    const [assignment] = await this.database
      .insert(schema.assignments)
      .values({
        lessonId: dto.lessonId,
        courseId,
        sectionId,
        title: dto.title,
        description: dto.description ?? null,
        dueAt: dto.dueAt ? new Date(dto.dueAt) : null,
        maxScore: dto.maxScore ?? null,
        metadata: dto.metadata ?? {},
        isFree: dto.isFree ?? false,
        order: maxOrder + 1,
      })
      .returning();

    if (targetStudentIds.length) {
      await this.database
        .insert(schema.assignmentRecipients)
        .values(
          targetStudentIds.map((studentId) => ({
            assignmentId: assignment.id,
            studentId,
          })),
        );
    }

    if (dto.files?.length) {
      await this.documentsService.upsertForOwner('assignment', assignment.id, {
        files: dto.files,
      });
    }

    return {
      ...(await this.withDocuments(assignment)),
      recipientIds: targetStudentIds,
    };
  }

  async findOne(assignmentId: number, session: UserSession) {
    const assignment = await this.database.query.assignments.findFirst({
      where: eq(schema.assignments.id, assignmentId),
    });
    if (!assignment) {
      throw new NotFoundException();
    }

    const hasAccess = (await this.isAssignmentRecipient(
      assignment.id,
      session.user.id,
    ))
      ? true
      : await this.studentAccess.hasLessonAccess(
          assignment.lessonId,
          assignment.courseId,
          session.user.id,
        );
    if (!hasAccess) {
      throw new ForbiddenException(
        'You must be enrolled in this course to access this assignment',
      );
    }

    return this.withDocuments(assignment);
  }

  async findOneForAdmin(assignmentId: number) {
    const assignment = await this.database.query.assignments.findFirst({
      where: eq(schema.assignments.id, assignmentId),
    });
    if (!assignment) {
      throw new NotFoundException();
    }
    const [withRecipients] = await this.withRecipientsMany([assignment]);
    return {
      ...(await this.withDocuments(assignment)),
      recipientIds: withRecipients.recipientIds,
    };
  }

  async update(
    assignmentId: number,
    dto: UpdateAssignmentDto,
    session: UserSession,
  ) {
    const assignment = await this.database.query.assignments.findFirst({
      where: eq(schema.assignments.id, assignmentId),
    });
    if (!assignment) {
      throw new NotFoundException();
    }
    await this.courseOwnershipService.assertCourseOwnership(
      assignment.courseId,
      session,
    );

    let sectionId: number | undefined;
    if (dto.lessonId !== undefined) {
      await this.assertLessonInCourse(dto.lessonId, assignment.courseId);
      sectionId = await this.resolveLessonSectionId(dto.lessonId);
    }

    const targetingChanged =
      dto.studentIds !== undefined || dto.studentId !== undefined;
    const targetStudentIds = targetingChanged
      ? this.targetStudentIds(dto)
      : [];

    const [updated] = await this.database
      .update(schema.assignments)
      .set({
        ...(dto.lessonId !== undefined && { lessonId: dto.lessonId, sectionId }),
        ...(dto.title !== undefined && { title: dto.title }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.dueAt !== undefined && {
          dueAt: dto.dueAt ? new Date(dto.dueAt) : null,
        }),
        ...(dto.maxScore !== undefined && { maxScore: dto.maxScore }),
        ...(dto.metadata !== undefined && { metadata: dto.metadata }),
        ...(dto.isFree !== undefined && { isFree: dto.isFree }),
      })
      .where(eq(schema.assignments.id, assignmentId))
      .returning();

    if (targetingChanged) {
      await this.setAssignmentRecipients(
        assignment.courseId,
        assignmentId,
        targetStudentIds,
      );
    }

    if (dto.files !== undefined) {
      await this.documentsService.upsertForOwner('assignment', assignmentId, {
        files: dto.files,
      });
    }

    const [withRecipients] = await this.withRecipientsMany([updated]);
    return {
      ...(await this.withDocuments(updated)),
      recipientIds: withRecipients.recipientIds,
    };
  }

  async remove(assignmentId: number, session: UserSession) {
    const assignment = await this.database.query.assignments.findFirst({
      where: eq(schema.assignments.id, assignmentId),
    });
    if (!assignment) {
      throw new NotFoundException();
    }
    await this.courseOwnershipService.assertCourseOwnership(
      assignment.courseId,
      session,
    );

    await this.database
      .delete(schema.assignments)
      .where(eq(schema.assignments.id, assignmentId));

    await this.documentsService.deleteForOwner('assignment', assignmentId);

    return { success: true };
  }

  async reorderForLesson(
    lessonId: number,
    orders: { id: number; order: number }[],
    session: UserSession,
  ) {
    const sectionId = await this.resolveLessonSectionId(lessonId);
    await this.courseOwnershipService.assertSectionOwnership(
      sectionId,
      session,
    );

    const caseExpr = sql`(CASE ${sql.join(
      orders.map(
        ({ id, order }) =>
          sql`WHEN ${schema.assignments.id} = ${id} THEN ${order}`,
      ),
      sql` `,
    )} END)::integer`;

    await this.database
      .update(schema.assignments)
      .set({ order: caseExpr })
      .where(
        and(
          inArray(
            schema.assignments.id,
            orders.map((o) => o.id),
          ),
          eq(schema.assignments.lessonId, lessonId),
        ),
      );

    return { success: true };
  }
}
