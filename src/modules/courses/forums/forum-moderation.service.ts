import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, desc, eq, inArray, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { AuthorizationService } from '@shared/authorization.service';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { InstructorContextService } from '@shared/instructor-context.service';
import { paginate } from '@utils/pagination.util';
import { ForumsService } from './forums.service';
import { HideContentDto } from './dto/hide-content.dto';
import { ModerateThreadDto } from './dto/moderate-thread.dto';
import { ReportsQueryDto } from './dto/reports-query.dto';
import { ResolveReportDto } from './dto/resolve-report.dto';

@Injectable()
export class ForumModerationService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly authorization: AuthorizationService,
    private readonly instructorContext: InstructorContextService,
    private readonly eventEmitter: EventEmitter2,
    private readonly forumsService: ForumsService,
  ) {}

  async moderateThread(
    id: number,
    dto: ModerateThreadDto,
    session: UserSession,
  ) {
    const thread = await this.requireThread(id);
    await this.courseOwnership.assertCourseOwnership(thread.courseId, session);

    const [updated] = await this.database
      .update(schema.forumThreads)
      .set({
        ...(dto.isPinned !== undefined ? { isPinned: dto.isPinned } : {}),
        ...(dto.isLocked !== undefined ? { isLocked: dto.isLocked } : {}),
      })
      .where(eq(schema.forumThreads.id, id))
      .returning();

    return updated;
  }

  async hideThread(id: number, dto: HideContentDto, session: UserSession) {
    const thread = await this.requireThread(id);
    await this.courseOwnership.assertCourseOwnership(thread.courseId, session);

    const [updated] = await this.database
      .update(schema.forumThreads)
      .set(this.hidePatch(dto, session))
      .where(eq(schema.forumThreads.id, id))
      .returning();

    this.emitHidden(
      dto,
      'thread',
      id,
      thread.courseId,
      thread.authorId,
      session,
    );
    return updated;
  }

  async hidePost(id: number, dto: HideContentDto, session: UserSession) {
    const post = await this.requirePost(id);
    await this.courseOwnership.assertCourseOwnership(
      post.thread.courseId,
      session,
    );

    const [updated] = await this.database
      .update(schema.forumPosts)
      .set(this.hidePatch(dto, session))
      .where(eq(schema.forumPosts.id, id))
      .returning();

    this.emitHidden(
      dto,
      'post',
      id,
      post.thread.courseId,
      post.authorId,
      session,
    );
    return updated;
  }

  async findReports(query: ReportsQueryDto, session: UserSession) {
    const { page = 1, limit = 10 } = query;
    const offset = (page - 1) * limit;

    const conditions: SQL[] = [];
    if (query.status) {
      conditions.push(eq(schema.forumReports.status, query.status));
    }

    if (!this.authorization.isAdmin(session)) {
      const courseIds = await this.ownedCourseIds(session);
      if (!courseIds.length) return paginate([], limit, page);
      conditions.push(inArray(schema.forumReports.courseId, courseIds));
    }
    if (query.courseId !== undefined) {
      await this.courseOwnership.assertCourseOwnership(query.courseId, session);
      conditions.push(eq(schema.forumReports.courseId, query.courseId));
    }

    const rows = await this.database.query.forumReports.findMany({
      where: conditions.length ? and(...conditions) : undefined,
      orderBy: [desc(schema.forumReports.createdAt)],
      limit: limit + 1,
      offset,
      with: {
        course: { columns: { id: true, title: true } },
        reporter: { columns: { id: true, name: true, image: true } },
        resolvedBy: { columns: { id: true, name: true } },
      },
    });

    const withTargets = await this.attachTargets(rows);
    return paginate(withTargets, limit, page);
  }

  async resolveReport(id: number, dto: ResolveReportDto, session: UserSession) {
    const report = await this.database.query.forumReports.findFirst({
      where: eq(schema.forumReports.id, id),
    });
    if (!report) throw new NotFoundException('errors.forumReportNotFound');
    await this.courseOwnership.assertCourseOwnership(report.courseId, session);

    if (dto.action === 'hide') {
      const hideDto: HideContentDto = { isHidden: true, reason: dto.note };
      if (report.targetType === 'thread') {
        await this.hideThread(report.targetId, hideDto, session);
      } else {
        await this.hidePost(report.targetId, hideDto, session);
      }
    }

    if (dto.action === 'delete') {
      if (report.targetType === 'thread') {
        await this.forumsService.removeThread(report.targetId, session);
      } else {
        await this.forumsService.removePost(report.targetId, session);
      }
      return { message: 'success.forumReportResolved' };
    }

    const [updated] = await this.database
      .update(schema.forumReports)
      .set({
        status: dto.action === 'dismiss' ? 'dismissed' : 'actioned',
        resolvedById: session.user.id,
        resolvedAt: new Date(),
        resolutionNote: dto.note ?? null,
      })
      .where(eq(schema.forumReports.id, id))
      .returning();

    return updated;
  }

  async removeReport(id: number, session: UserSession) {
    const report = await this.database.query.forumReports.findFirst({
      where: eq(schema.forumReports.id, id),
      columns: { id: true, courseId: true },
    });
    if (!report) throw new NotFoundException('errors.forumReportNotFound');
    await this.courseOwnership.assertCourseOwnership(report.courseId, session);

    await this.database
      .delete(schema.forumReports)
      .where(eq(schema.forumReports.id, id));
    return { message: 'success.forumReportRemoved' };
  }

  private hidePatch(dto: HideContentDto, session: UserSession) {
    return dto.isHidden
      ? {
          isHidden: true,
          hiddenById: session.user.id,
          hiddenAt: new Date(),
          hiddenReason: dto.reason ?? null,
        }
      : {
          isHidden: false,
          hiddenById: null,
          hiddenAt: null,
          hiddenReason: null,
        };
  }

  private emitHidden(
    dto: HideContentDto,
    targetType: 'thread' | 'post',
    targetId: number,
    courseId: number,
    contentAuthorId: string,
    session: UserSession,
  ) {
    if (!dto.isHidden) return;
    this.eventEmitter.emit('forum.content.hidden', {
      targetType,
      targetId,
      courseId,
      contentAuthorId,
      moderatorId: session.user.id,
      moderatorName: session.user.name,
      reason: dto.reason ?? null,
    });
  }

  private async requireThread(id: number) {
    const thread = await this.database.query.forumThreads.findFirst({
      where: eq(schema.forumThreads.id, id),
      columns: { id: true, courseId: true, authorId: true },
    });
    if (!thread) throw new NotFoundException('errors.forumThreadNotFound');
    return thread;
  }

  private async requirePost(id: number) {
    const post = await this.database.query.forumPosts.findFirst({
      where: eq(schema.forumPosts.id, id),
      columns: { id: true, authorId: true },
      with: { thread: { columns: { courseId: true } } },
    });
    if (!post) throw new NotFoundException('errors.forumPostNotFound');
    return post;
  }

  private async ownedCourseIds(session: UserSession) {
    const instructorId = this.instructorContext.tryResolveInstructorId(session);
    if (!instructorId) return [];

    const courses = await this.database
      .select({ id: schema.courses.id })
      .from(schema.courses)
      .where(eq(schema.courses.teacherId, instructorId));
    return courses.map((c) => c.id);
  }

  private async attachTargets<
    T extends { targetType: 'thread' | 'post'; targetId: number },
  >(rows: T[]) {
    const threadIds = rows
      .filter((r) => r.targetType === 'thread')
      .map((r) => r.targetId);
    const postIds = rows
      .filter((r) => r.targetType === 'post')
      .map((r) => r.targetId);

    const [threads, posts] = await Promise.all([
      threadIds.length
        ? this.database.query.forumThreads.findMany({
            where: inArray(schema.forumThreads.id, threadIds),
            columns: { id: true, title: true, body: true, isHidden: true },
            with: { author: { columns: { id: true, name: true } } },
          })
        : Promise.resolve([]),
      postIds.length
        ? this.database.query.forumPosts.findMany({
            where: inArray(schema.forumPosts.id, postIds),
            columns: {
              id: true,
              body: true,
              isHidden: true,
              threadId: true,
            },
            with: { author: { columns: { id: true, name: true } } },
          })
        : Promise.resolve([]),
    ]);

    // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
    const threadById = new Map(threads.map((t) => [t.id, t] as const));
    // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
    const postById = new Map(posts.map((p) => [p.id, p] as const));

    return rows.map((row) => ({
      ...row,
      target:
        row.targetType === 'thread'
          ? (threadById.get(row.targetId) ?? null)
          : (postById.get(row.targetId) ?? null),
    }));
  }
}
