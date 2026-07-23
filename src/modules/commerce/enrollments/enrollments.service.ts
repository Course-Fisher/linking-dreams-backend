import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, asc, desc, eq, inArray, or, sql, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { paginate } from '@utils/pagination.util';
import { AuthorizationService } from '@shared/authorization.service';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { InstructorContextService } from '@shared/instructor-context.service';
import { TransactionsService } from '../transactions/transactions.service';
import { PaymentsService } from '../payments/payments.service';
import { CouponsService } from '../coupons/coupons.service';
import { ModuleProgressService } from '@modules/live-classes/module-progress/module-progress.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { CreateEnrollmentIntentDto } from './dto/create-enrollment-intent.dto';
import { UpdateEnrollmentDto } from './dto/update-enrollment.dto';

type EnrollmentSortColumn =
  'enrolledAt' | 'completedAt' | 'pricePaid' | 'status' | 'crn';

interface EnrollmentsQueryParams {
  studentId?: string;
  status?: 'active' | 'completed' | 'cancelled' | 'refunded';
  courseId?: number;
  sortBy?: EnrollmentSortColumn;
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

const ENROLLMENT_SORT_COLUMNS = {
  enrolledAt: schema.enrollments.enrolledAt,
  completedAt: schema.enrollments.completedAt,
  pricePaid: schema.enrollments.pricePaid,
  status: schema.enrollments.status,
  crn: schema.enrollments.crn,
} as const;

const ENROLLMENT_INTENT_COLUMNS = {
  id: schema.enrollments.id,
  courseId: schema.enrollments.courseId,
  status: schema.enrollments.status,
  accessType: schema.enrollments.accessType,
  enrolledAt: schema.enrollments.enrolledAt,
} as const;

@Injectable()
export class EnrollmentsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly authorizationService: AuthorizationService,
    private readonly courseOwnershipService: CourseOwnershipService,
    private readonly transactionsService: TransactionsService,
    private readonly paymentsService: PaymentsService,
    private readonly couponsService: CouponsService,
    private readonly eventEmitter: EventEmitter2,
    private readonly instructorContext: InstructorContextService,
    private readonly moduleProgressService: ModuleProgressService,
  ) {}

  private nextCrn(courseId: number) {
    return sql<number>`(SELECT COALESCE(MAX(${schema.enrollments.crn}), 0) + 1 FROM ${schema.enrollments} WHERE ${schema.enrollments.courseId} = ${courseId})`;
  }

  private buildEnrollmentConditions(params: {
    studentId?: number | string;
    status?: 'active' | 'completed' | 'cancelled' | 'refunded';
    courseId?: number;
  }): SQL | undefined {
    const conditions: SQL[] = [];

    if (params.studentId !== undefined)
      conditions.push(
        eq(schema.enrollments.studentId, params.studentId.toString()),
      );
    if (params.status)
      conditions.push(eq(schema.enrollments.status, params.status));
    if (params.courseId !== undefined)
      conditions.push(eq(schema.enrollments.courseId, params.courseId));

    return conditions.length > 0 ? and(...conditions) : undefined;
  }

  private resolveEnrollmentOrderBy(
    sortBy?: EnrollmentSortColumn,
    sortOrder?: 'asc' | 'desc',
  ): SQL {
    const column =
      (sortBy && ENROLLMENT_SORT_COLUMNS[sortBy]) ??
      schema.enrollments.enrolledAt;
    return sortOrder === 'asc' ? asc(column) : desc(column);
  }

  async createIntent(dto: CreateEnrollmentIntentDto, session: UserSession) {
    const [existing, pending, course] = await Promise.all([
      this.database.query.enrollments.findFirst({
        where: and(
          eq(schema.enrollments.studentId, session.user.id),
          eq(schema.enrollments.courseId, dto.courseId),
        ),
      }),
      this.database.query.transactions.findFirst({
        where: and(
          eq(schema.transactions.studentId, session.user.id),
          eq(schema.transactions.courseId, dto.courseId),
          eq(schema.transactions.status, 'pending'),
        ),
      }),
      this.database.query.courses.findFirst({
        where: eq(schema.courses.id, dto.courseId),
        columns: {
          id: true,
          title: true,
          price: true,
          discountedPrice: true,
          discountEndsAt: true,
          isFree: true,
          isPublished: true,
          teacherId: true,
        },
      }),
    ]);

    if (!course || !course.isPublished) {
      throw new NotFoundException('Course not found');
    }

    const wantsFreeTier = dto.mode === 'free';

    if (course.isFree) {
      if (dto.moduleIds || dto.bundleIds || dto.couponCode) {
        throw new BadRequestException(
          'Module purchases and coupons only apply to paid courses',
        );
      }
      if (existing) {
        throw new ConflictException('Already enrolled in this course');
      }

      const enrollment = await this.database.transaction(async (tx) => {
        const [created] = await tx
          .insert(schema.enrollments)
          .values({
            studentId: session.user.id,
            courseId: dto.courseId,
            accessType: 'full',
            pricePaid: '0',
            crn: this.nextCrn(dto.courseId),
          })
          .returning(ENROLLMENT_INTENT_COLUMNS);

        await this.transactionsService.create(
          {
            studentId: session.user.id,
            courseId: dto.courseId,
            amount: '0',
            status: 'completed',
          },
          tx,
        );

        return created;
      });

      this.eventEmitter.emit('enrollment.created', {
        enrollmentId: enrollment.id,
        studentId: session.user.id,
        studentName: session.user.name,
        teacherId: course.teacherId,
        courseTitle: course.title,
      });

      return { enrollment, status: 'completed', isFree: true };
    }

    if (existing) {
      if (existing.accessType === 'full') {
        throw new ConflictException('Already enrolled in this course');
      }
      if (wantsFreeTier) {
        throw new ConflictException(
          'You are already enrolled in the free tier of this course',
        );
      }
    }

    if (wantsFreeTier) {
      if (pending) {
        throw new ConflictException(
          'You already have a pending enrollment request for this course',
        );
      }
      if (dto.moduleIds || dto.bundleIds || dto.couponCode) {
        throw new BadRequestException(
          'Module purchases and coupons require a full or partial purchase',
        );
      }

      const [enrollment] = await this.database
        .insert(schema.enrollments)
        .values({
          studentId: session.user.id,
          courseId: dto.courseId,
          accessType: 'free',
          pricePaid: '0',
          crn: this.nextCrn(dto.courseId),
        })
        .returning(ENROLLMENT_INTENT_COLUMNS);

      this.eventEmitter.emit('enrollment.created', {
        enrollmentId: enrollment.id,
        studentId: session.user.id,
        studentName: session.user.name,
        teacherId: course.teacherId,
        courseTitle: course.title,
      });

      return { enrollment, status: 'active', isFree: true };
    }

    if (pending) {
      if (await this.pendingMatchesRequest(pending, dto)) {
        if (dto.provider === 'manual') {
          return { transaction: pending, status: 'pending', isFree: false };
        }
        const payment = await this.paymentsService.initiate(
          pending.id,
          dto.provider ?? 'esewa',
          session,
          dto.platform,
        );
        return { payment, status: 'pending', isFree: false };
      }
      await this.cancelPendingTransaction(pending.id);
    }

    if (dto.moduleIds?.length && dto.bundleIds?.length) {
      throw new BadRequestException(
        'Choose either individual modules or price-split bundles, not both',
      );
    }

    let originalAmount = course.price ?? '0';
    let baseAmount = originalAmount;
    let purchasedModuleIds = dto.moduleIds;

    if (dto.moduleIds && dto.moduleIds.length > 0) {
      originalAmount = baseAmount = await this.resolveModulePurchaseAmount(
        dto.courseId,
        dto.moduleIds,
        session.user.id,
      );
    } else if (dto.bundleIds && dto.bundleIds.length > 0) {
      const resolved = await this.resolveBundlePurchaseAmount(
        dto.courseId,
        dto.bundleIds,
        session.user.id,
      );
      originalAmount = baseAmount = resolved.amount;
      purchasedModuleIds = resolved.moduleIds;
    } else if (
      course.discountedPrice != null &&
      Number(course.discountedPrice) > 0 &&
      Number(course.discountedPrice) < Number(originalAmount) &&
      (!course.discountEndsAt || course.discountEndsAt > new Date())
    ) {
      baseAmount = course.discountedPrice;
    }

    let discountAmount = (Number(originalAmount) - Number(baseAmount)).toFixed(
      2,
    );
    let couponId: number | undefined;

    if (dto.couponCode) {
      const result = await this.couponsService.validateAndCompute(
        dto.couponCode,
        dto.courseId,
        baseAmount,
        session.user.id,
      );
      couponId = result.couponId;
      discountAmount = (
        Number(discountAmount) + Number(result.discountAmount)
      ).toFixed(2);
    }

    const amount = (Number(originalAmount) - Number(discountAmount)).toFixed(2);

    const transaction = await this.database.transaction(async (tx) => {
      const created = await this.transactionsService.create(
        {
          studentId: session.user.id,
          courseId: dto.courseId,
          amount,
          originalAmount,
          discountAmount,
          couponId,
          remarks: dto.remarks,
          moduleIds: purchasedModuleIds,
          bundleIds: dto.bundleIds,
        },
        tx,
      );

      if (couponId) {
        await this.couponsService.lockAndRevalidateRedemption(
          tx,
          couponId,
          session.user.id,
        );
        await this.couponsService.recordRedemption(tx, {
          couponId,
          studentId: session.user.id,
          transactionId: created.id,
          discountAmount,
        });
      }

      return created;
    });

    this.eventEmitter.emit('transaction.initiated', {
      transactionId: transaction.id,
      studentId: session.user.id,
      studentName: session.user.name,
      teacherId: course.teacherId,
      courseTitle: course.title,
    });

    if (dto.provider === 'manual') {
      return { transaction, status: 'pending', isFree: false };
    }

    const payment = await this.paymentsService.initiate(
      transaction.id,
      dto.provider ?? 'esewa',
      session,
      dto.platform,
    );

    return { payment, status: 'pending', isFree: false };
  }

  private async pendingMatchesRequest(
    pending: { id: number; couponId: number | null },
    dto: CreateEnrollmentIntentDto,
  ): Promise<boolean> {
    const pendingModules = await this.database
      .select({ moduleId: schema.transactionModules.moduleId })
      .from(schema.transactionModules)
      .where(eq(schema.transactionModules.transactionId, pending.id));

    const pendingIds = pendingModules
      .map((m) => m.moduleId)
      .sort((a, b) => a - b);

    let requestModuleIds = dto.moduleIds ?? [];
    if (dto.bundleIds && dto.bundleIds.length > 0) {
      const bundleModules = await this.database
        .select({ moduleId: schema.courseModules.id })
        .from(schema.courseModules)
        .where(inArray(schema.courseModules.bundleId, dto.bundleIds));
      requestModuleIds = bundleModules.map((m) => m.moduleId);
    }
    const requestIds = [...requestModuleIds].sort((a, b) => a - b);
    if (
      pendingIds.length !== requestIds.length ||
      pendingIds.some((id, i) => id !== requestIds[i])
    ) {
      return false;
    }

    const requestCouponId = dto.couponCode
      ? ((
          await this.database.query.coupons.findFirst({
            columns: { id: true },
            where: eq(schema.coupons.code, dto.couponCode.toUpperCase()),
          })
        )?.id ?? null)
      : null;

    return (pending.couponId ?? null) === requestCouponId;
  }

  private async cancelPendingTransaction(transactionId: number): Promise<void> {
    await this.database.transaction(async (tx) => {
      await tx
        .delete(schema.couponRedemptions)
        .where(eq(schema.couponRedemptions.transactionId, transactionId));
      await tx
        .delete(schema.transactionModules)
        .where(eq(schema.transactionModules.transactionId, transactionId));
      await tx
        .delete(schema.transactionBundles)
        .where(eq(schema.transactionBundles.transactionId, transactionId));
      await tx
        .update(schema.transactions)
        .set({ status: 'failed' })
        .where(eq(schema.transactions.id, transactionId));
    });
  }

  private async resolveModulePurchaseAmount(
    courseId: number,
    moduleIds: number[],
    studentId: string,
  ): Promise<string> {
    const modules = await this.database.query.courseModules.findMany({
      where: and(
        inArray(schema.courseModules.id, moduleIds),
        eq(schema.courseModules.courseId, courseId),
        eq(schema.courseModules.isPublished, true),
      ),
    });

    if (modules.length !== moduleIds.length) {
      throw new NotFoundException(
        'One or more modules were not found in this course',
      );
    }

    const unpriced = modules.find((m) => m.price === null);
    if (unpriced) {
      throw new BadRequestException(
        `Module "${unpriced.title}" is not available for individual purchase`,
      );
    }

    const bundled = modules.find((m) => m.bundleId !== null);
    if (bundled) {
      throw new BadRequestException(
        `Module "${bundled.title}" is only available as part of its price-split bundle`,
      );
    }

    const alreadyOwned = await this.database.query.moduleEnrollments.findFirst({
      where: and(
        eq(schema.moduleEnrollments.studentId, studentId),
        inArray(schema.moduleEnrollments.moduleId, moduleIds),
        inArray(schema.moduleEnrollments.status, ['active', 'completed']),
      ),
    });
    if (alreadyOwned) {
      throw new ConflictException(
        'You already have access to one or more of these modules',
      );
    }

    const total = modules.reduce((sum, m) => sum + Number(m.price), 0);
    return total.toFixed(2);
  }

  private async resolveBundlePurchaseAmount(
    courseId: number,
    bundleIds: number[],
    studentId: string,
  ): Promise<{ amount: string; moduleIds: number[] }> {
    const bundles = await this.database.query.moduleBundles.findMany({
      where: and(
        inArray(schema.moduleBundles.id, bundleIds),
        eq(schema.moduleBundles.courseId, courseId),
      ),
      with: { modules: { columns: { id: true } } },
    });

    if (bundles.length !== bundleIds.length) {
      throw new NotFoundException(
        'One or more price-split bundles were not found in this course',
      );
    }

    const moduleIds = bundles.flatMap((b) => b.modules.map((m) => m.id));

    const alreadyOwned = await this.database.query.moduleEnrollments.findFirst({
      where: and(
        eq(schema.moduleEnrollments.studentId, studentId),
        inArray(schema.moduleEnrollments.moduleId, moduleIds),
        inArray(schema.moduleEnrollments.status, ['active', 'completed']),
      ),
    });
    if (alreadyOwned) {
      throw new ConflictException(
        'You already have access to one or more modules in these bundles',
      );
    }

    const amount = bundles.reduce((sum, b) => sum + Number(b.price), 0);
    return { amount: amount.toFixed(2), moduleIds };
  }

  private async attachTransactions<
    T extends { studentId: string; courseId: number },
  >(rows: T[]) {
    if (rows.length === 0)
      return [] as (T & {
        transaction: typeof schema.transactions.$inferSelect | null;
      })[];

    const uniquePairs = [
      ...new Map(rows.map((r) => [`${r.studentId}:${r.courseId}`, r])).values(),
    ];

    const transactions = await this.database.query.transactions.findMany({
      where: or(
        ...uniquePairs.map((r) =>
          and(
            eq(schema.transactions.studentId, r.studentId),
            eq(schema.transactions.courseId, r.courseId),
          ),
        ),
      ),
      orderBy: desc(schema.transactions.createdAt),
    });

    const byPair = new Map<string, (typeof transactions)[number]>();
    for (const transaction of transactions) {
      const key = `${transaction.studentId}:${transaction.courseId}`;
      if (!byPair.has(key)) byPair.set(key, transaction);
    }

    return rows.map((row) => ({
      ...row,
      transaction: byPair.get(`${row.studentId}:${row.courseId}`) ?? null,
    }));
  }

  async findAllForAdmin(params: EnrollmentsQueryParams) {
    const {
      studentId,
      status,
      courseId,
      sortBy,
      sortOrder,
      page = 1,
      limit = 10,
    } = params;

    const offset = (page - 1) * limit;
    const where = this.buildEnrollmentConditions({
      studentId,
      status,
      courseId,
    });

    const enrollments = await this.database.query.enrollments.findMany({
      columns: {
        id: true,
        status: true,
        pricePaid: true,
        enrolledAt: true,
        completedAt: true,
        studentId: true,
        courseId: true,
        crn: true,
      },
      with: {
        student: { columns: { id: true, name: true, email: true } },
        course: { columns: { title: true } },
      },
      where,
      orderBy: this.resolveEnrollmentOrderBy(sortBy, sortOrder),
      limit: limit + 1,
      offset,
    });

    const page_ = paginate(enrollments, limit, page);
    return { ...page_, data: await this.attachTransactions(page_.data) };
  }

  async findAll(
    session: UserSession,
    params: { page?: number; limit?: number },
  ) {
    const { page = 1, limit = 10 } = params;

    const offset = (page - 1) * limit;
    const where = this.buildEnrollmentConditions({
      studentId: session.user.id,
    });

    const enrollments = await this.database.query.enrollments.findMany({
      columns: {
        id: true,
        status: true,
        pricePaid: true,
        enrolledAt: true,
        completedAt: true,
        courseId: true,
      },
      with: {
        course: {
          columns: { id: true, title: true, slug: true, thumbnail: true },
        },
      },
      where,
      orderBy: desc(schema.enrollments.enrolledAt),
      limit: limit + 1,
      offset,
    });

    const result = paginate(enrollments, limit, page);

    const courseIds = [
      ...new Set(
        result.data
          .filter((e) => e.status !== 'cancelled' && e.status !== 'refunded')
          .map((e) => e.courseId),
      ),
    ];
    const progressByCourse =
      await this.moduleProgressService.getProgressSummaryForCourses(
        courseIds,
        session.user.id,
      );

    return {
      ...result,
      data: result.data.map((enrollment) => ({
        ...enrollment,
        progress: progressByCourse.get(enrollment.courseId) ?? null,
      })),
    };
  }

  async findAllForInstructor(
    session: UserSession,
    params: {
      status?: 'active' | 'completed' | 'cancelled' | 'refunded';
      courseId?: number;
      sortBy?: EnrollmentSortColumn;
      sortOrder?: 'asc' | 'desc';
      page?: number;
      limit?: number;
    },
  ) {
    const {
      status,
      courseId,
      sortBy,
      sortOrder,
      page = 1,
      limit = 10,
    } = params;

    const offset = (page - 1) * limit;

    const instructorId =
      await this.instructorContext.resolveInstructorId(session);

    const conditions: (SQL | undefined)[] = [
      eq(schema.courses.teacherId, instructorId),
    ];

    if (courseId) conditions.push(eq(schema.enrollments.courseId, courseId));
    if (status) conditions.push(eq(schema.enrollments.status, status));

    const rows = await this.database
      .select({
        id: schema.enrollments.id,
        status: schema.enrollments.status,
        pricePaid: schema.enrollments.pricePaid,
        enrolledAt: schema.enrollments.enrolledAt,
        completedAt: schema.enrollments.completedAt,
        courseId: schema.enrollments.courseId,
        studentId: schema.enrollments.studentId,
        crn: schema.enrollments.crn,
        student: {
          id: schema.user.id,
          name: schema.user.name,
          email: schema.user.email,
        },
        course: {
          title: schema.courses.title,
        },
      })
      .from(schema.enrollments)
      .innerJoin(
        schema.courses,
        eq(schema.enrollments.courseId, schema.courses.id),
      )
      .innerJoin(schema.user, eq(schema.enrollments.studentId, schema.user.id))
      .where(and(...conditions))
      .orderBy(this.resolveEnrollmentOrderBy(sortBy, sortOrder))
      .limit(limit + 1)
      .offset(offset);

    const page_ = paginate(rows, limit, page);
    return { ...page_, data: await this.attachTransactions(page_.data) };
  }

  async findOne(id: number, session: UserSession) {
    const enrollment = await this.database.query.enrollments.findFirst({
      columns: {
        id: true,
        status: true,
        pricePaid: true,
        enrolledAt: true,
        completedAt: true,
        courseId: true,
      },
      where: and(
        eq(schema.enrollments.id, id),
        eq(schema.enrollments.studentId, session.user.id),
      ),
    });

    if (!enrollment) {
      throw new NotFoundException();
    }

    return enrollment;
  }

  async findOneForInstructor(id: number, session: UserSession) {
    const instructorId =
      await this.instructorContext.resolveInstructorId(session);
    const [enrollment] = await this.database
      .select({
        id: schema.enrollments.id,
        status: schema.enrollments.status,
        pricePaid: schema.enrollments.pricePaid,
        enrolledAt: schema.enrollments.enrolledAt,
        completedAt: schema.enrollments.completedAt,
        courseId: schema.enrollments.courseId,
        studentId: schema.enrollments.studentId,
        student: {
          id: schema.user.id,
          name: schema.user.name,
          email: schema.user.email,
        },
      })
      .from(schema.enrollments)
      .innerJoin(
        schema.courses,
        eq(schema.enrollments.courseId, schema.courses.id),
      )
      .innerJoin(schema.user, eq(schema.enrollments.studentId, schema.user.id))
      .where(
        and(
          eq(schema.enrollments.id, id),
          eq(schema.courses.teacherId, instructorId),
        ),
      )
      .limit(1);

    if (!enrollment) {
      throw new NotFoundException();
    }

    return enrollment;
  }

  async findOneForAdmin(id: number) {
    const enrollment = await this.database.query.enrollments.findFirst({
      columns: {
        id: true,
        status: true,
        pricePaid: true,
        enrolledAt: true,
        completedAt: true,
        courseId: true,
        studentId: true,
      },
      with: {
        student: { columns: { id: true, name: true, email: true } },
      },
      where: eq(schema.enrollments.id, id),
    });

    if (!enrollment) {
      throw new NotFoundException();
    }

    return enrollment;
  }

  async findMyEnrollmentForCourse(courseId: number, session: UserSession) {
    const enrollment = await this.database.query.enrollments.findFirst({
      columns: {
        id: true,
        status: true,
        pricePaid: true,
        enrolledAt: true,
        completedAt: true,
        courseId: true,
      },
      where: and(
        eq(schema.enrollments.courseId, courseId),
        eq(schema.enrollments.studentId, session.user.id),
      ),
    });

    if (!enrollment) {
      throw new NotFoundException();
    }

    return enrollment;
  }

  async getMyEnrollmentForCourse(courseId: number, session: UserSession) {
    const enrollment = await this.database.query.enrollments.findFirst({
      columns: {
        id: true,
        status: true,
        accessType: true,
        enrolledAt: true,
      },
      where: and(
        eq(schema.enrollments.courseId, courseId),
        eq(schema.enrollments.studentId, session.user.id),
      ),
    });

    return enrollment ?? null;
  }

  async findEnrollmentsForCourse(
    courseId: number,
    session: UserSession,
    params: EnrollmentsQueryParams,
  ) {
    await this.courseOwnershipService.assertCourseOwnership(courseId, session);

    const { status, page = 1, limit = 10 } = params;
    const offset = (page - 1) * limit;
    const where = this.buildEnrollmentConditions({
      courseId,
      status,
    });

    const enrollments = await this.database.query.enrollments.findMany({
      columns: {
        id: true,
        status: true,
        pricePaid: true,
        enrolledAt: true,
        completedAt: true,
      },
      with: {
        student: { columns: { id: true, name: true, email: true } },
      },
      where,
      orderBy: desc(schema.enrollments.enrolledAt),
      limit: limit + 1,
      offset,
    });

    return paginate(enrollments, limit, page);
  }

  async findAllEnrollmentsForCourse(
    courseId: number,
    params: EnrollmentsQueryParams,
  ) {
    const { status, page = 1, limit = 10 } = params;
    const offset = (page - 1) * limit;
    const where = this.buildEnrollmentConditions({
      courseId,
      status,
    });

    const enrollments = await this.database.query.enrollments.findMany({
      columns: {
        id: true,
        status: true,
        pricePaid: true,
        enrolledAt: true,
        completedAt: true,
      },
      with: {
        student: { columns: { id: true, name: true, email: true } },
      },
      where,
      orderBy: desc(schema.enrollments.enrolledAt),
      limit: limit + 1,
      offset,
    });

    return paginate(enrollments, limit, page);
  }

  async update(
    id: number,
    updateEnrollmentDto: UpdateEnrollmentDto,
    session: UserSession,
  ) {
    const [enrollment] = await this.database
      .select()
      .from(schema.enrollments)
      .where(eq(schema.enrollments.id, id))
      .limit(1);

    if (!enrollment) {
      throw new NotFoundException();
    }

    const isAdmin = this.authorizationService.isAdmin(session);

    if (!isAdmin && enrollment.studentId !== session.user.id) {
      throw new ForbiddenException();
    }

    if (!isAdmin) {
      if (
        updateEnrollmentDto.status !== 'cancelled' ||
        enrollment.status !== 'active'
      ) {
        throw new ForbiddenException(
          'Students can only cancel an active enrollment',
        );
      }
    }

    if (
      updateEnrollmentDto.status === 'completed' &&
      enrollment.accessType !== 'full'
    ) {
      throw new BadRequestException(
        'Only a full-access enrollment can be marked completed',
      );
    }

    const [updated] = await this.database
      .update(schema.enrollments)
      .set({
        status: updateEnrollmentDto.status,
        ...(updateEnrollmentDto.status === 'completed'
          ? { completedAt: new Date() }
          : {}),
      })
      .where(eq(schema.enrollments.id, id))
      .returning();

    if (
      updateEnrollmentDto.status === 'completed' &&
      enrollment.status !== 'completed'
    ) {
      const course = await this.database.query.courses.findFirst({
        where: eq(schema.courses.id, enrollment.courseId),
        columns: { title: true, teacherId: true },
      });

      if (course) {
        this.eventEmitter.emit('course.completed', {
          enrollmentId: id,
          studentId: enrollment.studentId,
          teacherId: course.teacherId,
          courseTitle: course.title,
          courseId: enrollment.courseId,
        });
      }
    }

    return updated;
  }

  async remove(id: number): Promise<{ success: boolean }> {
    const [enrollment] = await this.database
      .select()
      .from(schema.enrollments)
      .where(eq(schema.enrollments.id, id))
      .limit(1);

    if (!enrollment) {
      throw new NotFoundException();
    }

    await this.database
      .delete(schema.enrollments)
      .where(eq(schema.enrollments.id, id));

    return { success: true };
  }
}
