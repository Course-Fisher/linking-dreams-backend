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
  gte,
  inArray,
  lt,
  lte,
  ne,
  notInArray,
  sql,
} from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { sanitizeRichText } from '@utils/rich-text.util';
import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { parseRangeEnd, parseRangeStart } from '@utils/date-range.util';
import { paginate } from '@utils/pagination.util';
import type { MemberScopeService } from '@shared/member-scope.service';
import { AuthorizationService } from '@shared/authorization.service';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import {
  ACCESS_STATUSES,
  StudentCourseAccessService,
} from '@shared/student-course-access.service';
import { CreateCourseModuleDto } from './dto/create-course-module.dto';
import { UpdateCourseModuleDto } from './dto/update-course-module.dto';
import { PriceSplitDto } from './dto/price-split.dto';
import { SetModuleBundlesDto } from './dto/set-module-bundles.dto';
import { UpdateModuleOfferDto } from './dto/update-module-offer.dto';
import { RespondToOfferDto } from './dto/respond-to-offer.dto';
import { findPendingPayment } from '@modules/commerce/enrollments/enrollment-state';
import { computeBundleLocks } from '@modules/commerce/enrollments/bundle-order';
import { isSlotType, visibleToStudents } from './module-type.util';

type ModuleType = 'regular' | 'offer' | 'payment' | 'notification' | 'ad';

const COURSE_SCHEDULE_COLUMNS = {
  startTime: true,
  endTime: true,
} as const;

type CourseScheduleRow = { startTime: Date | null; endTime: Date | null };

type LiveWindow = { liveStartedAt: Date | null; liveEndedAt: Date | null };

function startOfDay(date: Date): Date {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  return day;
}

