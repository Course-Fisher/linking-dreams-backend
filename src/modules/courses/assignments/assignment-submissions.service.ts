import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { AttachmentUploadService } from '@shared/attachment-upload.service';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { DocumentsService } from '@shared/documents.service';
import { StudentCourseAccessService } from '@shared/student-course-access.service';
import { GradeAssignmentDto } from './dto/grade-assignment.dto';
import { SubmitAssignmentDto } from './dto/submit-assignment.dto';

@Injectable()
export class AssignmentSubmissionsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnershipService: CourseOwnershipService,
    private readonly studentAccess: StudentCourseAccessService,
    private readonly documentsService: DocumentsService,
    private readonly attachmentUpload: AttachmentUploadService,
  ) {}

  private async getAssignmentOrThrow(assignmentId: number) {
    const assignment = await this.database.query.assignments.findFirst({
      where: eq(schema.assignments.id, assignmentId),
    });
    if (!assignment) throw new NotFoundException('Assignment not found');
    return assignment;
  }

  private async withFiles<T extends { documentId: number | null }>(
    submission: T,
  ) {
    if (!submission.documentId) return { ...submission, files: [] };
    const doc = await this.database.query.documents.findFirst({
      where: eq(schema.documents.id, submission.documentId),
    });
    return { ...submission, files: doc?.files ?? [] };
  }

  async submit(
    assignmentId: number,
    studentId: string,
    dto: SubmitAssignmentDto,
    uploadedFiles?: Express.Multer.File[],
  ) {
    const assignment = await this.getAssignmentOrThrow(assignmentId);

    const enrolled = await this.studentAccess.isEnrolled(
      assignment.courseId,
      studentId,
    );
    if (!enrolled) {
      throw new ForbiddenException('You must be enrolled in this course');
    }

    let submission = await this.database.query.assignmentSubmissions.findFirst({
      where: and(
        eq(schema.assignmentSubmissions.assignmentId, assignmentId),
        eq(schema.assignmentSubmissions.studentId, studentId),
      ),
    });

    if (!submission) {
      [submission] = await this.database
        .insert(schema.assignmentSubmissions)
        .values({ assignmentId, studentId })
        .returning();
    } else {
      [submission] = await this.database
        .update(schema.assignmentSubmissions)
        .set({
          status: 'submitted',
          score: null,
          gradedAt: null,
          gradedById: null,
          submittedAt: new Date(),
        })
        .where(eq(schema.assignmentSubmissions.id, submission.id))
        .returning();
    }

    const uploaded = await this.attachmentUpload.uploadBatch(
      uploadedFiles,
      'assignment-submissions',
    );
    const doc = await this.documentsService.upsertForOwner(
      'submission',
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
        .update(schema.assignmentSubmissions)
        .set({ documentId: doc.id })
        .where(eq(schema.assignmentSubmissions.id, submission.id))
        .returning();
    }

    return { ...submission, files: doc.files };
  }

  async grade(
    submissionId: number,
    dto: GradeAssignmentDto,
    session: UserSession,
  ) {
    const submission =
      await this.database.query.assignmentSubmissions.findFirst({
        where: eq(schema.assignmentSubmissions.id, submissionId),
      });
    if (!submission) throw new NotFoundException('Submission not found');

    const assignment = await this.getAssignmentOrThrow(submission.assignmentId);
    await this.courseOwnershipService.assertCourseOwnership(
      assignment.courseId,
      session,
    );

    const [updated] = await this.database
      .update(schema.assignmentSubmissions)
      .set({
        status: 'graded',
        gradedAt: new Date(),
        gradedById: session.user.id,
        ...(dto.score !== undefined && { score: String(dto.score) }),
        ...((dto.feedback !== undefined || dto.metadata !== undefined) && {
          metadata: {
            ...(submission.metadata ?? {}),
            ...(dto.metadata ?? {}),
            ...(dto.feedback !== undefined ? { feedback: dto.feedback } : {}),
          },
        }),
      })
      .where(eq(schema.assignmentSubmissions.id, submissionId))
      .returning();

    return this.withFiles(updated);
  }

  async listForAssignment(assignmentId: number, session: UserSession) {
    const assignment = await this.getAssignmentOrThrow(assignmentId);
    await this.courseOwnershipService.assertCourseOwnership(
      assignment.courseId,
      session,
    );

    const rows = await this.database
      .select({
        submission: schema.assignmentSubmissions,
        student: {
          id: schema.user.id,
          name: schema.user.name,
          email: schema.user.email,
        },
      })
      .from(schema.assignmentSubmissions)
      .innerJoin(
        schema.user,
        eq(schema.assignmentSubmissions.studentId, schema.user.id),
      )
      .where(eq(schema.assignmentSubmissions.assignmentId, assignmentId));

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
        submission: schema.assignmentSubmissions,
        assignment: schema.assignments,
      })
      .from(schema.assignmentSubmissions)
      .innerJoin(
        schema.assignments,
        eq(schema.assignmentSubmissions.assignmentId, schema.assignments.id),
      )
      .where(
        and(
          eq(schema.assignmentSubmissions.studentId, studentId),
          courseId ? eq(schema.assignments.courseId, courseId) : undefined,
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
