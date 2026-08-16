import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, asc, count, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { AuthorizationService } from '@shared/authorization.service';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { DocumentsService } from '@shared/documents.service';
import { StudentCourseAccessService } from '@shared/student-course-access.service';
import { CourseModulesService } from '../course-modules/course-modules.service';
import { CreateModuleAssignmentDto } from './dto/create-module-assignment.dto';
import { UpdateModuleAssignmentDto } from './dto/update-module-assignment.dto';

@Injectable()
export class ModuleAssignmentsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly studentAccess: StudentCourseAccessService,
    private readonly documentsService: DocumentsService,
    private readonly courseModulesService: CourseModulesService,
    private readonly authorizationService: AuthorizationService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  private recipientExists(studentId: string): SQL {
    return sql`EXISTS (SELECT 1 FROM ${schema.moduleAssignmentRecipients} WHERE ${schema.moduleAssignmentRecipients.assignmentId} = ${schema.moduleAssignments.id} AND ${schema.moduleAssignmentRecipients.studentId} = ${studentId})`;
  }

  private async setRecipients(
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
      .delete(schema.moduleAssignmentRecipients)
      .where(eq(schema.moduleAssignmentRecipients.assignmentId, assignmentId));
    if (studentIds.length) {
      await this.database
        .insert(schema.moduleAssignmentRecipients)
        .values(studentIds.map((studentId) => ({ assignmentId, studentId })));
    }
  }

  private async withRecipientsMany<T extends { id: number }>(rows: T[]) {
    if (rows.length === 0) return [];
    const recs = await this.database
      .select({
        assignmentId: schema.moduleAssignmentRecipients.assignmentId,
        studentId: schema.moduleAssignmentRecipients.studentId,
      })
      .from(schema.moduleAssignmentRecipients)
      .where(
        inArray(
          schema.moduleAssignmentRecipients.assignmentId,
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

  async isAssignmentRecipient(assignmentId: number, studentId: string) {
    const row = await this.database.query.moduleAssignmentRecipients.findFirst({
      columns: { id: true },
      where: and(
        eq(schema.moduleAssignmentRecipients.assignmentId, assignmentId),
        eq(schema.moduleAssignmentRecipients.studentId, studentId),
      ),
    });
    return Boolean(row);
  }

  async getAssignmentOrThrow(assignmentId: number) {
    const assignment = await this.database.query.moduleAssignments.findFirst({
      where: eq(schema.moduleAssignments.id, assignmentId),
    });
    if (!assignment) throw new NotFoundException('Assignment not found');
    return assignment;
  }

  private async withFiles<T extends { id: number }>(assignment: T) {
    const doc = await this.documentsService.findByOwner(
      'module_assignment',
      assignment.id,
    );
    return { ...assignment, files: doc?.files ?? [] };
  }

  private async withFilesMany<T extends { id: number }>(assignments: T[]) {
    if (assignments.length === 0) return [];
    const docs = await this.documentsService.findByOwners(
      'module_assignment',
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

  async create(
    moduleId: number,
    dto: CreateModuleAssignmentDto,
    session: UserSession,
  ) {
    const courseId =
      await this.courseModulesService.resolveModuleCourseId(moduleId);
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const { studentIds = [], dueAt, files, ...rest } = dto;
    if (studentIds.length) {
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
    }

    const [{ count: maxOrder }] = await this.database
      .select({ count: count(schema.moduleAssignments.order) })
      .from(schema.moduleAssignments)
      .where(eq(schema.moduleAssignments.moduleId, moduleId))
      .limit(1);

    const [assignment] = await this.database
      .insert(schema.moduleAssignments)
      .values({
        ...rest,
        moduleId,
        courseId,
        dueAt: dueAt ? new Date(dueAt) : null,
        order: maxOrder + 1,
        createdBy: session.user.id,
        isAdminCreated: this.authorizationService.isAdmin(session),
      })
      .returning();

    if (studentIds.length) {
      await this.database.insert(schema.moduleAssignmentRecipients).values(
        studentIds.map((studentId) => ({
          assignmentId: assignment.id,
          studentId,
        })),
      );
    }

    if (files?.length) {
      await this.documentsService.upsertForOwner(
        'module_assignment',
        assignment.id,
        { files },
      );
    }

    this.eventEmitter.emit('module.assignment.created', {
      assignmentId: assignment.id,
      moduleId,
      courseId,
      title: assignment.title,
      studentIds: studentIds.length
        ? studentIds
        : await this.studentAccess.getModuleAudienceStudentIds(
            moduleId,
            courseId,
          ),
    });

    return {
      ...(await this.withFiles(assignment)),
      recipientIds: studentIds,
    };
  }

  async findAllForInstructor(moduleId: number, session: UserSession) {
    const courseId =
      await this.courseModulesService.resolveModuleCourseId(moduleId);
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const rows = await this.database.query.moduleAssignments.findMany({
      where: eq(schema.moduleAssignments.moduleId, moduleId),
      orderBy: asc(schema.moduleAssignments.order),
    });
    return this.withRecipientsMany(await this.withFilesMany(rows));
  }

  async findAllForStudent(moduleId: number, session: UserSession) {
    const courseId =
      await this.courseModulesService.resolveModuleCourseId(moduleId);
    const hasAccess = await this.studentAccess.hasModuleAccess(
      moduleId,
      courseId,
      session.user.id,
    );
    if (!hasAccess) {
      throw new ForbiddenException('You do not have access to this module');
    }

    const rows = await this.database
      .select()
      .from(schema.moduleAssignments)
      .where(
        and(
          eq(schema.moduleAssignments.moduleId, moduleId),
          sql`(NOT EXISTS (SELECT 1 FROM ${schema.moduleAssignmentRecipients} WHERE ${schema.moduleAssignmentRecipients.assignmentId} = ${schema.moduleAssignments.id}) OR ${this.recipientExists(session.user.id)})`,
        ),
      )
      .orderBy(asc(schema.moduleAssignments.order));

    return this.withFilesMany(
      rows.map(({ createdBy, ...publicAssignment }) => publicAssignment),
    );
  }

  async findOne(assignmentId: number, session: UserSession) {
    const assignment = await this.getAssignmentOrThrow(assignmentId);

    if (
      await this.courseOwnership.validateCourseOwnership(
        assignment.courseId,
        session,
      )
    ) {
      const [withRecipients] = await this.withRecipientsMany([assignment]);
      return {
        ...(await this.withFiles(assignment)),
        recipientIds: withRecipients.recipientIds,
      };
    }

    const hasAccess = (await this.isAssignmentRecipient(
      assignment.id,
      session.user.id,
    ))
      ? true
      : await this.studentAccess.hasModuleAccess(
          assignment.moduleId,
          assignment.courseId,
          session.user.id,
        );
    if (!hasAccess) {
      throw new ForbiddenException(
        'You must have access to this module to view this assignment',
      );
    }
    const { createdBy, ...publicAssignment } = assignment;
    return this.withFiles(publicAssignment);
  }

  async update(
    assignmentId: number,
    dto: UpdateModuleAssignmentDto,
    session: UserSession,
  ) {
    const current = await this.getAssignmentOrThrow(assignmentId);
    await this.courseOwnership.assertCourseOwnership(current.courseId, session);

    const { studentIds, dueAt, files, ...rest } = dto;
    const targetingChanged = studentIds !== undefined;

    const [updated] = await this.database
      .update(schema.moduleAssignments)
      .set({
        ...rest,
        ...(dueAt !== undefined && { dueAt: dueAt ? new Date(dueAt) : null }),
      })
      .where(eq(schema.moduleAssignments.id, assignmentId))
      .returning();

    if (targetingChanged) {
      await this.setRecipients(
        current.courseId,
        assignmentId,
        studentIds ?? [],
      );
    }
    if (files !== undefined) {
      await this.documentsService.upsertForOwner(
        'module_assignment',
        assignmentId,
        { files },
      );
    }

    const [withRecipients] = await this.withRecipientsMany([updated]);
    return {
      ...(await this.withFiles(updated)),
      recipientIds: withRecipients.recipientIds,
    };
  }

  async remove(assignmentId: number, session: UserSession) {
    const current = await this.getAssignmentOrThrow(assignmentId);
    await this.courseOwnership.assertCourseOwnership(current.courseId, session);

    await this.database
      .delete(schema.moduleAssignments)
      .where(eq(schema.moduleAssignments.id, assignmentId));
    await this.documentsService.deleteForOwner(
      'module_assignment',
      assignmentId,
    );

    return { success: true };
  }

  async reorder(
    moduleId: number,
    orders: { id: number; order: number }[],
    session: UserSession,
  ) {
    const courseId =
      await this.courseModulesService.resolveModuleCourseId(moduleId);
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const caseExpr = sql`(CASE ${sql.join(
      orders.map(
        ({ id, order }) =>
          sql`WHEN ${schema.moduleAssignments.id} = ${id} THEN ${order}`,
      ),
      sql` `,
    )} END)::integer`;

    await this.database
      .update(schema.moduleAssignments)
      .set({ order: caseExpr })
      .where(
        and(
          inArray(
            schema.moduleAssignments.id,
            orders.map((o) => o.id),
          ),
          eq(schema.moduleAssignments.moduleId, moduleId),
        ),
      );

    return { success: true };
  }
}