function toDate(value: string | Date | null | undefined): Date | null {
  if (value === null || value === undefined) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export type LiveState = 'upcoming' | 'live' | 'completed' | 'cancelled';

export function deriveLiveState(m: {
  status: string;
  liveStartedAt: Date | null;
  liveEndedAt: Date | null;
}): LiveState {
  if (m.status === 'cancelled') return 'cancelled';
  if (m.status === 'completed') return 'completed';
  if (m.status === 'live') return 'live';
  return 'upcoming';
}

// The link opens at the scheduled start (or when the teacher starts early) and closes at the scheduled end.
export function isJoinWindowOpen(
  m: {
    status: string;
    liveStartedAt: Date | null;
    liveEndedAt: Date | null;
  },
  now = new Date(),
): boolean {
  if (m.status === 'cancelled' || m.status === 'completed') return false;
  if (m.status === 'live') return true;
  if (!m.liveStartedAt || now < m.liveStartedAt) return false;
  return !m.liveEndedAt || now < m.liveEndedAt;
}

@Injectable()
export class CourseModulesService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly studentAccess: StudentCourseAccessService,
    private readonly authorizationService: AuthorizationService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async getModuleOrThrow(moduleId: number) {
    const courseModule = await this.database.query.courseModules.findFirst({
      where: eq(schema.courseModules.id, moduleId),
    });
    if (!courseModule) throw new NotFoundException('Module not found');
    return courseModule;
  }

  async resolveModuleCourseId(moduleId: number): Promise<number> {
    return (await this.getModuleOrThrow(moduleId)).courseId;
  }

  private async getCourseSchedule(courseId: number) {
    return this.database.query.courses.findFirst({
      where: eq(schema.courses.id, courseId),
      columns: COURSE_SCHEDULE_COLUMNS,
    });
  }

  private resolveEffectivePrice(course: {
    price: string | null;
    discountedPrice: string | null;
  }): number {
    const listPrice = Number(course.price ?? 0);
    const discounted = Number(course.discountedPrice ?? 0);
    return discounted > 0 && discounted < listPrice ? discounted : listPrice;
  }

  private resolveWindow(
    dto: Pick<CreateCourseModuleDto, 'liveStartedAt' | 'liveEndedAt'>,
    current: LiveWindow = { liveStartedAt: null, liveEndedAt: null },
  ): LiveWindow {
    return {
      liveStartedAt:
        dto.liveStartedAt !== undefined
          ? toDate(dto.liveStartedAt)
          : current.liveStartedAt,
      liveEndedAt:
        dto.liveEndedAt !== undefined
          ? toDate(dto.liveEndedAt)
          : current.liveEndedAt,
    };
  }

  private assertWithinCourseWindow(
    window: LiveWindow,
    course: CourseScheduleRow | undefined,
  ) {
    const { liveStartedAt: startTime, liveEndedAt: endTime } = window;

    if (startTime && endTime && startTime >= endTime) {
      throw new BadRequestException('A class must end after it starts');
    }

    const courseStart = course?.startTime ?? null;
    const courseEnd = course?.endTime ?? null;

    for (const at of [startTime, endTime]) {
      if (!at) continue;
      if (courseStart && startOfDay(at) < startOfDay(courseStart)) {
        throw new BadRequestException(
          'A class cannot be scheduled before the course starts',
        );
      }
      if (courseEnd && startOfDay(at) > startOfDay(courseEnd)) {
        throw new BadRequestException(
          'A class cannot be scheduled after the course ends',
        );
      }
    }
  }

  async create(
    courseId: number,
    dto: CreateCourseModuleDto,
    session: UserSession,
    type: ModuleType = 'regular',
  ) {
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const [{ maxOrder }] = await this.database
      .select({
        maxOrder: sql<number>`COALESCE(MAX(${schema.courseModules.order}), 0)::int`,
      })
      .from(schema.courseModules)
      .where(eq(schema.courseModules.courseId, courseId))
      .limit(1);

    const {
      price,
      type: _ignoredType,
      offerData,
      liveStartedAt: _liveStartedAt,
      liveEndedAt: _liveEndedAt,
      shiftFollowingClasses,
      ...rest
    } = dto;

    const schedule =
      type === 'notification'
        ? { liveStartedAt: toDate(dto.liveStartedAt), liveEndedAt: null }
        : isSlotType(type)
          ? { liveStartedAt: null, liveEndedAt: null }
          : this.resolveWindow(dto);
    if (!isSlotType(type)) {
      this.assertWithinCourseWindow(
        schedule,
        await this.getCourseSchedule(courseId),
      );
    }

    const [created] = await this.database
      .insert(schema.courseModules)
      .values({
        ...rest,
        description: sanitizeRichText(rest.description),
        ...schedule,
        courseId,
        type,
        offerData: isSlotType(type) ? (offerData ?? null) : null,
        order: maxOrder + 1,
        price: price !== undefined ? String(price) : null,
        createdBy: session.user.id,
        isAdminCreated: this.authorizationService.isAdmin(session),
      })
      .returning();

    if (created.isPublished) {
      await this.emitPublished(created, session.user.id);
      await this.grantTrialAccess(courseId, this.database);
    }

    if (shiftFollowingClasses) {
      await this.shiftClassesForNotice(created);
    }

    return created;
  }

  async findAllForInstructor(
    courseId: number,
    session: UserSession,
    params: { page?: number; limit?: number },
  ) {
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const { page = 1, limit = 10 } = params;
    const offset = (page - 1) * limit;

    const rows = await this.database.query.courseModules.findMany({
      where: eq(schema.courseModules.courseId, courseId),
      orderBy: asc(schema.courseModules.order),
      limit: limit + 1,
      offset,
    });

    return paginate(rows, limit, page);
  }

  async findAllForStudent(courseId: number, session: UserSession) {
    const [
      accessibleIds,
      rows,
      responses,
      bundles,
      enrolled,
      fullAccess,
      course,
    ] = await Promise.all([
      this.studentAccess.getAccessibleModuleIds(courseId, session.user.id),
      this.database.query.courseModules.findMany({
        where: and(
          eq(schema.courseModules.courseId, courseId),
          visibleToStudents(),
        ),
        orderBy: asc(schema.courseModules.order),
        columns: {
          id: true,
          bundleId: true,
          order: true,
          title: true,
          description: true,
          type: true,
          offerData: true,
          liveStartedAt: true,
          liveEndedAt: true,
          status: true,
          isAdminCreated: true,
          cancellationReason: true,
          locationName: true,
          reportingTime: true,
          joinClassUrl: true,
        },
      }),
      this.database.query.moduleOfferResponses.findMany({
        where: and(
          eq(schema.moduleOfferResponses.courseId, courseId),
          eq(schema.moduleOfferResponses.studentId, session.user.id),
        ),
        columns: { moduleId: true },
      }),
      this.database.query.moduleBundles.findMany({
        where: eq(schema.moduleBundles.courseId, courseId),
        columns: { id: true, order: true },
      }),
      this.studentAccess.isEnrolled(courseId, session.user.id),
      this.studentAccess.hasFullCourseAccess(courseId, session.user.id),
      this.database.query.courses.findFirst({
        where: eq(schema.courses.id, courseId),
        columns: {
          isFree: true,
          type: true,
          defaultLocation: true,
          defaultReportingTime: true,
        },
      }),
    ]);

    const isPhysical =
      course?.type === 'physical' || course?.type === 'offline';
    const visibleRows = rows.filter((m) => m.type !== 'offer' || enrolled);
    const isModuleUnlocked = (m: (typeof rows)[number]) =>
      isSlotType(m.type) ? enrolled || fullAccess : accessibleSet.has(m.id);
    const canJoinModule = (m: (typeof rows)[number]) =>
      !isPhysical &&
      m.type === 'regular' &&
      isJoinWindowOpen(m) &&
      !!m.joinClassUrl?.trim();

    const accessibleSet = new Set(accessibleIds);
    const responded = new Set(responses.map((r) => r.moduleId));
    const bundleOrder = new Map(bundles.map((b) => [b.id, b.order]));

    const ordered = [...visibleRows].sort((a, b) => {
      if (a.order !== b.order) return a.order - b.order;
      const aBundle =
        a.bundleId === null ? undefined : bundleOrder.get(a.bundleId);
      const bBundle =
        b.bundleId === null ? undefined : bundleOrder.get(b.bundleId);
      if (aBundle !== bBundle) {
        if (aBundle === undefined) return 1;
        if (bBundle === undefined) return -1;
        return aBundle - bBundle;
      }
      return a.id - b.id;
    });

    const classes = ordered.filter((m) => m.type === 'regular');
    const currentId = (
      classes.find((m) => deriveLiveState(m) === 'live') ??
      classes.find((m) => deriveLiveState(m) === 'upcoming')
    )?.id;

    return ordered.map((m) => ({
      id: m.id,
      bundleId: m.bundleId,
      title: m.title,
      description: m.description,
      type: m.type,
      offerData: isModuleUnlocked(m) ? m.offerData : null,
      liveStartedAt: m.liveStartedAt,
      liveEndedAt: m.liveEndedAt,
      status: m.status,
      liveState: deriveLiveState(m),
      canJoin: canJoinModule(m),
      isPhysical: isPhysical && m.type === 'regular',
      location:
        isPhysical && m.type === 'regular'
          ? (m.locationName ?? course?.defaultLocation ?? null)
          : null,
      reportingTime:
        isPhysical && m.type === 'regular'
          ? (m.reportingTime ?? course?.defaultReportingTime ?? null)
          : null,
      order: m.order,
      isAdminCreated: m.isAdminCreated,
      cancellationReason: m.cancellationReason,
      isUnlocked: isModuleUnlocked(m),
      isCurrent: m.id === currentId,
      hasResponded: m.type === 'offer' ? responded.has(m.id) : undefined,
    }));
  }

  async findOneForInstructor(moduleId: number, session: UserSession) {
    const courseModule = await this.getModuleOrThrow(moduleId);
    await this.courseOwnership.assertCourseOwnership(
      courseModule.courseId,
      session,
    );
    return courseModule;
  }

  async findOneForStudent(moduleId: number, session: UserSession) {
    const courseModule = await this.database.query.courseModules.findFirst({
      where: and(eq(schema.courseModules.id, moduleId), visibleToStudents()),
      columns: {
        id: true,
        courseId: true,
        title: true,
        description: true,
        type: true,
        offerData: true,
        joinClassUrl: true,
        recordedClassUrl: true,
        liveStartedAt: true,
        liveEndedAt: true,
        status: true,
        isAdminCreated: true,
        cancellationReason: true,
        locationName: true,
        reportingTime: true,
      },
    });
    if (!courseModule) throw new NotFoundException();

    const hasAccess = await this.hasStudentModuleAccess(
      courseModule,
      session.user.id,
    );
    if (!hasAccess) {
      throw new ForbiddenException('You do not have access to this module');
    }

    const { courseId, locationName, reportingTime, ...rawModule } =
      courseModule;
    const liveState = deriveLiveState(rawModule);
    const parent = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, courseId),
      columns: {
        type: true,
        defaultLocation: true,
        defaultReportingTime: true,
      },
    });
    const isPhysical =
      (parent?.type === 'physical' || parent?.type === 'offline') &&
      courseModule.type === 'regular';
    const canJoin =
      !isPhysical &&
      courseModule.type === 'regular' &&
      isJoinWindowOpen(rawModule) &&
      !!rawModule.joinClassUrl?.trim();
    const publicModule = {
      ...rawModule,
      liveState,
      canJoin,
      isPhysical,
      location: isPhysical
        ? (locationName ?? parent?.defaultLocation ?? null)
        : null,
      reportingTime: isPhysical
        ? (reportingTime ?? parent?.defaultReportingTime ?? null)
        : null,
      joinClassUrl: canJoin ? rawModule.joinClassUrl : null,
      completedNote:
        liveState === 'completed' ? 'Live class is already completed' : null,
    };

    if (courseModule.type !== 'offer') {
      return publicModule;
    }

    const response = await this.database.query.moduleOfferResponses.findFirst({
      where: and(
        eq(schema.moduleOfferResponses.moduleId, moduleId),
        eq(schema.moduleOfferResponses.studentId, session.user.id),
      ),
      columns: { id: true },
    });
    return { ...publicModule, hasResponded: !!response };
  }

  async update(
    moduleId: number,
    dto: UpdateCourseModuleDto,
    session: UserSession,
  ) {
    const current = await this.getModuleOrThrow(moduleId);
    await this.courseOwnership.assertCourseOwnership(current.courseId, session);

    const {
      price,
      type: _ignoredType,
      offerData: _ignoredOfferData,
      liveStartedAt: _liveStartedAt,
      liveEndedAt: _liveEndedAt,
      shiftFollowingClasses,
      ...rest
    } = dto;

    const touchesSchedule =
      dto.liveStartedAt !== undefined || dto.liveEndedAt !== undefined;
    const schedule = touchesSchedule ? this.resolveWindow(dto, current) : null;
    if (schedule && current.type === 'notification') {
      schedule.liveEndedAt = null;
    } else if (schedule) {
      this.assertWithinCourseWindow(
        schedule,
        await this.getCourseSchedule(current.courseId),
      );
    }

    const enteringCancelled =
      dto.status === 'cancelled' && current.status !== 'cancelled';
    const leavingCancelled =
      current.status === 'cancelled' &&
      dto.status !== undefined &&
      dto.status !== 'cancelled';

    const [updated] = await this.database
      .update(schema.courseModules)
      .set({
        ...rest,
        ...(rest.description !== undefined && {
          description: sanitizeRichText(rest.description),
        }),
        ...(schedule ?? {}),
        ...(price !== undefined && { price: String(price) }),
        ...(enteringCancelled && { cancelledAt: new Date() }),
        ...(leavingCancelled && {
          cancelledAt: null,
          cancellationReason: null,
        }),
      })
      .where(eq(schema.courseModules.id, moduleId))
      .returning();

    if (enteringCancelled) {
      await this.emitCancelled(updated);
    }

    if (shiftFollowingClasses) {
      await this.shiftClassesForNotice(updated);
    }

    if (updated.isPublished && !current.isPublished) {
      await this.emitPublished(updated, session.user.id);
    }
    if (
      updated.isPublished &&
      (!current.isPublished || updated.bundleId !== current.bundleId)
    ) {
      await this.grantTrialAccess(updated.courseId, this.database);
    }

    if (updated.type === 'regular' && updated.status !== current.status) {
      const transition =
        updated.status === 'live'
          ? 'module.live.started'
          : updated.status === 'completed'
            ? 'module.live.completed'
            : null;
      if (transition) {
        this.eventEmitter.emit(transition, {
          moduleId: updated.id,
          courseId: updated.courseId,
          moduleTitle: updated.title,
          actorId: session.user.id,
        });
      }
    }

    return updated;
  }

  async remove(moduleId: number, session: UserSession) {
    const current = await this.getModuleOrThrow(moduleId);
    await this.courseOwnership.assertCourseOwnership(current.courseId, session);

    await this.database
      .delete(schema.courseModules)
      .where(eq(schema.courseModules.id, moduleId));

    return { success: true };
  }

  async respondToOffer(
    moduleId: number,
    studentId: string,
    dto: RespondToOfferDto,
  ) {
    const courseModule = await this.getModuleOrThrow(moduleId);

    if (courseModule.type !== 'offer') {
      throw new BadRequestException('This module is not an offer');
    }
    if (!courseModule.isPublished) {
      throw new BadRequestException('This offer is not published');
    }

    const hasAccess = await this.hasStudentModuleAccess(
      courseModule,
      studentId,
    );
    if (!hasAccess) {
      throw new ForbiddenException('You are not enrolled in this course');
    }

    const [response] = await this.database
      .insert(schema.moduleOfferResponses)
      .values({
        moduleId,
        courseId: courseModule.courseId,
        studentId,
        choiceId: dto.choiceId ?? null,
      })
      .onConflictDoUpdate({
        target: [
          schema.moduleOfferResponses.moduleId,
          schema.moduleOfferResponses.studentId,
        ],
        set: { choiceId: dto.choiceId ?? null },
      })
      .returning();

    this.eventEmitter.emit('module.offer.responded', {
      moduleId,
      courseId: courseModule.courseId,
      studentId,
      choiceId: dto.choiceId ?? null,
      moduleTitle: courseModule.title,
    });

    return response;
  }

  private async hasStudentModuleAccess(
    courseModule: { id: number; courseId: number; type: ModuleType },
    studentId: string,
  ): Promise<boolean> {
    if (isSlotType(courseModule.type)) {
      return this.studentAccess.isEnrolled(courseModule.courseId, studentId);
    }
    return this.studentAccess.hasModuleAccess(
      courseModule.id,
      courseModule.courseId,
      studentId,
    );
  }

  async getOfferResponses(moduleId: number, session: UserSession) {
    const courseModule = await this.getModuleOrThrow(moduleId);
    await this.courseOwnership.assertCourseOwnership(
      courseModule.courseId,
      session,
    );

    if (courseModule.type !== 'offer') {
      throw new BadRequestException('This module is not an offer');
    }

    const responses = await this.database.query.moduleOfferResponses.findMany({
      where: eq(schema.moduleOfferResponses.moduleId, moduleId),
      with: {
        student: {
          columns: { id: true, name: true, email: true, image: true },
        },
      },
      orderBy: desc(schema.moduleOfferResponses.createdAt),
    });

    const choices = courseModule.offerData?.choices ?? [];
    return responses.map((response) => ({
      ...response,
      choiceLabel:
        choices.find((choice) => choice.id === response.choiceId)?.label ??
        null,
    }));
  }

  async findOfferResponses(params: {
    courseId?: number;
    moduleId?: number;
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
    teacherId?: string;
    scopedCourseIds?: ReturnType<MemberScopeService['courseIdsWhere']>;
  }) {
    const { page = 1, limit = 20 } = params;
    const from = parseRangeStart(params.from);
    const to = parseRangeEnd(params.to);

    const rows = await this.database
      .select({
        id: schema.moduleOfferResponses.id,
        choiceId: schema.moduleOfferResponses.choiceId,
        createdAt: schema.moduleOfferResponses.createdAt,
        moduleId: schema.courseModules.id,
        moduleTitle: schema.courseModules.title,
        offerData: schema.courseModules.offerData,
        courseId: schema.courses.id,
        courseTitle: schema.courses.title,
        studentId: schema.user.id,
        studentName: schema.user.name,
        studentEmail: schema.user.email,
        studentPhone: schema.user.phoneNumber,
      })
      .from(schema.moduleOfferResponses)
      .innerJoin(
        schema.courseModules,
        eq(schema.courseModules.id, schema.moduleOfferResponses.moduleId),
      )
      .innerJoin(
        schema.courses,
        eq(schema.courses.id, schema.moduleOfferResponses.courseId),
      )
      .innerJoin(
        schema.user,
        eq(schema.user.id, schema.moduleOfferResponses.studentId),
      )
      .where(
        and(
          params.courseId !== undefined
            ? eq(schema.moduleOfferResponses.courseId, params.courseId)
            : undefined,
          params.moduleId !== undefined
            ? eq(schema.moduleOfferResponses.moduleId, params.moduleId)
            : undefined,
          params.teacherId
            ? eq(schema.courses.teacherId, params.teacherId)
            : undefined,
          params.scopedCourseIds
            ? inArray(
                schema.moduleOfferResponses.courseId,
                params.scopedCourseIds,
              )
            : undefined,
          from ? gte(schema.moduleOfferResponses.createdAt, from) : undefined,
          to ? lte(schema.moduleOfferResponses.createdAt, to) : undefined,
        ),
      )
      .orderBy(desc(schema.moduleOfferResponses.createdAt))
      .limit(limit + 1)
      .offset((page - 1) * limit);

    return paginate(
      rows.map(({ offerData, ...row }) => ({
        ...row,
        choiceLabel:
          offerData?.choices?.find((choice) => choice.id === row.choiceId)
            ?.label ?? null,
      })),
      limit,
      page,
    );
  }

  async updateOfferData(
    moduleId: number,
    dto: UpdateModuleOfferDto,
    session: UserSession,
  ) {
    const current = await this.getModuleOrThrow(moduleId);
    await this.courseOwnership.assertCourseOwnership(current.courseId, session);

    if (!isSlotType(current.type)) {
      throw new BadRequestException(
        'Only offers, notices, payment prompts and ads have this content',
      );
    }

    const [updated] = await this.database
      .update(schema.courseModules)
      .set({ offerData: dto.offerData ?? null })
      .where(eq(schema.courseModules.id, moduleId))
      .returning();

    return updated;
  }

  async reorder(
    courseId: number,
    orders: { id: number; order: number }[],
    session: UserSession,
  ) {
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const caseExpr = sql`(CASE ${sql.join(
      orders.map(
        ({ id, order }) =>
          sql`WHEN ${schema.courseModules.id} = ${id} THEN ${order}`,
      ),
      sql` `,
    )} END)::integer`;

    await this.database
      .update(schema.courseModules)
      .set({ order: caseExpr })
      .where(
        and(
          inArray(
            schema.courseModules.id,
            orders.map((o) => o.id),
          ),
          eq(schema.courseModules.courseId, courseId),
        ),
      );

    return { success: true };
  }

  async setPriceSplit(
    courseId: number,
    dto: PriceSplitDto,
    session: UserSession,
  ) {
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const course = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, courseId),
      columns: { price: true, discountedPrice: true },
    });
    if (!course) throw new NotFoundException('Course not found');

    const modules = await this.database.query.courseModules.findMany({
      where: eq(schema.courseModules.courseId, courseId),
      columns: { id: true },
    });
    if (modules.length === 0) {
      throw new BadRequestException('This course has no modules to price');
    }

    const moduleIds = new Set(modules.map((m) => m.id));
    const allocatedIds = new Set(dto.allocations.map((a) => a.moduleId));

    if (
      allocatedIds.size !== moduleIds.size ||
      [...moduleIds].some((id) => !allocatedIds.has(id))
    ) {
      throw new BadRequestException(
        'Allocations must cover every module of the course exactly once',
      );
    }

    const effectivePrice = this.resolveEffectivePrice(course);
    const coursePrice = Math.round(effectivePrice * 100);
    const allocatedTotal = Math.round(
      dto.allocations.reduce((sum, a) => sum + a.price, 0) * 100,
    );
    if (allocatedTotal !== coursePrice) {
      throw new BadRequestException(
        `Allocated prices must sum to the course price (${effectivePrice}), got ${(allocatedTotal / 100).toFixed(2)}`,
      );
    }

    await this.database.transaction(async (tx) => {
      for (const allocation of dto.allocations) {
        await tx
          .update(schema.courseModules)
          .set({ price: String(allocation.price) })
          .where(eq(schema.courseModules.id, allocation.moduleId));
      }
    });

    await this.announceSplitChange(
      courseId,
      session,
      `Live-class price split updated across ${dto.allocations.length} class${dto.allocations.length === 1 ? '' : 'es'}`,
    );

    return { success: true };
  }

  async setBundles(
    courseId: number,
    dto: SetModuleBundlesDto,
    session: UserSession,
  ) {
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const course = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, courseId),
      columns: { price: true, discountedPrice: true },
    });
    if (!course) throw new NotFoundException('Course not found');

    const modules = await this.database.query.courseModules.findMany({
      where: eq(schema.courseModules.courseId, courseId),
      columns: { id: true, type: true },
    });

    if (dto.bundles.length > 0) {
      const moduleIds = new Set(modules.map((m) => m.id));
      const classIds = modules
        .filter((m) => !isSlotType(m.type))
        .map((m) => m.id);
      const groupedIds = dto.bundles.flatMap((b) => b.moduleIds);
      const grouped = new Set(groupedIds);

      if (grouped.size !== groupedIds.length) {
        throw new BadRequestException(
          'A module cannot appear in more than one bundle',
        );
      }
      if (
        groupedIds.some((id) => !moduleIds.has(id)) ||
        classIds.some((id) => !grouped.has(id))
      ) {
        throw new BadRequestException(
          'Bundles must cover every class of the course exactly once',
        );
      }

      const effectivePrice = this.resolveEffectivePrice(course);
      const coursePrice = Math.round(effectivePrice * 100);
      const bundledTotal = Math.round(
        dto.bundles.reduce((sum, b) => sum + b.price, 0) * 100,
      );
      if (bundledTotal !== coursePrice) {
        throw new BadRequestException(
          `Bundle prices must sum to the course price (${effectivePrice}), got ${(bundledTotal / 100).toFixed(2)}`,
        );
      }
    }

    await this.database.transaction(async (tx) => {
      await tx
        .update(schema.courseModules)
        .set({ bundleId: null })
        .where(eq(schema.courseModules.courseId, courseId));
      await tx
        .delete(schema.moduleBundles)
        .where(eq(schema.moduleBundles.courseId, courseId));

      for (const [order, group] of dto.bundles.entries()) {
        const [bundle] = await tx
          .insert(schema.moduleBundles)
          .values({
            courseId,
            title: group.title,
            price: String(group.price),
            order,
          })
          .returning({ id: schema.moduleBundles.id });

        await tx
          .update(schema.courseModules)
          .set({ bundleId: bundle.id })
          .where(inArray(schema.courseModules.id, group.moduleIds));

        await this.backfillBundleAccess(group.moduleIds, courseId, tx);
      }

      await this.grantTrialAccess(courseId, tx);
    });

    await this.announceSplitChange(
      courseId,
      session,
      dto.bundles.length === 0
        ? 'Price-split bundles removed, the course sells as a single purchase'
        : `Price-split bundles updated (${dto.bundles.length} group${dto.bundles.length === 1 ? '' : 's'})`,
    );

    return { success: true };
  }
  private async announceSplitChange(
    courseId: number,
    session: UserSession,
    summary: string,
  ) {
    const course = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, courseId),
      columns: { title: true, teacherId: true },
    });
    if (!course) return;

    await this.database.insert(schema.courseReviewEvents).values({
      courseId,
      authorId: session.user.id,
      authorRole: 'admin',
      message: summary,
    });

    this.eventEmitter.emit('course.price_split.updated', {
      courseId,
      title: course.title,
      teacherId: course.teacherId,
      summary,
    });
  }

  async shiftClassesForNotice(
    notice: typeof schema.courseModules.$inferSelect,
  ): Promise<number> {
    if (notice.type !== 'notification' || !notice.liveStartedAt) {
      throw new BadRequestException(
        'Only a dated notification can push later classes',
      );
    }
    const day = startOfDay(notice.liveStartedAt);

    const shifted = await this.database.transaction(async (tx) => {
      const classes = await tx
        .select({
          id: schema.courseModules.id,
          order: schema.courseModules.order,
          liveStartedAt: schema.courseModules.liveStartedAt,
          liveEndedAt: schema.courseModules.liveEndedAt,
        })
        .from(schema.courseModules)
        .where(
          and(
            eq(schema.courseModules.courseId, notice.courseId),
            eq(schema.courseModules.type, 'regular'),
            gte(schema.courseModules.liveStartedAt, day),
            notInArray(schema.courseModules.status, [
              'live',
              'completed',
              'cancelled',
            ]),
          ),
        )
        .orderBy(
          asc(schema.courseModules.liveStartedAt),
          asc(schema.courseModules.id),
        );
      if (classes.length === 0) return 0;

      const starts = classes.map((c) => (c.liveStartedAt as Date).getTime());
      const lastGap =
        starts.length > 1
          ? starts[starts.length - 1] - starts[starts.length - 2]
          : 7 * 24 * 60 * 60 * 1000;

      let lastWindow: LiveWindow | null = null;
      for (const [index, item] of classes.entries()) {
        const nextStart =
          index < classes.length - 1
            ? starts[index + 1]
            : starts[index] + lastGap;
        const duration = item.liveEndedAt
          ? item.liveEndedAt.getTime() - starts[index]
          : null;
        lastWindow = {
          liveStartedAt: new Date(nextStart),
          liveEndedAt:
            duration === null ? null : new Date(nextStart + duration),
        };
        await tx
          .update(schema.courseModules)
          .set(lastWindow)
          .where(eq(schema.courseModules.id, item.id));
      }

      const lastDay = lastWindow?.liveEndedAt ?? lastWindow?.liveStartedAt;
      if (lastDay) {
        await tx
          .update(schema.courses)
          .set({ endTime: lastDay })
          .where(
            and(
              eq(schema.courses.id, notice.courseId),
              lt(schema.courses.endTime, lastDay),
            ),
          );
      }

      const firstOrder = Math.min(...classes.map((c) => c.order));
      await tx
        .update(schema.courseModules)
        .set({ order: sql`${schema.courseModules.order} + 1` })
        .where(
          and(
            eq(schema.courseModules.courseId, notice.courseId),
            gte(schema.courseModules.order, firstOrder),
            ne(schema.courseModules.id, notice.id),
          ),
        );
      await tx
        .update(schema.courseModules)
        .set({ order: firstOrder })
        .where(eq(schema.courseModules.id, notice.id));

      return classes.length;
    });

    if (shifted > 0) {
      this.eventEmitter.emit('module.classes.shifted', {
        noticeId: notice.id,
        courseId: notice.courseId,
        noticeTitle: notice.title,
        count: shifted,
      });
    }
    return shifted;
  }

  async grantTrialAccess(
    courseId: number,
    tx: Pick<NodePgDatabase<typeof schema>, 'select' | 'insert'>,
  ): Promise<void> {
    const trialModules = await tx
      .select({ id: schema.courseModules.id })
      .from(schema.courseModules)
      .innerJoin(
        schema.moduleBundles,
        eq(schema.courseModules.bundleId, schema.moduleBundles.id),
      )
      .where(
        and(
          eq(schema.courseModules.courseId, courseId),
          eq(schema.courseModules.isPublished, true),
          eq(schema.courseModules.type, 'regular'),
          sql`${schema.moduleBundles.price}::numeric = 0`,
        ),
      );
    if (trialModules.length === 0) return;

    const students = await tx
      .select({ studentId: schema.enrollments.studentId })
      .from(schema.enrollments)
      .where(
        and(
          eq(schema.enrollments.courseId, courseId),
          eq(schema.enrollments.accessType, 'partial'),
          inArray(schema.enrollments.status, ['active', 'completed']),
        ),
      );
    if (students.length === 0) return;

    await tx
      .insert(schema.moduleEnrollments)
      .values(
        students.flatMap(({ studentId }) =>
          trialModules.map((module) => ({
            studentId,
            moduleId: module.id,
            courseId,
            pricePaid: '0',
          })),
        ),
      )
      .onConflictDoNothing({
        target: [
          schema.moduleEnrollments.studentId,
          schema.moduleEnrollments.moduleId,
        ],
      });
  }

  private async backfillBundleAccess(
    moduleIds: number[],
    courseId: number,
    tx: Pick<NodePgDatabase<typeof schema>, 'select' | 'insert'>,
  ): Promise<void> {
    if (moduleIds.length < 2) return;

    const owned = await tx
      .select({
        studentId: schema.moduleEnrollments.studentId,
        moduleId: schema.moduleEnrollments.moduleId,
      })
      .from(schema.moduleEnrollments)
      .where(
        and(
          inArray(schema.moduleEnrollments.moduleId, moduleIds),
          inArray(schema.moduleEnrollments.status, [...ACCESS_STATUSES]),
        ),
      );

    const ownedByStudent = new Map<string, Set<number>>();
    for (const row of owned) {
      const set = ownedByStudent.get(row.studentId) ?? new Set<number>();
      set.add(row.moduleId);
      ownedByStudent.set(row.studentId, set);
    }

    const backfill = [...ownedByStudent.entries()].flatMap(
      ([studentId, ownedModuleIds]) =>
        moduleIds
          .filter((moduleId) => !ownedModuleIds.has(moduleId))
          .map((moduleId) => ({
            studentId,
            moduleId,
            courseId,
            pricePaid: '0',
          })),
    );

    if (backfill.length === 0) return;

    await tx
      .insert(schema.moduleEnrollments)
      .values(backfill)
      .onConflictDoNothing({
        target: [
          schema.moduleEnrollments.studentId,
          schema.moduleEnrollments.moduleId,
        ],
      });
  }

  async getBundles(courseId: number, session: UserSession) {
    await this.courseOwnership.assertCourseOwnership(courseId, session);
    return this.readBundles(courseId);
  }

  async findBundlesForStudent(courseId: number, studentId: string) {
    const [bundles, fullAccess, purchases, course, pending, locks] =
      await Promise.all([
        this.readBundles(courseId, { publishedOnly: true, classesOnly: true }),
        this.studentAccess.hasFullCourseAccess(courseId, studentId),
        this.database
          .select({
            moduleId: schema.moduleEnrollments.moduleId,
            pricePaid: schema.moduleEnrollments.pricePaid,
            enrolledAt: schema.moduleEnrollments.enrolledAt,
          })
          .from(schema.moduleEnrollments)
          .where(
            and(
              eq(schema.moduleEnrollments.studentId, studentId),
              eq(schema.moduleEnrollments.courseId, courseId),
              inArray(schema.moduleEnrollments.status, [...ACCESS_STATUSES]),
            ),
          ),
        this.database.query.courses.findFirst({
          where: eq(schema.courses.id, courseId),
          columns: { isFree: true },
        }),
        findPendingPayment(this.database, studentId, courseId),
        computeBundleLocks(this.database, courseId, studentId),
      ]);

    if (course?.isFree) return [];

    const pendingWholeCourse =
      !!pending &&
      pending.bundleIds.length === 0 &&
      pending.moduleIds.length === 0;

    const purchaseByModule = new Map(purchases.map((p) => [p.moduleId, p]));

    return bundles
      .filter((bundle) => bundle.moduleIds.length > 0)
      .map((bundle) => {
        const owned = bundle.moduleIds.filter((id) => purchaseByModule.has(id));
        const access = fullAccess
          ? ('course' as const)
          : owned.length === bundle.moduleIds.length
            ? ('bundle' as const)
            : owned.length > 0
              ? ('partial' as const)
              : ('none' as const);

        const lockedReason =
          access === 'none' ? (locks.get(bundle.id) ?? null) : null;

        const pricePaid = owned.reduce(
          (sum, id) => sum + Number(purchaseByModule.get(id)?.pricePaid ?? 0),
          0,
        );
        const enrolledAts = owned
          .map((id) => purchaseByModule.get(id)?.enrolledAt)
          .filter((at): at is Date => at instanceof Date)
          .sort((a, b) => a.getTime() - b.getTime());

        return {
          ...bundle,
          access,
          isUnlocked: access === 'course' || access === 'bundle',
          canPurchase: access === 'none' && !lockedReason,
          lockedReason,
          ownedModuleIds: owned,
          pricePaid: owned.length > 0 ? pricePaid.toFixed(2) : null,
          purchasedAt: enrolledAts[0] ?? null,
          pendingPayment:
            pending &&
            (pendingWholeCourse || pending.bundleIds.includes(bundle.id))
              ? {
                  transactionId: pending.transactionId,
                  paymentState: pending.paymentState,
                }
              : null,
        };
      });
  }

  private async readBundles(
    courseId: number,
    options: { publishedOnly?: boolean; classesOnly?: boolean } = {},
  ) {
    const [bundles, modules] = await Promise.all([
      this.database.query.moduleBundles.findMany({
        where: eq(schema.moduleBundles.courseId, courseId),
        orderBy: asc(schema.moduleBundles.order),
      }),
      this.database.query.courseModules.findMany({
        where: and(
          eq(schema.courseModules.courseId, courseId),
          options.publishedOnly ? visibleToStudents() : undefined,
          options.classesOnly
            ? eq(schema.courseModules.type, 'regular')
            : undefined,
        ),
        columns: { id: true, bundleId: true },
      }),
    ]);

    return bundles.map((bundle) => ({
      ...bundle,
      moduleIds: modules
        .filter((m) => m.bundleId === bundle.id)
        .map((m) => m.id),
    }));
  }

  async getMatrix(courseId: number, session: UserSession) {
    await this.courseOwnership.assertCourseOwnership(courseId, session);

    const modules = await this.database
      .select({
        id: schema.courseModules.id,
        title: schema.courseModules.title,
        order: schema.courseModules.order,
        price: schema.courseModules.price,
        status: schema.courseModules.status,
        isAdminCreated: schema.courseModules.isAdminCreated,
      })
      .from(schema.courseModules)
      .where(
        and(
          eq(schema.courseModules.courseId, courseId),
          eq(schema.courseModules.type, 'regular'),
        ),
      )
      .orderBy(asc(schema.courseModules.order));

    if (modules.length === 0) return { modules: [], students: [] };

    const moduleIds = modules.map((m) => m.id);

    const [courseEnrollments, moduleEnrollments, attendance] =
      await Promise.all([
        this.database
          .select({
            studentId: schema.enrollments.studentId,
            accessType: schema.enrollments.accessType,
            pricePaid: schema.enrollments.pricePaid,
            status: schema.enrollments.status,
          })
          .from(schema.enrollments)
          .where(
            and(
              eq(schema.enrollments.courseId, courseId),
              ne(schema.enrollments.accessType, 'free'),
            ),
          ),
        this.database
          .select({
            studentId: schema.moduleEnrollments.studentId,
            moduleId: schema.moduleEnrollments.moduleId,
            pricePaid: schema.moduleEnrollments.pricePaid,
            status: schema.moduleEnrollments.status,
          })
          .from(schema.moduleEnrollments)
          .where(eq(schema.moduleEnrollments.courseId, courseId)),
        this.database
          .select({
            studentId: schema.moduleAttendance.studentId,
            moduleId: schema.moduleAttendance.moduleId,
            status: schema.moduleAttendance.status,
            markedAt: schema.moduleAttendance.markedAt,
          })
          .from(schema.moduleAttendance)
          .where(inArray(schema.moduleAttendance.moduleId, moduleIds)),
      ]);

    const fullAccessById = new Map(
      courseEnrollments
        .filter((e) => e.accessType === 'full')
        .map((e) => [e.studentId, e]),
    );
    const moduleEnrollmentByKey = new Map(
      moduleEnrollments.map((e) => [`${e.studentId}:${e.moduleId}`, e]),
    );
    const attendanceByKey = new Map(
      attendance.map((a) => [`${a.studentId}:${a.moduleId}`, a]),
    );

    const studentIds = [
      ...new Set([
        ...courseEnrollments.map((e) => e.studentId),
        ...moduleEnrollments.map((e) => e.studentId),
      ]),
    ];
    if (studentIds.length === 0) return { modules, students: [] };

    const users = await this.database
      .select({
        studentId: schema.user.id,
        name: schema.user.name,
        email: schema.user.email,
        image: schema.user.image,
      })
      .from(schema.user)
      .where(inArray(schema.user.id, studentIds));

    const students = users
      .map((student) => {
        const fullAccess = fullAccessById.get(student.studentId);

        const cells = modules.map((courseModule) => {
          const key = `${student.studentId}:${courseModule.id}`;
          const moduleEnrollment = moduleEnrollmentByKey.get(key);
          const record = attendanceByKey.get(key);

          const access = fullAccess
            ? ('course' as const)
            : moduleEnrollment
              ? ('module' as const)
              : ('none' as const);

          return {
            moduleId: courseModule.id,
            access,
            pricePaid: access === 'module' ? moduleEnrollment!.pricePaid : null,
            isRefunded:
              access === 'module'
                ? moduleEnrollment!.status === 'refunded'
                : fullAccess?.status === 'refunded',
            attendance: access === 'none' ? null : (record?.status ?? null),
            markedAt: record?.markedAt ?? null,
          };
        });

        const accessible = cells.filter((c) => c.access !== 'none');
        const attended = accessible.filter((c) => c.attendance === 'present');

        return {
          ...student,
          accessType: fullAccess ? ('full' as const) : ('partial' as const),
          totalPaid: fullAccess
            ? (fullAccess.pricePaid ?? '0')
            : cells
                .reduce((sum, c) => sum + Number(c.pricePaid ?? 0), 0)
                .toFixed(2),
          modulesOwned: accessible.length,
          attendanceRate: accessible.length
            ? Math.round((attended.length / accessible.length) * 100)
            : 0,
          cells,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    return { modules, students };
  }

  private async emitPublished(
    courseModule: typeof schema.courseModules.$inferSelect,
    publishedById: string,
  ) {
    const [course] = await this.database
      .select({ teacherId: schema.courses.teacherId })
      .from(schema.courses)
      .where(eq(schema.courses.id, courseModule.courseId))
      .limit(1);

    this.eventEmitter.emit('module.published', {
      moduleId: courseModule.id,
      courseId: courseModule.courseId,
      teacherId: course?.teacherId ?? null,
      publishedById,
      title: courseModule.title,
      type: courseModule.type,
    });
  }

  private async emitCancelled(
    courseModule: typeof schema.courseModules.$inferSelect,
  ) {
    const studentIds = await this.studentAccess.getModuleAudienceStudentIds(
      courseModule.id,
      courseModule.courseId,
    );

    this.eventEmitter.emit('module.cancelled', {
      moduleId: courseModule.id,
      courseId: courseModule.courseId,
      moduleTitle: courseModule.title,
      cancellationReason: courseModule.cancellationReason,
      studentIds,
    });
  }
}
