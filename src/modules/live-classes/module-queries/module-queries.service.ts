import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, asc, desc, eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { AttachmentUploadService } from '@shared/attachment-upload.service';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { DocumentsService } from '@shared/documents.service';
import { StudentCourseAccessService } from '@shared/student-course-access.service';
import { CourseModulesService } from '../course-modules/course-modules.service';
import { CreateModuleQueryDto } from './dto/create-module-query.dto';
import { CreateQueryMessageDto } from './dto/create-query-message.dto';

@Injectable()
export class ModuleQueriesService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly studentAccess: StudentCourseAccessService,
    private readonly courseModulesService: CourseModulesService,
    private readonly eventEmitter: EventEmitter2,
    private readonly documentsService: DocumentsService,
    private readonly attachmentUpload: AttachmentUploadService,
  ) {}

  private async getQueryOrThrow(queryId: number) {
    const query = await this.database.query.moduleQueries.findFirst({
      where: eq(schema.moduleQueries.id, queryId),
    });
    if (!query) throw new NotFoundException('Query not found');
    return query;
  }

  private async assertParticipant(
    query: typeof schema.moduleQueries.$inferSelect,
    session: UserSession,
  ) {
    if (query.studentId === session.user.id) return;
    const canManage = await this.courseOwnership.validateCourseOwnership(
      query.courseId,
      session,
    );
    if (!canManage) {
      throw new ForbiddenException('You are not part of this conversation');
    }
  }

  private async withMessages(queryId: number) {
    const messages = await this.database.query.moduleQueryMessages.findMany({
      where: eq(schema.moduleQueryMessages.queryId, queryId),
      orderBy: asc(schema.moduleQueryMessages.createdAt),
    });
    return this.attachFiles(messages);
  }

  private async attachFiles<T extends { id: number }>(messages: T[]) {
    if (!messages.length) return messages.map((m) => ({ ...m, files: [] }));
    const docs = await this.documentsService.findByOwners(
      'module_query_message',
      messages.map((m) => m.id),
    );
    const filesByOwner = new Map(docs.map((d) => [d.ownerId, d.files]));
    return messages.map((m) => ({ ...m, files: filesByOwner.get(m.id) ?? [] }));
  }

  private async storeMessageFiles<T extends { id: number }>(
    message: T,
    files: Express.Multer.File[] | undefined,
  ) {
    const uploaded = await this.attachmentUpload.uploadBatch(
      files,
      'module-queries',
    );
    if (!uploaded.length) return { ...message, files: [] };
    const doc = await this.documentsService.upsertForOwner(
      'module_query_message',
      message.id,
      { files: uploaded },
    );
    return { ...message, files: doc.files };
  }

  async startOrContinue(
    moduleId: number,
    dto: CreateModuleQueryDto,
    session: UserSession,
    files?: Express.Multer.File[],
  ) {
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

    let query = await this.database.query.moduleQueries.findFirst({
      where: and(
        eq(schema.moduleQueries.moduleId, moduleId),
        eq(schema.moduleQueries.studentId, session.user.id),
      ),
    });

    if (!query) {
      [query] = await this.database
        .insert(schema.moduleQueries)
        .values({ moduleId, courseId, studentId: session.user.id })
        .returning();
    } else if (query.isResolved) {
      [query] = await this.database
        .update(schema.moduleQueries)
        .set({ isResolved: false })
        .where(eq(schema.moduleQueries.id, query.id))
        .returning();
    }

    const [message] = await this.database
      .insert(schema.moduleQueryMessages)
      .values({ queryId: query.id, authorId: session.user.id, body: dto.body })
      .returning();

    await this.storeMessageFiles(message, files);

    await this.notifyNewMessage(query, message, session);

    return { ...query, messages: await this.withMessages(query.id) };
  }

  async reply(
    queryId: number,
    dto: CreateQueryMessageDto,
    session: UserSession,
    files?: Express.Multer.File[],
  ) {
    const query = await this.getQueryOrThrow(queryId);
    await this.assertParticipant(query, session);

    const [message] = await this.database
      .insert(schema.moduleQueryMessages)
      .values({ queryId, authorId: session.user.id, body: dto.body })
      .returning();

    const messageWithFiles = await this.storeMessageFiles(message, files);

    await this.database
      .update(schema.moduleQueries)
      .set({ isResolved: false })
      .where(eq(schema.moduleQueries.id, queryId));

    await this.notifyNewMessage(query, message, session);

    return messageWithFiles;
  }

  async findOne(queryId: number, session: UserSession) {
    const query = await this.getQueryOrThrow(queryId);
    await this.assertParticipant(query, session);
    return { ...query, messages: await this.withMessages(queryId) };
  }

  async findMine(moduleId: number, session: UserSession) {
    const query = await this.database.query.moduleQueries.findFirst({
      where: and(
        eq(schema.moduleQueries.moduleId, moduleId),
        eq(schema.moduleQueries.studentId, session.user.id),
      ),
    });
    if (!query) return null;
    return { ...query, messages: await this.withMessages(query.id) };
  }

  async findAllForModule(moduleId: number, session: UserSession) {
    const courseId =
      await this.courseModulesService.resolveModuleCourseId(moduleId);
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    return this.database.query.moduleQueries.findMany({
      where: eq(schema.moduleQueries.moduleId, moduleId),
      orderBy: desc(schema.moduleQueries.updatedAt),
      with: {
        student: {
          columns: { id: true, name: true, email: true, image: true },
        },
      },
    });
  }

  async resolve(queryId: number, isResolved: boolean, session: UserSession) {
    const query = await this.getQueryOrThrow(queryId);
    await this.courseOwnership.assertCourseOwnership(query.courseId, session);

    const [updated] = await this.database
      .update(schema.moduleQueries)
      .set({ isResolved })
      .where(eq(schema.moduleQueries.id, queryId))
      .returning();
    return updated;
  }

  private async notifyNewMessage(
    query: typeof schema.moduleQueries.$inferSelect,
    message: typeof schema.moduleQueryMessages.$inferSelect,
    session: UserSession,
  ) {
    const isStaff = message.authorId !== query.studentId;
    if (isStaff) {
      this.eventEmitter.emit('module.query.replied', {
        queryId: query.id,
        moduleId: query.moduleId,
        courseId: query.courseId,
        studentId: query.studentId,
        authorName: session.user.name,
      });
    } else {
      const [course] = await this.database
        .select({ teacherId: schema.courses.teacherId })
        .from(schema.courses)
        .where(eq(schema.courses.id, query.courseId))
        .limit(1);

      this.eventEmitter.emit('module.query.created', {
        queryId: query.id,
        moduleId: query.moduleId,
        courseId: query.courseId,
        teacherId: course?.teacherId ?? null,
        studentId: query.studentId,
        studentName: session.user.name,
        body: message.body,
      });
    }
  }
}
