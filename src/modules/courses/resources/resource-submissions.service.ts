import {
  BadRequestException,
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
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { DocumentsService } from '@shared/documents.service';
import { StudentCourseAccessService } from '@shared/student-course-access.service';
import { GradeSubmissionDto } from './dto/grade-submission.dto';
import { SubmitAssignmentDto } from './dto/submit-assignment.dto';

@Injectable()
export class ResourceSubmissionsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnershipService: CourseOwnershipService,
    private readonly studentAccess: StudentCourseAccessService,
    private readonly documentsService: DocumentsService,
  ) {}

  private async getAssignmentOrThrow(resourceId: number) {
    const resource = await this.database.query.courseResources.findFirst({
      where: eq(schema.courseResources.id, resourceId),
    });
    if (!resource) throw new NotFoundException('Assignment not found');
    if (resource.type !== 'assignment') {
      throw new BadRequestException('This resource is not an assignment');
    }
    return resource;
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
    resourceId: number,
    studentId: string,
    dto: SubmitAssignmentDto,
  ) {
    const resource = await this.getAssignmentOrThrow(resourceId);

    const enrolled = await this.studentAccess.isEnrolled(
      resource.courseId,
      studentId,
    );
    if (!enrolled) {
      throw new ForbiddenException('You must be enrolled in this course');
    }

    let submission = await this.database.query.resourceSubmissions.findFirst({
      where: and(
        eq(schema.resourceSubmissions.resourceId, resourceId),
        eq(schema.resourceSubmissions.studentId, studentId),
      ),
    });

    if (!submission) {
      [submission] = await this.database
        .insert(schema.resourceSubmissions)
        .values({ resourceId, studentId })
        .returning();
    } else {
      [submission] = await this.database
        .update(schema.resourceSubmissions)
        .set({
          status: 'submitted',
          score: null,
          gradedAt: null,
          gradedById: null,
          submittedAt: new Date(),
        })
        .where(eq(schema.resourceSubmissions.id, submission.id))
        .returning();
    }

    const doc = await this.documentsService.upsertForOwner(
      'submission',
      submission.id,
      { files: dto.files, metadata: dto.metadata },
    );

    if (submission.documentId !== doc.id) {
      [submission] = await this.database
        .update(schema.resourceSubmissions)
        .set({ documentId: doc.id })
        .where(eq(schema.resourceSubmissions.id, submission.id))
        .returning();
    }

    return { ...submission, files: doc.files };
  }

  async grade(
    submissionId: number,
    dto: GradeSubmissionDto,
    session: UserSession,
  ) {
    const submission = await this.database.query.resourceSubmissions.findFirst({
      where: eq(schema.resourceSubmissions.id, submissionId),
    });
    if (!submission) throw new NotFoundException('Submission not found');

    const resource = await this.getAssignmentOrThrow(submission.resourceId);
    await this.courseOwnershipService.assertCourseOwnership(
      resource.courseId,
      session,
    );

    const [updated] = await this.database
      .update(schema.resourceSubmissions)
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
      .where(eq(schema.resourceSubmissions.id, submissionId))
      .returning();

    return this.withFiles(updated);
  }

  async listForAssignment(resourceId: number, session: UserSession) {
    const resource = await this.getAssignmentOrThrow(resourceId);
    await this.courseOwnershipService.assertCourseOwnership(
      resource.courseId,
      session,
    );

    const rows = await this.database
      .select({
        submission: schema.resourceSubmissions,
        student: {
          id: schema.user.id,
          name: schema.user.name,
          email: schema.user.email,
        },
      })
      .from(schema.resourceSubmissions)
      .innerJoin(
        schema.user,
        eq(schema.resourceSubmissions.studentId, schema.user.id),
      )
      .where(eq(schema.resourceSubmissions.resourceId, resourceId));

    return Promise.all(
      rows.map(async ({ submission, student }) => ({
        ...(await this.withFiles(submission)),
        student,
      })),
    );
  }

  async listForUser(studentId: string, courseId: number) {
    const rows = await this.database
      .select({
        submission: schema.resourceSubmissions,
        resource: schema.courseResources,
      })
      .from(schema.resourceSubmissions)
      .innerJoin(
        schema.courseResources,
        eq(schema.resourceSubmissions.resourceId, schema.courseResources.id),
      )
      .where(
        and(
          eq(schema.resourceSubmissions.studentId, studentId),
          eq(schema.courseResources.courseId, courseId),
        ),
      );

    return Promise.all(
      rows.map(async ({ submission, resource }) => ({
        ...(await this.withFiles(submission)),
        resource,
      })),
    );
  }
}
