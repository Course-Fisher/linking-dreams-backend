import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  MessageEvent,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, desc, eq, gt, inArray, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Observable, Subject, interval, map, merge, filter } from 'rxjs';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { AttachmentUploadService } from '@shared/attachment-upload.service';
import { AuthorizationService } from '@shared/authorization.service';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { DocumentsService } from '@shared/documents.service';
import { InstructorContextService } from '@shared/instructor-context.service';
import { MemberScopeService } from '@shared/member-scope.service';
import {
  ACCESS_STATUSES,
  StudentCourseAccessService,
} from '@shared/student-course-access.service';
import { paginate } from '@utils/pagination.util';
import { MarkReadDto } from './dto/mark-read.dto';
import { MessagesQueryDto } from './dto/messages-query.dto';
import { SendMessageDto } from './dto/send-message.dto';
import { UpdateMessageDto } from './dto/update-message.dto';

const AUTHOR_COLUMNS = { id: true, name: true, image: true } as const;

interface ChatEvent {
  courseId: number;
  type: 'message.created' | 'message.updated' | 'message.deleted';
  data: object;
}

@Injectable()
export class CourseChatService {
  private readonly bus = new Subject<ChatEvent>();

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly studentAccess: StudentCourseAccessService,
    private readonly authorization: AuthorizationService,
    private readonly instructorContext: InstructorContextService,
    private readonly documentsService: DocumentsService,
    private readonly attachmentUpload: AttachmentUploadService,
    private readonly eventEmitter: EventEmitter2,
    private readonly memberScope: MemberScopeService,
  ) {}

  async requireChatMembership(courseId: number, session: UserSession) {
    const canManage = await this.courseOwnership.validateCourseOwnership(
      courseId,
      session,
    );
    if (canManage) return { canManage };

    const isEnrolled = await this.studentAccess.isEnrolled(
      courseId,
      session.user.id,
    );
    if (!isEnrolled) throw new ForbiddenException('errors.chatNotMember');
    return { canManage };
  }

  async getSseStream(
    courseId: number,
    session: UserSession,
  ): Promise<Observable<MessageEvent>> {
    await this.requireChatMembership(courseId, session);

    const events$ = this.bus.pipe(
      filter((event) => event.courseId === courseId),
      map((event) => ({ data: event.data, type: event.type })),
    );

    const heartbeat$ = interval(25_000).pipe(
      map(() => ({ data: '', type: 'heartbeat' })),
    );

    return merge(events$, heartbeat$);
  }

  private broadcast(event: ChatEvent): void {
    this.bus.next(event);
  }

  async findMessages(
    courseId: number,
    query: MessagesQueryDto,
    session: UserSession,
  ) {
    await this.requireChatMembership(courseId, session);

    const { page = 1, limit = 30 } = query;
    const offset = (page - 1) * limit;

    const rows = await this.database.query.courseChatMessages.findMany({
      where: eq(schema.courseChatMessages.courseId, courseId),
      orderBy: [desc(schema.courseChatMessages.id)],
      limit: limit + 1,
      offset,
      with: {
        author: { columns: AUTHOR_COLUMNS },
        parent: {
          columns: { id: true, body: true, authorId: true },
          with: { author: { columns: { id: true, name: true } } },
        },
      },
    });

    const withFiles = await this.attachFiles(rows);
    return paginate(withFiles, limit, page);
  }

  async sendMessage(
    courseId: number,
    dto: SendMessageDto,
    session: UserSession,
    files?: Express.Multer.File[],
  ) {
    await this.requireChatMembership(courseId, session);

    if (dto.parentId !== undefined) {
      const parent = await this.database.query.courseChatMessages.findFirst({
        where: and(
          eq(schema.courseChatMessages.id, dto.parentId),
          eq(schema.courseChatMessages.courseId, courseId),
        ),
        columns: { id: true },
      });
      if (!parent) throw new BadRequestException('errors.chatParentNotFound');
    }

    const [created] = await this.database
      .insert(schema.courseChatMessages)
      .values({
        courseId,
        authorId: session.user.id,
        parentId: dto.parentId ?? null,
        body: dto.body,
      })
      .returning();

    const uploaded = await this.attachmentUpload.uploadBatch(files, 'chat');
    if (uploaded.length) {
      await this.documentsService.upsertForOwner('chat_message', created.id, {
        files: uploaded,
      });
    }

    const message = await this.hydrateMessage(created.id);

    this.broadcast({ courseId, type: 'message.created', data: message });

    this.eventEmitter.emit('chat.message.created', {
      courseId,
      authorId: session.user.id,
      authorName: session.user.name,
      body: dto.body,
    });

    return message;
  }

  async updateMessage(
    courseId: number,
    id: number,
    dto: UpdateMessageDto,
    session: UserSession,
  ) {
    await this.requireChatMembership(courseId, session);
    const existing = await this.requireMessage(courseId, id);

    if (existing.authorId !== session.user.id) {
      throw new ForbiddenException('errors.chatCannotEdit');
    }

    await this.database
      .update(schema.courseChatMessages)
      .set({ body: dto.body, isEdited: true, editedAt: new Date() })
      .where(eq(schema.courseChatMessages.id, id));

    const message = await this.hydrateMessage(id);
    this.broadcast({ courseId, type: 'message.updated', data: message });

    return message;
  }

  async removeMessage(courseId: number, id: number, session: UserSession) {
    const { canManage } = await this.requireChatMembership(courseId, session);
    const existing = await this.requireMessage(courseId, id);

    if (existing.authorId !== session.user.id && !canManage) {
      throw new ForbiddenException('errors.chatCannotDelete');
    }

    await this.database
      .delete(schema.courseChatMessages)
      .where(eq(schema.courseChatMessages.id, id));
    await this.documentsService.deleteForOwner('chat_message', id);

    this.broadcast({
      courseId,
      type: 'message.deleted',
      data: { id, courseId },
    });

    return { message: 'success.chatMessageRemoved' };
  }

  async markRead(courseId: number, dto: MarkReadDto, session: UserSession) {
    await this.requireChatMembership(courseId, session);
    await this.requireMessage(courseId, dto.lastReadMessageId);

    await this.database
      .update(schema.notifications)
      .set({ isRead: true })
      .where(
        and(
          eq(schema.notifications.userId, session.user.id),
          eq(schema.notifications.type, 'chat_message'),
          eq(schema.notifications.relatedId, courseId),
          eq(schema.notifications.isRead, false),
        ),
      );

    await this.database
      .insert(schema.courseChatReads)
      .values({
        courseId,
        userId: session.user.id,
        lastReadMessageId: dto.lastReadMessageId,
        lastReadAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [
          schema.courseChatReads.courseId,
          schema.courseChatReads.userId,
        ],
        set: {
          lastReadMessageId: sql`greatest(coalesce(${schema.courseChatReads.lastReadMessageId}, 0), excluded.last_read_message_id)`,
          lastReadAt: new Date(),
        },
      });

    return this.getUnreadForCourse(courseId, session);
  }

  async getUnreadForCourse(courseId: number, session: UserSession) {
    await this.requireChatMembership(courseId, session);

    const marker = await this.database.query.courseChatReads.findFirst({
      where: and(
        eq(schema.courseChatReads.courseId, courseId),
        eq(schema.courseChatReads.userId, session.user.id),
      ),
      columns: { lastReadMessageId: true },
    });
    const lastReadMessageId = marker?.lastReadMessageId ?? 0;

    const [row] = await this.database
      .select({ unreadCount: sql<number>`count(*)::int` })
      .from(schema.courseChatMessages)
      .where(
        and(
          eq(schema.courseChatMessages.courseId, courseId),
          sql`${schema.courseChatMessages.authorId} <> ${session.user.id}`,
          gt(schema.courseChatMessages.id, lastReadMessageId),
        ),
      );

    return {
      courseId,
      unreadCount: row?.unreadCount ?? 0,
      lastReadMessageId: marker?.lastReadMessageId ?? null,
    };
  }

  async getUnreadAcrossCourses(session: UserSession) {
    const courseIds = await this.membershipCourseIds(session);
    if (!courseIds.length) return [];

    const rows = await this.database
      .select({
        courseId: schema.courseChatMessages.courseId,
        unreadCount: sql<number>`count(*)::int`,
      })
      .from(schema.courseChatMessages)
      .leftJoin(
        schema.courseChatReads,
        and(
          eq(
            schema.courseChatReads.courseId,
            schema.courseChatMessages.courseId,
          ),
          eq(schema.courseChatReads.userId, session.user.id),
        ),
      )
      .where(
        and(
          inArray(schema.courseChatMessages.courseId, courseIds),
          sql`${schema.courseChatMessages.authorId} <> ${session.user.id}`,
          sql`${schema.courseChatMessages.id} > coalesce(${schema.courseChatReads.lastReadMessageId}, 0)`,
        ),
      )
      .groupBy(schema.courseChatMessages.courseId);

    return rows;
  }

  async findMembers(
    courseId: number,
    query: MessagesQueryDto,
    session: UserSession,
  ) {
    await this.requireChatMembership(courseId, session);

    const { page = 1, limit = 30 } = query;
    const offset = (page - 1) * limit;

    const course = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, courseId),
      columns: { teacherId: true },
      with: { teacher: { columns: AUTHOR_COLUMNS } },
    });

    const rows = await this.database
      .select({
        id: schema.user.id,
        name: schema.user.name,
        image: schema.user.image,
      })
      .from(schema.enrollments)
      .innerJoin(schema.user, eq(schema.user.id, schema.enrollments.studentId))
      .where(
        and(
          eq(schema.enrollments.courseId, courseId),
          inArray(schema.enrollments.status, [...ACCESS_STATUSES]),
        ),
      )
      .limit(limit + 1)
      .offset(offset);

    const students = rows.map((row) => ({ ...row, role: 'student' as const }));
    const members =
      page === 1 && course?.teacher
        ? [{ ...course.teacher, role: 'instructor' as const }, ...students]
        : students;

    return paginate(members, limit, page);
  }

  private async membershipCourseIds(session: UserSession) {
    if (this.authorization.isAdmin(session)) {
      const condition = await this.memberScope.courseCondition(session);
      const rows = await this.database
        .select({ courseId: schema.courses.id })
        .from(schema.courses)
        .where(condition);
      return rows.map((row) => row.courseId);
    }

    const enrolled = await this.database
      .select({ courseId: schema.enrollments.courseId })
      .from(schema.enrollments)
      .where(
        and(
          eq(schema.enrollments.studentId, session.user.id),
          inArray(schema.enrollments.status, [...ACCESS_STATUSES]),
        ),
      );

    const instructorId = this.instructorContext.tryResolveInstructorId(session);
    const taught = instructorId
      ? await this.database
          .select({ courseId: schema.courses.id })
          .from(schema.courses)
          .where(eq(schema.courses.teacherId, instructorId))
      : [];

    return [...new Set([...enrolled, ...taught].map((row) => row.courseId))];
  }

  private async requireMessage(courseId: number, id: number) {
    const message = await this.database.query.courseChatMessages.findFirst({
      where: and(
        eq(schema.courseChatMessages.id, id),
        eq(schema.courseChatMessages.courseId, courseId),
      ),
      columns: { id: true, authorId: true },
    });
    if (!message) throw new NotFoundException('errors.chatMessageNotFound');
    return message;
  }

  private async hydrateMessage(id: number) {
    const row = await this.database.query.courseChatMessages.findFirst({
      where: eq(schema.courseChatMessages.id, id),
      with: {
        author: { columns: AUTHOR_COLUMNS },
        parent: {
          columns: { id: true, body: true, authorId: true },
          with: { author: { columns: { id: true, name: true } } },
        },
      },
    });
    if (!row) throw new NotFoundException('errors.chatMessageNotFound');
    const [withFiles] = await this.attachFiles([row]);
    return withFiles;
  }

  private async attachFiles<T extends { id: number }>(rows: T[]) {
    if (!rows.length) return rows.map((r) => ({ ...r, files: [] }));
    const docs = await this.documentsService.findByOwners(
      'chat_message',
      rows.map((r) => r.id),
    );
    const filesByOwner = new Map(docs.map((d) => [d.ownerId, d.files]));
    return rows.map((r) => ({ ...r, files: filesByOwner.get(r.id) ?? [] }));
  }
}
