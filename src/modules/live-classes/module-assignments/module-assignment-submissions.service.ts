import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { AttachmentUploadService } from '@shared/attachment-upload.service';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { DocumentsService } from '@shared/documents.service';
import { StudentCourseAccessService } from '@shared/student-course-access.service';
import { ModuleAssignmentsService } from './module-assignments.service';
import { GradeModuleAssignmentDto } from './dto/grade-module-assignment.dto';
import { SubmitModuleAssignmentDto } from './dto/submit-module-assignment.dto';

@Injectable()
export class ModuleAssignmentSubmissionsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly studentAccess: StudentCourseAccessService,
    private readonly documentsService: DocumentsService,
    private readonly assignmentsService: ModuleAssignmentsService,
    private readonly attachmentUpload: AttachmentUploadService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  private async withFiles<T extends { documentId: number | null }>(
    submission: T,
  ) {
    if (!submission.documentId) return { ...submission, files: [] };
    const doc = await this.database.query.documents.findFirst({
      where: eq(schema.documents.id, submission.documentId),
    });
    return {
      ...submission,
      files: doc?.files ?? [],
      metadata: doc?.metadata ?? {},
    };
  }

  async submit(
    assignmentId: number,
    studentId: string,
    dto: SubmitModuleAssignmentDto,
    uploadedFiles?: Express.Multer.File[],
  ) {
    const assignment =
      await this.assignmentsService.getAssignmentOrThrow(assignmentId);

    const hasAccess = await this.studentAccess.hasModuleAccess(
      assignment.moduleId,
      assignment.courseId,
      studentId,
    );
    if (!hasAccess) {
      throw new ForbiddenException('You do not have access to this module');
    }

    let submission =
      await this.database.query.moduleAssignmentSubmissions.findFirst({
        where: and(
          eq(schema.moduleAssignmentSubmissions.assignmentId, assignmentId),
          eq(schema.moduleAssignmentSubmissions.studentId, studentId),
        ),
      });

    if (!submission) {
      [submission] = await this.database
        .insert(schema.moduleAssignmentSubmissions)
        .values({ assignmentId, studentId })
        .returning();
    } else {
      [submission] = await this.database
        .update(schema.moduleAssignmentSubmissions)
        .set({
          status: 'submitted',
          score: null,
          gradedAt: null,
          gradedById: null,
          submittedAt: new Date(),
        })
        .where(eq(schema.moduleAssignmentSubmissions.id, submission.id))
        .returning();
    }

    const uploaded = await this.attachmentUpload.uploadBatch(
      uploadedFiles,
      'module-assignment-submissions',
    );
    const doc = await this.documentsService.upsertForOwner(
      'module_assignment_submission',
      submission.id,
      {
        files: uploaded.length ? uploaded : dto.files,
        metadata: {
          ...dto.metadata,
          ...(dto.text ? { text: dto.text } : {}),
          ...(dto.links?.length ? { links: dto.links } : {}),
        },
      },
    );

    if (submission.documentId !== doc.id) {
      [submission] = await this.database
        .update(schema.moduleAssignmentSubmissions)
        .set({ documentId: doc.id })
        .where(eq(schema.moduleAssignmentSubmissions.id, submission.id))
        .returning();
    }

    const [course] = await this.database
      .select({ teacherId: schema.courses.teacherId })
      .from(schema.courses)
      .where(eq(schema.courses.id, assignment.courseId))
      .limit(1);

    this.eventEmitter.emit('module.assignment.submitted', {
      submissionId: submission.id,
      assignmentId,
      moduleId: assignment.moduleId,
      courseId: assignment.courseId,
      teacherId: course?.teacherId ?? null,
      studentId,
      assignmentTitle: assignment.title,
    });

    return { ...submission, files: doc.files, metadata: doc.metadata };
  }

  async grade(
    submissionId: number,
    dto: GradeModuleAssignmentDto,
    session: UserSession,
  ) {
    const submission =
      await this.database.query.moduleAssignmentSubmissions.findFirst({
        where: eq(schema.moduleAssignmentSubmissions.id, submissionId),
      });
    if (!submission) throw new NotFoundException('Submission not found');

    const assignment = await this.assignmentsService.getAssignmentOrThrow(
      submission.assignmentId,
    );
    await this.courseOwnership.assertCourseOwnership(
      assignment.courseId,
      session,
    );

    const [updated] = await this.database
      .update(schema.moduleAssignmentSubmissions)
      .set({
        status: 'graded',
        gradedAt: new Date(),
        gradedById: session.user.id,
        ...(dto.score !== undefined && { score: String(dto.score) }),
      })
      .where(eq(schema.moduleAssignmentSubmissions.id, submissionId))
      .returning();

    if (dto.feedback !== undefined || dto.metadata !== undefined) {
      const existingDoc = submission.documentId
        ? await this.database.query.documents.findFirst({
            where: eq(schema.documents.id, submission.documentId),
          })
        : null;
      await this.documentsService.upsertForOwner(
        'module_assignment_submission',
        submissionId,
        {
          metadata: {
            ...(existingDoc?.metadata ?? {}),
            ...(dto.metadata ?? {}),
            ...(dto.feedback !== undefined ? { feedback: dto.feedback } : {}),
          },
        },
      );
    }

    if (submission.status !== 'graded') {
      this.eventEmitter.emit('module.assignment.graded', {
        assignmentId: assignment.id,
        moduleId: assignment.moduleId,
        courseId: assignment.courseId,
        studentId: submission.studentId,
        assignmentTitle: assignment.title,
        score: updated.score,
      });
    }

    return this.withFiles(updated);
  }

  async listForAssignment(assignmentId: number, session: UserSession) {
    const assignment =
      await this.assignmentsService.getAssignmentOrThrow(assignmentId);
    await this.courseOwnership.assertCourseOwnership(
      assignment.courseId,
      session,
    );

    const rows = await this.database
      .select({
        submission: schema.moduleAssignmentSubmissions,
        student: {
          id: schema.user.id,
          name: schema.user.name,
          email: schema.user.email,
        },
      })
      .from(schema.moduleAssignmentSubmissions)
      .innerJoin(
        schema.user,
        eq(schema.moduleAssignmentSubmissions.studentId, schema.user.id),
      )
      .where(eq(schema.moduleAssignmentSubmissions.assignmentId, assignmentId));

    return Promise.all(
      rows.map(async ({ submission, student }) => ({
        ...(await this.withFiles(submission)),
        student,
      })),
    );
  }

  async listForUser(studentId: string, courseId?: number) {
    const rows = await this.database
      .select({
        submission: schema.moduleAssignmentSubmissions,
        assignment: schema.moduleAssignments,
      })
      .from(schema.moduleAssignmentSubmissions)
      .innerJoin(
        schema.moduleAssignments,
        eq(
          schema.moduleAssignmentSubmissions.assignmentId,
          schema.moduleAssignments.id,
        ),
      )
      .where(
        and(
          eq(schema.moduleAssignmentSubmissions.studentId, studentId),
          courseId
            ? eq(schema.moduleAssignments.courseId, courseId)
            : undefined,
        ),
      );

    return Promise.all(
      rows.map(async ({ submission, assignment }) => ({
        ...(await this.withFiles(submission)),
        assignment,
      })),
    );
  }
}
