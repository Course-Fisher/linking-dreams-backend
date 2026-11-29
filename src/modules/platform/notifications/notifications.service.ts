import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  MessageEvent,
  NotFoundException,
} from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { randomUUID } from 'node:crypto';
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNull,
  ne,
  notInArray,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { interval, merge, Observable, Subject } from 'rxjs';
import { map, filter } from 'rxjs/operators';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { PLATFORM_ORG_SLUG } from '@config/auth';
import { paginate } from '@utils/pagination.util';
import { AuthorizationService } from '@shared/authorization.service';
import { OrganizationService } from '@modules/organization/organization.service';
import { BroadcastNotificationDto } from './dto/broadcast-notification.dto';
import {
  CreateNotificationDto,
  NotificationType,
} from './dto/create-notification.dto';
import { RegisterDeviceTokenDto } from './dto/register-device-token.dto';
import { SetNotificationPreferencesDto } from './dto/set-notification-preferences.dto';
import { UpdateNotificationDto } from './dto/update-notification.dto';
import { PushService } from './push.service';
import { buildDeepLink, resolveTarget } from './notification-target';
import { notificationTitle } from './notification-categories';

type Notification = typeof schema.notifications.$inferSelect;

const DEFAULT_PREFERENCES = {
  pushEnabled: true,
  courseUpdates: true,
  transactionUpdates: true,
  qaUpdates: true,
} as const;

const PUSH_CATEGORY_BY_TYPE: Partial<
  Record<NotificationType, keyof typeof DEFAULT_PREFERENCES>
> = {
  announcement: 'courseUpdates',
  chat_message: 'courseUpdates',
  promotion: 'courseUpdates',
  course_published: 'courseUpdates',
  course_unpublished: 'courseUpdates',
  certificate_issued: 'courseUpdates',
  transaction_initiated: 'transactionUpdates',
  transaction_completed: 'transactionUpdates',
  transaction_rejected: 'transactionUpdates',
  refund_requested: 'transactionUpdates',
  refund_approved: 'transactionUpdates',
  refund_rejected: 'transactionUpdates',
  qa_question: 'qaUpdates',
  qa_answer: 'qaUpdates',
  forum_thread: 'qaUpdates',
  forum_reply: 'qaUpdates',
};

function matchesAnyType(types: NotificationType[]): SQL {
  if (types.length === 0) return sql`false`;
  return inArray(schema.notifications.type, types);
}

export type NotificationAudience = 'student' | 'instructor' | 'admin';

interface NotificationsQueryParams {
  userId?: string;
  type?: NotificationType[];
  isRead?: boolean;
  audience?: NotificationAudience;
  broadcastId?: string;
  page?: number;
  limit?: number;
  sortBy?: 'createdAt' | 'type' | 'isRead';
  sortOrder?: 'asc' | 'desc';
}

function resolveNotificationOrderBy(
  sortBy?: 'createdAt' | 'type' | 'isRead',
  sortOrder?: 'asc' | 'desc',
) {
  const column =
    sortBy === 'type'
      ? schema.notifications.type
      : sortBy === 'isRead'
        ? schema.notifications.isRead
        : schema.notifications.createdAt;
  return sortOrder === 'asc' ? asc(column) : desc(column);
}

const NOTIFICATION_USER_COLUMNS = {
  id: true,
  type: true,
  relatedId: true,
  message: true,
  imageUrl: true,
  isRead: true,
  targetType: true,
  targetCourseId: true,
  targetTab: true,
  targetItemId: true,
  createdAt: true,
} as const;

const NOTIFICATION_STAFF_COLUMNS = {
  ...NOTIFICATION_USER_COLUMNS,
  userId: true,
} as const;

