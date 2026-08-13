import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UserSession } from '@thallesp/nestjs-better-auth';
import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { paginate } from '@utils/pagination.util';
import { AttachmentUploadService } from '@shared/attachment-upload.service';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { DocumentsService } from '@shared/documents.service';
import { StudentCourseAccessService } from '@shared/student-course-access.service';
import { CreatePostDto } from './dto/create-post.dto';
import { CreateReportDto } from './dto/create-report.dto';
import { CreateThreadDto } from './dto/create-thread.dto';
import { ThreadsQueryDto } from './dto/threads-query.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { UpdateThreadDto } from './dto/update-thread.dto';
import { FORUM_MAX_POST_DEPTH } from './forum.constants';

type VoteTarget = 'thread' | 'post';

const AUTHOR_COLUMNS = { id: true, name: true, image: true } as const;

@Injectable()
export class ForumsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly eventEmitter: EventEmitter2,
    private readonly studentAccess: StudentCourseAccessService,
    private readonly documentsService: DocumentsService,
    private readonly attachmentUpload: AttachmentUploadService,
  ) {}

  async requireCourseAccess(courseId: number, session: UserSession) {
    const canManage = await this.courseOwnership.validateCourseOwnership(
      courseId,
      session,
    );
    if (canManage) return { canManage };

    const isEnrolled = await this.studentAccess.isEnrolled(
      courseId,
      session.user.id,
    );
    if (!isEnrolled) throw new ForbiddenException('errors.forumNotEnrolled');
    return { canManage };
  }

  private async assertCanModify(
    authorId: string,
    courseId: number,
    session: UserSession,
  ) {
    if (authorId === session.user.id) return { canManage: false };
    const canManage = await this.courseOwnership.validateCourseOwnership(
      courseId,
      session,
    );
    if (!canManage) throw new ForbiddenException('errors.forumCannotModify');
    return { canManage };
  }

  private async assertSectionInCourse(sectionId: number, courseId: number) {
    const section = await this.database.query.sections.findFirst({
      where: and(
        eq(schema.sections.id, sectionId),
        eq(schema.sections.courseId, courseId),
      ),
      columns: { id: true },
    });
    if (!section) {
      throw new BadRequestException('errors.forumSectionNotInCourse');
    }
  }

  private async storeFiles<T extends { id: number }>(
    ownerType: 'forum_thread' | 'forum_post',
    row: T,
    files: Express.Multer.File[] | undefined,
  ) {
    const uploaded = await this.attachmentUpload.uploadBatch(files, 'forums');
    if (!uploaded.length) return { ...row, files: [] };
    const doc = await this.documentsService.upsertForOwner(ownerType, row.id, {
      files: uploaded,
    });
    return { ...row, files: doc.files };
  }

  private async attachFiles<T extends { id: number }>(
    ownerType: 'forum_thread' | 'forum_post',
    rows: T[],
  ) {
    if (!rows.length) return rows.map((r) => ({ ...r, files: [] }));
    const docs = await this.documentsService.findByOwners(
      ownerType,
      rows.map((r) => r.id),
    );
    const filesByOwner = new Map(docs.map((d) => [d.ownerId, d.files]));
    return rows.map((r) => ({ ...r, files: filesByOwner.get(r.id) ?? [] }));
  }

  private async votedIds(
    targetType: VoteTarget,
    targetIds: number[],
    userId: string,
  ) {
    if (!targetIds.length) return new Set<number>();
    const rows = await this.database
      .select({ targetId: schema.forumVotes.targetId })
      .from(schema.forumVotes)
      .where(
        and(
          eq(schema.forumVotes.userId, userId),
          eq(schema.forumVotes.targetType, targetType),
          inArray(schema.forumVotes.targetId, targetIds),
        ),
      );
    return new Set(rows.map((r) => r.targetId));
  }

  private visibilityCondition(
    table: typeof schema.forumThreads | typeof schema.forumPosts,
    session: UserSession,
    canManage: boolean,
  ): SQL | undefined {
    if (canManage) return undefined;
    return or(eq(table.isHidden, false), eq(table.authorId, session.user.id));
  }

  async createThread(
    courseId: number,
    dto: CreateThreadDto,
    session: UserSession,
    files?: Express.Multer.File[],
  ) {
    const course = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, courseId),
      columns: { id: true, title: true, teacherId: true },
    });
    if (!course) throw new NotFoundException('errors.courseNotFound');

    await this.requireCourseAccess(courseId, session);
    if (dto.sectionId !== undefined) {
      await this.assertSectionInCourse(dto.sectionId, courseId);
    }

    const [thread] = await this.database
      .insert(schema.forumThreads)
      .values({
        courseId,
        sectionId: dto.sectionId ?? null,
        scope: dto.sectionId ? 'section' : 'course',
        lessonId: dto.lessonId ?? null,
        authorId: session.user.id,
        type: dto.type ?? 'discussion',
        title: dto.title,
        body: dto.body,
      })
      .returning();

    const threadWithFiles = await this.storeFiles(
      'forum_thread',
      thread,
      files,
    );

    this.eventEmitter.emit('forum.thread.created', {
      threadId: thread.id,
      courseId,
      courseTitle: course.title,
      teacherId: course.teacherId,
      authorId: session.user.id,
      authorName: session.user.name,
      title: thread.title,
      type: thread.type,
    });

    return { ...threadWithFiles, hasUpvoted: false };
  }

  async findThreadsForCourse(
    courseId: number,
    query: ThreadsQueryDto,
    session: UserSession,
  ) {
    const { canManage } = await this.requireCourseAccess(courseId, session);

    const { page = 1, limit = 10 } = query;
    const offset = (page - 1) * limit;

    const conditions: (SQL | undefined)[] = [
      eq(schema.forumThreads.courseId, courseId),
    ];

    if (!(canManage && query.includeHidden)) {
      conditions.push(
        this.visibilityCondition(schema.forumThreads, session, false),
      );
    }
    if (query.sectionId !== undefined) {
      conditions.push(eq(schema.forumThreads.sectionId, query.sectionId));
    }
    if (query.lessonId !== undefined) {
      conditions.push(eq(schema.forumThreads.lessonId, query.lessonId));
    }
    if (query.type) {
      conditions.push(eq(schema.forumThreads.type, query.type));
    }
    if (query.sort === 'unanswered') {
      conditions.push(eq(schema.forumThreads.replyCount, 0));
    }
    if (query.search) {
      conditions.push(ilike(schema.forumThreads.title, `%${query.search}%`));
    }

    const orderBy = [
      desc(schema.forumThreads.isPinned),
      query.sort === 'top'
        ? desc(schema.forumThreads.upvoteCount)
        : desc(schema.forumThreads.lastActivityAt),
      desc(schema.forumThreads.id),
    ];

    const rows = await this.database.query.forumThreads.findMany({
      where: and(...conditions.filter(Boolean)),
      orderBy,
      limit: limit + 1,
      offset,
      with: {
        author: { columns: AUTHOR_COLUMNS },
        section: { columns: { id: true, title: true } },
      },
    });

    const withFiles = await this.attachFiles('forum_thread', rows);
    const voted = await this.votedIds(
      'thread',
      withFiles.map((t) => t.id),
      session.user.id,
    );
    const mapped = withFiles.map((thread) => ({
      ...thread,
      hasUpvoted: voted.has(thread.id),
    }));

    return paginate(mapped, limit, page);
  }

  async findThread(id: number, session: UserSession) {
    const thread = await this.database.query.forumThreads.findFirst({
      where: eq(schema.forumThreads.id, id),
      with: {
        author: { columns: AUTHOR_COLUMNS },
        section: { columns: { id: true, title: true } },
        lesson: { columns: { id: true, title: true } },
      },
    });
    if (!thread) throw new NotFoundException('errors.forumThreadNotFound');

    const { canManage } = await this.requireCourseAccess(
      thread.courseId,
      session,
    );
    if (thread.isHidden && !canManage && thread.authorId !== session.user.id) {
      throw new NotFoundException('errors.forumThreadNotFound');
    }

    const postConditions: (SQL | undefined)[] = [
      eq(schema.forumPosts.threadId, id),
      this.visibilityCondition(schema.forumPosts, session, canManage),
    ];

    const posts = await this.database.query.forumPosts.findMany({
      where: and(...postConditions.filter(Boolean)),
      orderBy: [asc(schema.forumPosts.createdAt), asc(schema.forumPosts.id)],
      with: { author: { columns: AUTHOR_COLUMNS } },
    });

    const [threadWithFiles] = await this.attachFiles('forum_thread', [thread]);
    const postsWithFiles = await this.attachFiles('forum_post', posts);

    const [threadVoted, postVoted] = await Promise.all([
      this.votedIds('thread', [thread.id], session.user.id),
      this.votedIds(
        'post',
        postsWithFiles.map((p) => p.id),
        session.user.id,
      ),
    ]);

    return {
      ...threadWithFiles,
      hasUpvoted: threadVoted.has(thread.id),
      canManage,
      posts: postsWithFiles.map((post) => ({
        ...post,
        hasUpvoted: postVoted.has(post.id),
      })),
    };
  }

  async updateThread(id: number, dto: UpdateThreadDto, session: UserSession) {
    const thread = await this.database.query.forumThreads.findFirst({
      where: eq(schema.forumThreads.id, id),
      columns: { id: true, courseId: true, authorId: true },
    });
    if (!thread) throw new NotFoundException('errors.forumThreadNotFound');
    await this.assertCanModify(thread.authorId, thread.courseId, session);

    if (dto.sectionId !== undefined) {
      await this.assertSectionInCourse(dto.sectionId, thread.courseId);
    }

    const [updated] = await this.database
      .update(schema.forumThreads)
      .set({
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.body !== undefined ? { body: dto.body } : {}),
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(dto.sectionId !== undefined
          ? { sectionId: dto.sectionId, scope: 'section' as const }
          : {}),
        ...(dto.lessonId !== undefined ? { lessonId: dto.lessonId } : {}),
      })
      .where(eq(schema.forumThreads.id, id))
      .returning();

    return updated;
  }

  async removeThread(id: number, session: UserSession) {
    const thread = await this.database.query.forumThreads.findFirst({
      where: eq(schema.forumThreads.id, id),
      columns: { id: true, courseId: true, authorId: true },
    });
    if (!thread) throw new NotFoundException('errors.forumThreadNotFound');
    await this.assertCanModify(thread.authorId, thread.courseId, session);

    await this.deleteThreadCascade(id);
    return { message: 'success.forumThreadRemoved' };
  }

  private async deleteThreadCascade(threadId: number) {
    await this.database.transaction(async (tx) => {
      const posts = await tx
        .select({ id: schema.forumPosts.id })
        .from(schema.forumPosts)
        .where(eq(schema.forumPosts.threadId, threadId));
      const postIds = posts.map((p) => p.id);

      const targets: SQL[] = [
        and(
          eq(schema.forumVotes.targetType, 'thread'),
          eq(schema.forumVotes.targetId, threadId),
        )!,
      ];
      if (postIds.length) {
        targets.push(
          and(
            eq(schema.forumVotes.targetType, 'post'),
            inArray(schema.forumVotes.targetId, postIds),
          )!,
        );
      }
      await tx.delete(schema.forumVotes).where(or(...targets));

      const reportTargets: SQL[] = [
        and(
          eq(schema.forumReports.targetType, 'thread'),
          eq(schema.forumReports.targetId, threadId),
        )!,
      ];
      if (postIds.length) {
        reportTargets.push(
          and(
            eq(schema.forumReports.targetType, 'post'),
            inArray(schema.forumReports.targetId, postIds),
          )!,
        );
      }
      await tx.delete(schema.forumReports).where(or(...reportTargets));

      await tx
        .delete(schema.forumThreads)
        .where(eq(schema.forumThreads.id, threadId));

      for (const postId of postIds) {
        await this.documentsService.deleteForOwner('forum_post', postId);
      }
      await this.documentsService.deleteForOwner('forum_thread', threadId);
    });
  }

  async createPost(
    threadId: number,
    dto: CreatePostDto,
    session: UserSession,
    files?: Express.Multer.File[],
  ) {
    const thread = await this.database.query.forumThreads.findFirst({
      where: eq(schema.forumThreads.id, threadId),
      columns: {
        id: true,
        courseId: true,
        authorId: true,
        title: true,
        isLocked: true,
      },
    });
    if (!thread) throw new NotFoundException('errors.forumThreadNotFound');

    const { canManage } = await this.requireCourseAccess(
      thread.courseId,
      session,
    );
    if (thread.isLocked && !canManage) {
      throw new ForbiddenException('errors.forumThreadLocked');
    }

    let depth = 0;
    let parentAuthorId: string | null = null;
    if (dto.parentId !== undefined) {
      const parent = await this.database.query.forumPosts.findFirst({
        where: and(
          eq(schema.forumPosts.id, dto.parentId),
          eq(schema.forumPosts.threadId, threadId),
        ),
        columns: { id: true, depth: true, authorId: true },
      });
      if (!parent) throw new BadRequestException('errors.forumParentNotFound');
      if (parent.depth >= FORUM_MAX_POST_DEPTH) {
        throw new BadRequestException('errors.forumDepthExceeded');
      }
      depth = parent.depth + 1;
      parentAuthorId = parent.authorId;
    }

    const post = await this.database.transaction(async (tx) => {
      const [created] = await tx
        .insert(schema.forumPosts)
        .values({
          threadId,
          parentId: dto.parentId ?? null,
          authorId: session.user.id,
          body: dto.body,
          depth,
        })
        .returning();

      await tx
        .update(schema.forumThreads)
        .set({
          replyCount: sql`${schema.forumThreads.replyCount} + 1`,
          lastActivityAt: new Date(),
        })
        .where(eq(schema.forumThreads.id, threadId));

      return created;
    });

    const postWithFiles = await this.storeFiles('forum_post', post, files);

    this.eventEmitter.emit('forum.post.created', {
      postId: post.id,
      threadId,
      threadTitle: thread.title,
      courseId: thread.courseId,
      threadAuthorId: thread.authorId,
      parentAuthorId,
      authorId: session.user.id,
      authorName: session.user.name,
    });

    return { ...postWithFiles, hasUpvoted: false };
  }

  async updatePost(id: number, dto: UpdatePostDto, session: UserSession) {
    const post = await this.database.query.forumPosts.findFirst({
      where: eq(schema.forumPosts.id, id),
      columns: { id: true, authorId: true, threadId: true },
      with: {
        thread: { columns: { courseId: true, authorId: true } },
      },
    });
    if (!post) throw new NotFoundException('errors.forumPostNotFound');

    const set: { body?: string; isAnswer?: boolean } = {};

    if (dto.body !== undefined) {
      await this.assertCanModify(post.authorId, post.thread.courseId, session);
      set.body = dto.body;
    }

    if (dto.isAnswer !== undefined) {
      await this.assertCanModify(
        post.thread.authorId,
        post.thread.courseId,
        session,
      );
      set.isAnswer = dto.isAnswer;
    }

    const [updated] = await this.database
      .update(schema.forumPosts)
      .set(set)
      .where(eq(schema.forumPosts.id, id))
      .returning();

    return updated;
  }

  async removePost(id: number, session: UserSession) {
    const post = await this.database.query.forumPosts.findFirst({
      where: eq(schema.forumPosts.id, id),
      columns: { id: true, authorId: true, threadId: true },
      with: { thread: { columns: { courseId: true } } },
    });
    if (!post) throw new NotFoundException('errors.forumPostNotFound');
    await this.assertCanModify(post.authorId, post.thread.courseId, session);

    await this.deletePostCascade(post.id, post.threadId);
    return { message: 'success.forumPostRemoved' };
  }

  private async deletePostCascade(postId: number, threadId: number) {
    const descendants = await this.collectDescendantIds(postId);
    const allIds = [postId, ...descendants];

    await this.database.transaction(async (tx) => {
      await tx
        .delete(schema.forumVotes)
        .where(
          and(
            eq(schema.forumVotes.targetType, 'post'),
            inArray(schema.forumVotes.targetId, allIds),
          ),
        );
      await tx
        .delete(schema.forumReports)
        .where(
          and(
            eq(schema.forumReports.targetType, 'post'),
            inArray(schema.forumReports.targetId, allIds),
          ),
        );
      await tx
        .delete(schema.forumPosts)
        .where(eq(schema.forumPosts.id, postId));
      await tx
        .update(schema.forumThreads)
        .set({
          replyCount: sql`greatest(${schema.forumThreads.replyCount} - ${allIds.length}, 0)`,
        })
        .where(eq(schema.forumThreads.id, threadId));
    });

    for (const id of allIds) {
      await this.documentsService.deleteForOwner('forum_post', id);
    }
  }

  private async collectDescendantIds(postId: number): Promise<number[]> {
    const collected: number[] = [];
    let frontier = [postId];

    for (let level = 0; level < FORUM_MAX_POST_DEPTH; level++) {
      if (!frontier.length) break;
      const children = await this.database
        .select({ id: schema.forumPosts.id })
        .from(schema.forumPosts)
        .where(inArray(schema.forumPosts.parentId, frontier));
      frontier = children.map((c) => c.id);
      collected.push(...frontier);
    }

    return collected;
  }

  async setVote(
    targetType: VoteTarget,
    targetId: number,
    upvoted: boolean,
    session: UserSession,
  ) {
    const { courseId } = await this.resolveVoteTarget(targetType, targetId);
    await this.requireCourseAccess(courseId, session);

    const table =
      targetType === 'thread' ? schema.forumThreads : schema.forumPosts;

    await this.database.transaction(async (tx) => {
      if (upvoted) {
        const [inserted] = await tx
          .insert(schema.forumVotes)
          .values({ targetType, targetId, userId: session.user.id })
          .onConflictDoNothing()
          .returning({ id: schema.forumVotes.id });
        if (!inserted) return;
        await tx
          .update(table)
          .set({ upvoteCount: sql`${table.upvoteCount} + 1` })
          .where(eq(table.id, targetId));
        return;
      }

      const deleted = await tx
        .delete(schema.forumVotes)
        .where(
          and(
            eq(schema.forumVotes.targetType, targetType),
            eq(schema.forumVotes.targetId, targetId),
            eq(schema.forumVotes.userId, session.user.id),
          ),
        )
        .returning({ id: schema.forumVotes.id });
      if (!deleted.length) return;
      await tx
        .update(table)
        .set({ upvoteCount: sql`greatest(${table.upvoteCount} - 1, 0)` })
        .where(eq(table.id, targetId));
    });

    const [row] = await this.database
      .select({ upvoteCount: table.upvoteCount })
      .from(table)
      .where(eq(table.id, targetId));

    return { upvoteCount: row?.upvoteCount ?? 0, hasUpvoted: upvoted };
  }

  private async resolveVoteTarget(targetType: VoteTarget, targetId: number) {
    if (targetType === 'thread') {
      const thread = await this.database.query.forumThreads.findFirst({
        where: eq(schema.forumThreads.id, targetId),
        columns: { id: true, courseId: true, authorId: true },
      });
      if (!thread) throw new NotFoundException('errors.forumThreadNotFound');
      return { courseId: thread.courseId, authorId: thread.authorId };
    }

    const post = await this.database.query.forumPosts.findFirst({
      where: eq(schema.forumPosts.id, targetId),
      columns: { id: true, authorId: true },
      with: { thread: { columns: { courseId: true } } },
    });
    if (!post) throw new NotFoundException('errors.forumPostNotFound');
    return { courseId: post.thread.courseId, authorId: post.authorId };
  }

  async report(
    targetType: 'thread' | 'post',
    targetId: number,
    dto: CreateReportDto,
    session: UserSession,
  ) {
    const { courseId } = await this.resolveVoteTarget(targetType, targetId);
    await this.requireCourseAccess(courseId, session);

    const [report] = await this.database
      .insert(schema.forumReports)
      .values({
        courseId,
        targetType,
        targetId,
        reporterId: session.user.id,
        reason: dto.reason,
        details: dto.details ?? null,
      })
      .onConflictDoNothing()
      .returning();

    if (report) {
      const course = await this.database.query.courses.findFirst({
        where: eq(schema.courses.id, courseId),
        columns: { title: true, teacherId: true },
      });

      this.eventEmitter.emit('forum.content.reported', {
        reportId: report.id,
        targetType,
        targetId,
        courseId,
        courseTitle: course?.title ?? '',
        teacherId: course?.teacherId ?? null,
        reporterId: session.user.id,
        reason: dto.reason,
      });
    }

    return { message: 'success.forumReportSubmitted' };
  }
}