const NOTIFICATION_RECIPIENT_COLUMNS = {
  id: true,
  name: true,
  email: true,
  image: true,
} as const;

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  private readonly bus = new Subject<Notification>();

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly authorizationService: AuthorizationService,
    private readonly pushService: PushService,
    private readonly organizationService: OrganizationService,
  ) {}

  getSseStream(userId: string): Observable<MessageEvent> {
    const notifications$ = this.bus.pipe(
      filter((notification) => notification.userId === userId),
      map((notification) => ({
        data: this.toUserNotification(notification),
        type: 'notification',
      })),
    );

    const heartbeat$ = interval(25_000).pipe(
      map(() => ({ data: '', type: 'heartbeat' })),
    );

    return merge(notifications$, heartbeat$);
  }

  private broadcast(notification: Notification): void {
    this.bus.next(notification);
  }

  private toUserNotification(n: Notification) {
    return {
      id: n.id,
      type: n.type,
      relatedId: n.relatedId,
      message: n.message,
      imageUrl: n.imageUrl,
      isRead: n.isRead,
      createdAt: n.createdAt,
      ...this.withDeepLink(n),
    };
  }

  private withDeepLink(n: {
    type: Notification['type'];
    relatedId: Notification['relatedId'];
    targetType?: Notification['targetType'];
    targetCourseId?: Notification['targetCourseId'];
    targetTab?: Notification['targetTab'];
    targetItemId?: Notification['targetItemId'];
  }) {
    const target = resolveTarget({
      type: n.type,
      relatedId: n.relatedId,
      targetType: n.targetType ?? null,
      targetCourseId: n.targetCourseId ?? null,
      targetTab: n.targetTab ?? null,
      targetItemId: n.targetItemId ?? null,
    });
    return { target, deepLink: buildDeepLink(target) };
  }

  async create(createNotificationDto: CreateNotificationDto) {
    const [notification] = await this.database
      .insert(schema.notifications)
      .values(createNotificationDto)
      .returning();

    if (notification) {
      this.broadcast(notification);
      await this.pushOne(notification);
    }

    return notification;
  }

  private pushOne(notification: Notification): Promise<void> {
    return this.pushMany([notification]);
  }

  private async pushMany(notifications: Notification[]): Promise<void> {
    if (notifications.length === 0) return;

    const userIds = [...new Set(notifications.map((n) => n.userId))];

    const [prefRows, tokenRows] = await Promise.all([
      this.database
        .select()
        .from(schema.notificationPreferences)
        .where(inArray(schema.notificationPreferences.userId, userIds)),
      this.database
        .select({
          userId: schema.deviceTokens.userId,
          token: schema.deviceTokens.token,
        })
        .from(schema.deviceTokens)
        .where(inArray(schema.deviceTokens.userId, userIds)),
    ]);

    const prefsByUser = new Map(prefRows.map((row) => [row.userId, row]));
    const tokensByUser = new Map<string, string[]>();
    for (const row of tokenRows) {
      const existing = tokensByUser.get(row.userId);
      if (existing) existing.push(row.token);
      else tokensByUser.set(row.userId, [row.token]);
    }

    const deadTokens = new Set<string>();

    for (const notification of notifications) {
      const prefs = prefsByUser.get(notification.userId) ?? DEFAULT_PREFERENCES;
      if (!prefs.pushEnabled) continue;

      const category = PUSH_CATEGORY_BY_TYPE[notification.type];
      if (category && !prefs[category]) continue;

      const tokens = tokensByUser.get(notification.userId);
      if (!tokens || tokens.length === 0) continue;

      const { target, deepLink } = this.withDeepLink(notification);

      const result = await this.pushService.sendToTokens(
        tokens,
        {
          title: notificationTitle(notification.type),
          body: notification.message,
          ...(notification.imageUrl ? { imageUrl: notification.imageUrl } : {}),
        },
        {
          notificationId: String(notification.id),
          type: notification.type,
          ...(notification.imageUrl ? { imageUrl: notification.imageUrl } : {}),
          ...(target
            ? {
                targetType: target.type,
                targetId: String(target.id),
                ...(target.courseId !== null
                  ? { courseId: String(target.courseId) }
                  : {}),
                ...(target.tab ? { tab: target.tab } : {}),
                ...(target.itemId !== null
                  ? { itemId: String(target.itemId) }
                  : {}),
              }
            : {}),
          ...(deepLink ? { deepLink } : {}),
        },
      );

      for (const token of result.invalidTokens) deadTokens.add(token);

      if (result.successCount === 0 && result.failureCount > 0) {
        this.logger.warn(
          `No device reachable for user ${notification.userId} ` +
            `(notification ${notification.id}, type ${notification.type})`,
        );
      }
    }

    await this.pruneDeadTokens([...deadTokens]);
  }

  private async pruneDeadTokens(tokens: string[]): Promise<void> {
    if (tokens.length === 0) return;

    try {
      await this.database
        .delete(schema.deviceTokens)
        .where(inArray(schema.deviceTokens.token, tokens));
      this.logger.log(`Pruned ${tokens.length} unreachable device token(s)`);
    } catch (error) {
      this.logger.error('Failed to prune device tokens', error as Error);
    }
  }

  private async getPreferencesRow(userId: string) {
    const row = await this.database.query.notificationPreferences.findFirst({
      where: eq(schema.notificationPreferences.userId, userId),
    });
    return row ?? DEFAULT_PREFERENCES;
  }

  async getPreferences(session: UserSession) {
    return this.getPreferencesRow(session.user.id);
  }

  async setPreferences(
    dto: SetNotificationPreferencesDto,
    session: UserSession,
  ) {
    const [updated] = await this.database
      .insert(schema.notificationPreferences)
      .values({ userId: session.user.id, ...dto })
      .onConflictDoUpdate({
        target: schema.notificationPreferences.userId,
        set: { ...dto, updatedAt: new Date() },
      })
      .returning();

    return updated;
  }

  async registerDeviceToken(dto: RegisterDeviceTokenDto, session: UserSession) {
    const [registered] = await this.database
      .insert(schema.deviceTokens)
      .values({
        userId: session.user.id,
        token: dto.token,
        platform: dto.platform,
      })
      .onConflictDoUpdate({
        target: schema.deviceTokens.token,
        set: { userId: session.user.id, platform: dto.platform },
      })
      .returning();

    return registered;
  }

  async unregisterDeviceToken(token: string, session: UserSession) {
    await this.database
      .delete(schema.deviceTokens)
      .where(
        and(
          eq(schema.deviceTokens.token, token),
          eq(schema.deviceTokens.userId, session.user.id),
        ),
      );

    return { success: true };
  }

  async createMany(
    notifications: CreateNotificationDto[],
    broadcastId?: string,
  ) {
    if (notifications.length === 0) return [];

    const created = await this.database
      .insert(schema.notifications)
      .values(
        broadcastId
          ? notifications.map((n) => ({ ...n, broadcastId }))
          : notifications,
      )
      .returning();

    for (const notification of created) {
      this.broadcast(notification);
    }

    await this.pushMany(created);

    return created;
  }

  private async resolveAudience(
    dto: BroadcastNotificationDto,
  ): Promise<string[]> {
    switch (dto.audience) {
      case 'students':
        return [...new Set(dto.studentIds ?? [])];

      case 'course': {
        if (dto.courseId === undefined) return [];
        const rows = await this.database
          .selectDistinct({ studentId: schema.enrollments.studentId })
          .from(schema.enrollments)
          .where(eq(schema.enrollments.courseId, dto.courseId));
        return rows.map((r) => r.studentId);
      }

      case 'category': {
        if (dto.categoryId === undefined) return [];
        const courses = await this.database
          .select({ id: schema.courses.id })
          .from(schema.courses)
          .where(eq(schema.courses.categoryId, dto.categoryId));
        if (courses.length === 0) return [];
        const rows = await this.database
          .selectDistinct({ studentId: schema.enrollments.studentId })
          .from(schema.enrollments)
          .where(
            inArray(
              schema.enrollments.courseId,
              courses.map((c) => c.id),
            ),
          );
        return rows.map((r) => r.studentId);
      }

      case 'instructor': {
        if (!dto.instructorId) return [];
        const courses = await this.database
          .select({ id: schema.courses.id })
          .from(schema.courses)
          .where(eq(schema.courses.teacherId, dto.instructorId));
        if (courses.length === 0) return [];
        const rows = await this.database
          .selectDistinct({ studentId: schema.enrollments.studentId })
          .from(schema.enrollments)
          .where(
            inArray(
              schema.enrollments.courseId,
              courses.map((c) => c.id),
            ),
          );
        return rows.map((r) => r.studentId);
      }

      case 'all_students': {
        const rows = await this.database
          .select({ id: schema.user.id })
          .from(schema.user)
          .where(
            and(
              or(
                isNull(schema.user.accountType),
                ne(schema.user.accountType, 'instructor'),
              ),
              notInArray(schema.user.id, this.platformMemberUserIdsSubquery()),
            ),
          );
        return rows.map((r) => r.id);
      }

      case 'all_instructors': {
        const rows = await this.database
          .select({ id: schema.user.id })
          .from(schema.user)
          .where(
            and(
              eq(schema.user.accountType, 'instructor'),
              notInArray(schema.user.id, this.platformMemberUserIdsSubquery()),
            ),
          );
        return rows.map((r) => r.id);
      }

      case 'unenrolled': {
        const enrolled = await this.database
          .selectDistinct({ studentId: schema.enrollments.studentId })
          .from(schema.enrollments);
        const enrolledIds = enrolled.map((r) => r.studentId);

        const rows = await this.database
          .select({ id: schema.user.id })
          .from(schema.user)
          .where(
            and(
              or(
                isNull(schema.user.accountType),
                ne(schema.user.accountType, 'instructor'),
              ),
              notInArray(schema.user.id, this.platformMemberUserIdsSubquery()),
              enrolledIds.length > 0
                ? notInArray(schema.user.id, enrolledIds)
                : undefined,
            ),
          );
        return rows.map((r) => r.id);
      }
    }
  }

  async sendBroadcast(dto: BroadcastNotificationDto) {
    const userIds = await this.resolveAudience(dto);
    if (userIds.length === 0) {
      throw new BadRequestException(
        'No students match this audience, nothing was sent.',
      );
    }

    const broadcastId = randomUUID();

    const created = await this.createMany(
      userIds.map((userId) => ({
        userId,
        type: dto.type,
        message: dto.message,
        imageUrl: dto.imageUrl,
        relatedId: dto.courseId,
        targetType: dto.courseId !== undefined ? 'course' : undefined,
      })),
      broadcastId,
    );

    return { count: created.length };
  }

  getStaffUserIdsForCourse(courseId: number): Promise<string[]> {
    return this.organizationService.getPlatformUserIdsWithPermissionForCourse(
      'courses',
      'read',
      courseId,
    );
  }

  async notifyAdmins(
    notification: Pick<
      CreateNotificationDto,
      | 'type'
      | 'message'
      | 'relatedId'
      | 'targetType'
      | 'targetCourseId'
      | 'targetTab'
      | 'targetItemId'
    >,
    permission: { resource: string; action: string },
  ): Promise<string[]> {
    const adminUserIds =
      await this.organizationService.getPlatformUserIdsWithPermission(
        permission.resource,
        permission.action,
      );

    await this.createMany(
      adminUserIds.map((userId) => ({ ...notification, userId })),
    );

    return adminUserIds;
  }

  async findAllForUser(session: UserSession, params: NotificationsQueryParams) {
    const { type, isRead, page = 1, limit = 10 } = params;

    const offset = (page - 1) * limit;

    const conditions: (SQL | undefined)[] = [
      eq(schema.notifications.userId, session.user.id),
    ];
    if (type) conditions.push(matchesAnyType(type));
    if (isRead !== undefined)
      conditions.push(eq(schema.notifications.isRead, isRead));
    const whereCondition = and(...conditions);

    const notifications = await this.database.query.notifications.findMany({
      columns: NOTIFICATION_USER_COLUMNS,
      where: whereCondition,
      orderBy: desc(schema.notifications.createdAt),
      limit: limit + 1,
      offset,
    });

    return paginate(
      notifications.map((n) => ({ ...n, ...this.withDeepLink(n) })),
      limit,
      page,
    );
  }

  private platformMemberUserIdsSubquery() {
    return this.database
      .select({ userId: schema.member.userId })
      .from(schema.member)
      .innerJoin(
        schema.organization,
        eq(schema.member.organizationId, schema.organization.id),
      )
      .where(eq(schema.organization.slug, PLATFORM_ORG_SLUG));
  }

  private audienceCondition(audience: NotificationAudience): SQL {
    const recipientIsInstructor = eq(schema.user.accountType, 'instructor');
    const recipientIsStaff = inArray(
      schema.user.id,
      this.platformMemberUserIdsSubquery(),
    );

    const matches =
      audience === 'admin'
        ? recipientIsStaff
        : audience === 'instructor'
          ? and(
              recipientIsInstructor,
              notInArray(schema.user.id, this.platformMemberUserIdsSubquery()),
            )!
          : and(
              or(
                isNull(schema.user.accountType),
                ne(schema.user.accountType, 'instructor'),
              ),
              notInArray(schema.user.id, this.platformMemberUserIdsSubquery()),
            )!;

    return inArray(
      schema.notifications.userId,
      this.database
        .select({ id: schema.user.id })
        .from(schema.user)
        .where(matches),
    );
  }

  async findAllForAdmin(params: NotificationsQueryParams) {
    const {
      userId,
      type,
      isRead,
      audience,
      broadcastId,
      page = 1,
      limit = 10,
      sortBy,
      sortOrder,
    } = params;

    const offset = (page - 1) * limit;

    const conditions: (SQL | undefined)[] = [];
    if (userId) conditions.push(eq(schema.notifications.userId, userId));
    if (type) conditions.push(matchesAnyType(type));
    if (audience) conditions.push(this.audienceCondition(audience));
    if (broadcastId)
      conditions.push(eq(schema.notifications.broadcastId, broadcastId));
    if (isRead !== undefined)
      conditions.push(eq(schema.notifications.isRead, isRead));
    const whereCondition =
      conditions.length > 0 ? and(...conditions) : undefined;

    if (broadcastId) {
      const notifications = await this.database.query.notifications.findMany({
        columns: NOTIFICATION_STAFF_COLUMNS,
        with: { user: { columns: NOTIFICATION_RECIPIENT_COLUMNS } },
        where: whereCondition,
        orderBy: resolveNotificationOrderBy(sortBy, sortOrder),
        limit: limit + 1,
        offset,
      });

      return paginate(
        notifications.map((n) => ({ ...n, ...this.withDeepLink(n) })),
        limit,
        page,
      );
    }

    const groupKey = sql<string>`coalesce(${schema.notifications.broadcastId}, ${schema.notifications.id}::text)`;

    const groupOrderExpr =
      sortBy === 'type'
        ? sql`max(${schema.notifications.type}::text)`
        : sortBy === 'isRead'
          ? sql`bool_and(${schema.notifications.isRead})`
          : sql`max(${schema.notifications.createdAt})`;

    const groupRows = await this.database
      .select({
        groupKey,
        representativeId: sql<number>`max(${schema.notifications.id})`,
        recipientCount: sql<number>`count(*)::int`,
        unreadCount: sql<number>`count(*) filter (where ${schema.notifications.isRead} = false)::int`,
      })
      .from(schema.notifications)
      .where(whereCondition)
      .groupBy(groupKey)
      .orderBy(sortOrder === 'asc' ? asc(groupOrderExpr) : desc(groupOrderExpr))
      .limit(limit + 1)
      .offset(offset);

    const ids = groupRows.map((g) => g.representativeId);
    const representatives = ids.length
      ? await this.database.query.notifications.findMany({
          columns: NOTIFICATION_STAFF_COLUMNS,
          with: { user: { columns: NOTIFICATION_RECIPIENT_COLUMNS } },
          where: inArray(schema.notifications.id, ids),
        })
      : [];
    const byId = new Map(representatives.map((r) => [r.id, r]));

    const grouped = groupRows
      .map((g) => {
        const representative = byId.get(g.representativeId);
        if (!representative) return undefined;
        return {
          ...representative,
          ...this.withDeepLink(representative),
          recipientCount: g.recipientCount,
          unreadCount: g.unreadCount,
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== undefined);

    return paginate(grouped, limit, page);
  }

  async getUnreadCount(session: UserSession) {
    const [result] = await this.database
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.notifications)
      .where(
        and(
          eq(schema.notifications.userId, session.user.id),
          eq(schema.notifications.isRead, false),
        ),
      );

    return { unreadCount: Number(result?.count ?? 0) };
  }

  async getUnreadCountsByType(session: UserSession) {
    const rows = await this.database
      .select({
        type: schema.notifications.type,
        count: sql<number>`count(*)::int`,
      })
      .from(schema.notifications)
      .where(
        and(
          eq(schema.notifications.userId, session.user.id),
          eq(schema.notifications.isRead, false),
        ),
      )
      .groupBy(schema.notifications.type);

    return {
      counts: Object.fromEntries(
        rows.map((row) => [row.type, Number(row.count)]),
      ) as Record<string, number>,
    };
  }

  async findOneForUser(id: number, session: UserSession) {
    const notification = await this.database.query.notifications.findFirst({
      where: and(
        eq(schema.notifications.id, id),
        eq(schema.notifications.userId, session.user.id),
      ),
    });

    if (!notification) {
      throw new NotFoundException();
    }

    return { ...notification, ...this.withDeepLink(notification) };
  }

  async findOneForAdmin(id: number) {
    const notification = await this.database.query.notifications.findFirst({
      where: eq(schema.notifications.id, id),
    });

    if (!notification) {
      throw new NotFoundException();
    }

    return { ...notification, ...this.withDeepLink(notification) };
  }

  async markAsRead(id: number, session: UserSession) {
    await this.findOneForUser(id, session);

    const [updated] = await this.database
      .update(schema.notifications)
      .set({ isRead: true })
      .where(
        and(
          eq(schema.notifications.id, id),
          eq(schema.notifications.userId, session.user.id),
        ),
      )
      .returning();

    return updated;
  }

  async markTypesAsRead(types: NotificationType[], session: UserSession) {
    const updated = await this.database
      .update(schema.notifications)
      .set({ isRead: true })
      .where(
        and(
          eq(schema.notifications.userId, session.user.id),
          eq(schema.notifications.isRead, false),
          matchesAnyType(types),
        ),
      )
      .returning({ id: schema.notifications.id });

    return { updated: updated.length };
  }

  async markAllAsRead(session: UserSession) {
    await this.database
      .update(schema.notifications)
      .set({ isRead: true })
      .where(
        and(
          eq(schema.notifications.userId, session.user.id),
          eq(schema.notifications.isRead, false),
        ),
      );

    return { success: true };
  }

  async update(id: number, updateNotificationDto: UpdateNotificationDto) {
    const [notification] = await this.database
      .select()
      .from(schema.notifications)
      .where(eq(schema.notifications.id, id))
      .limit(1);

    if (!notification) {
      throw new NotFoundException();
    }

    const [updated] = await this.database
      .update(schema.notifications)
      .set(updateNotificationDto)
      .where(eq(schema.notifications.id, id))
      .returning();

    return updated;
  }

  async remove(id: number): Promise<{ success: boolean }> {
    const [notification] = await this.database
      .select()
      .from(schema.notifications)
      .where(eq(schema.notifications.id, id))
      .limit(1);

    if (!notification) {
      throw new NotFoundException();
    }

    await this.database
      .delete(schema.notifications)
      .where(eq(schema.notifications.id, id));

    return { success: true };
  }
}
