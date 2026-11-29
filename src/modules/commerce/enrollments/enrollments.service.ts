import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserSession } from '@thallesp/nestjs-better-auth';
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { paginate } from '@utils/pagination.util';
import type { CsvValue } from '../finance/finance-csv.util';
import { AuthorizationService } from '@shared/authorization.service';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { isDiscountActive } from '@modules/courses/pricing-rules';
import { InstructorContextService } from '@shared/instructor-context.service';
import { MemberScopeService } from '@shared/member-scope.service';
import { TransactionsService } from '../transactions/transactions.service';
import { PaymentsService } from '../payments/payments.service';
import { CouponsService } from '../coupons/coupons.service';
import { ModuleProgressService } from '@modules/live-classes/module-progress/module-progress.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PENDING_VERIFICATION, findPendingPayment } from './enrollment-state';
import { computeBundleLocks } from './bundle-order';
import { CreateEnrollmentIntentDto } from './dto/create-enrollment-intent.dto';
import { UpdateEnrollmentDto } from './dto/update-enrollment.dto';

type EnrollmentSortColumn =
  'enrolledAt' | 'completedAt' | 'pricePaid' | 'status' | 'crn';

type ScopedCourseIds = ReturnType<MemberScopeService['courseIdsWhere']>;

export interface EnrollmentModuleMeta {
  id: number;
  title: string;
  order: number;
  startTime: Date | null;
}

export interface EnrollmentModuleCell {
  moduleId: number;
  access: 'course' | 'module' | 'none';
  pricePaid: string | null;
  isRefunded: boolean;
  attendance: 'present' | 'late' | 'absent' | null;
}

interface EnrollmentsQueryParams {
  scopedCourseIds?: ScopedCourseIds;
  id?: number;
  studentId?: string;
  status?: 'active' | 'completed' | 'cancelled' | 'refunded';
  courseId?: number;
  categoryId?: number;
  instructorId?: string;
  trial?: 'only' | 'exclude';
  sortBy?: EnrollmentSortColumn;
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

const EXPORT_PAGE_SIZE = 100;
const EXPORT_MAX_PAGES = 500;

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

function publicTransaction(
  transaction: Pick<
    typeof schema.transactions.$inferSelect,
    'id' | 'amount' | 'status'
  >,
) {
  return {
    id: transaction.id,
    amount: transaction.amount,
    status: transaction.status,
  };
}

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
    private readonly memberScope: MemberScopeService,
    private readonly moduleProgressService: ModuleProgressService,
    private readonly config: ConfigService,
  ) {}

  private async assertProfileComplete(userId: string) {
    if (this.config.get<string>('ENROLLMENT_REQUIRES_PHONE') !== 'true') return;

    const profile = await this.database.query.user.findFirst({
      where: eq(schema.user.id, userId),
      columns: { phoneNumber: true },
    });
    if (!profile?.phoneNumber?.trim()) {
      throw new BadRequestException({
        code: 'PROFILE_INCOMPLETE',
        message: 'Please add your phone number to your profile to continue.',
      });
    }
  }

  private async nextCrn(
    courseId: number,
    tx: Pick<NodePgDatabase<typeof schema>, 'insert' | 'select' | 'update'>,
  ): Promise<number> {
    const [{ maxCrn }] = await tx
      .select({
        maxCrn: sql<number>`coalesce(max(${schema.enrollments.crn}), 0)`,
      })
      .from(schema.enrollments)
      .where(eq(schema.enrollments.courseId, courseId));

    const nextValue = maxCrn + 1;
    const [row] = await tx
      .insert(schema.crnCounters)
      .values({ courseId, nextCrn: nextValue })
      .onConflictDoUpdate({
        target: schema.crnCounters.courseId,
        set: {
          nextCrn: sql`greatest(${schema.crnCounters.nextCrn} + 1, ${nextValue})`,
        },
      })
      .returning({ nextCrn: schema.crnCounters.nextCrn });
    return row.nextCrn;
  }

  private buildEnrollmentConditions(params: {
    scopedCourseIds?: ScopedCourseIds;
    id?: number;
    studentId?: number | string;
    status?: 'active' | 'completed' | 'cancelled' | 'refunded';
    courseId?: number;
    categoryId?: number;
    instructorId?: string;
    trial?: 'only' | 'exclude';
  }): SQL | undefined {
    const conditions: SQL[] = [];

    if (params.trial) {
      const trialOnly = and(
        eq(schema.enrollments.accessType, 'partial'),
        sql`NOT EXISTS (
          SELECT 1 FROM ${schema.moduleEnrollments}
          WHERE ${schema.moduleEnrollments.studentId} = ${schema.enrollments.studentId}
            AND ${schema.moduleEnrollments.courseId} = ${schema.enrollments.courseId}
            AND ${schema.moduleEnrollments.status} IN ('active', 'completed')
            AND ${schema.moduleEnrollments.pricePaid}::numeric > 0
        )`,
      )!;
      conditions.push(
        params.trial === 'only' ? trialOnly : sql`NOT (${trialOnly})`,
      );
    }

    if (params.id !== undefined)
      conditions.push(eq(schema.enrollments.id, params.id));
    if (params.studentId !== undefined)
      conditions.push(
        eq(schema.enrollments.studentId, params.studentId.toString()),
      );
    if (params.status)
      conditions.push(eq(schema.enrollments.status, params.status));
    if (params.courseId !== undefined)
      conditions.push(eq(schema.enrollments.courseId, params.courseId));
    if (params.scopedCourseIds)
      conditions.push(
        inArray(schema.enrollments.courseId, params.scopedCourseIds),
      );
    if (params.categoryId !== undefined)
      conditions.push(
        inArray(
          schema.enrollments.courseId,
          this.database
            .select({ id: schema.courses.id })
            .from(schema.courses)
            .where(eq(schema.courses.categoryId, params.categoryId)),
        ),
      );
    if (params.instructorId !== undefined)
      conditions.push(
        inArray(
          schema.enrollments.courseId,
          this.database
            .select({ id: schema.courses.id })
            .from(schema.courses)
            .where(eq(schema.courses.teacherId, params.instructorId)),
        ),
      );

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
    const [enrollmentRow, pending, course] = await Promise.all([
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
          discountStartsAt: true,
          discountEndsAt: true,
          isFree: true,
          isPublished: true,
          enrollmentOpen: true,
          teacherId: true,
          totalSeats: true,
          isHiddenFromApp: true,
        },
      }),
    ]);

    if (!course || !course.isPublished) {
      throw new NotFoundException('Course not found');
    }

    const existing =
      enrollmentRow && ['active', 'completed'].includes(enrollmentRow.status)
        ? enrollmentRow
        : undefined;

    if (!existing && !pending) {
      if (course.isHiddenFromApp) {
        throw new NotFoundException('Course not found');
      }
      await this.assertProfileComplete(session.user.id);
      if (course.totalSeats !== null) {
        const [taken] = await this.database
          .select({ count: count() })
          .from(schema.enrollments)
          .where(
            and(
              eq(schema.enrollments.courseId, dto.courseId),
              inArray(schema.enrollments.status, ['active', 'completed']),
            ),
          );
        if (taken.count >= course.totalSeats) {
          throw new ForbiddenException('errors.course_full');
        }
      }
    }

    if (!course.enrollmentOpen && !existing && !pending) {
      throw new ForbiddenException('Enrollment is closed for this course');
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
            crn: await this.nextCrn(dto.courseId, tx),
          })
          .onConflictDoUpdate({
            target: [schema.enrollments.studentId, schema.enrollments.courseId],
            set: { accessType: 'full', pricePaid: '0', status: 'active' },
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
        courseId: course.id,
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

      const crn = await this.nextCrn(dto.courseId, this.database);
      const [enrollment] = await this.database
        .insert(schema.enrollments)
        .values({
          studentId: session.user.id,
          courseId: dto.courseId,
          accessType: 'free',
          pricePaid: '0',
          crn,
        })
        .onConflictDoUpdate({
          target: [schema.enrollments.studentId, schema.enrollments.courseId],
          set: { accessType: 'free', pricePaid: '0', status: 'active' },
        })
        .returning(ENROLLMENT_INTENT_COLUMNS);

      this.eventEmitter.emit('enrollment.created', {
        enrollmentId: enrollment.id,
        studentId: session.user.id,
        studentName: session.user.name,
        teacherId: course.teacherId,
        courseTitle: course.title,
        courseId: course.id,
      });

      return { enrollment, status: 'active', isFree: true };
    }

    if (pending) {
      if (await this.pendingMatchesRequest(pending, dto)) {
        if (dto.provider === 'manual') {
          return {
            transaction: publicTransaction(pending),
            status: 'pending',
            isFree: false,
          };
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
      isDiscountActive(course.discountStartsAt, course.discountEndsAt)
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

    if (Number(amount) === 0) {
      const completed = await this.transactionsService.completeFromGateway(
        transaction.id,
        {},
        { silent: true },
      );

      const granted = await this.database.query.enrollments.findFirst({
        where: and(
          eq(schema.enrollments.studentId, session.user.id),
          eq(schema.enrollments.courseId, course.id),
        ),
        columns: { id: true },
      });
      this.eventEmitter.emit('enrollment.created', {
        enrollmentId: granted?.id ?? course.id,
        studentId: session.user.id,
        studentName: session.user.name,
        teacherId: course.teacherId,
        courseTitle: course.title,
        courseId: course.id,
      });

      return {
        transaction: publicTransaction(completed),
        status: 'completed',
        isFree: true,
      };
    }

    this.eventEmitter.emit('transaction.initiated', {
      transactionId: transaction.id,
      provider: dto.provider ?? 'esewa',
      studentId: session.user.id,
      studentName: session.user.name,
      teacherId: course.teacherId,
      courseTitle: course.title,
    });

    if (dto.provider === 'manual') {
      return {
        transaction: publicTransaction(transaction),
        status: 'pending',
        isFree: false,
      };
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

    const locks = await computeBundleLocks(this.database, courseId, studentId);
    const lockedReason = bundleIds
      .map((id) => locks.get(id) ?? null)
      .find((reason) => reason !== null);
    if (lockedReason === 'previous_unpaid') {
      throw new ConflictException('Pay the earlier installment first');
    }
    if (lockedReason === 'previous_classes_pending') {
      throw new ConflictException(
        'This installment opens after the classes of the earlier installment finish',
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
      where: and(
        sql`${schema.transactions.amount}::numeric > 0`,
        or(
          ...uniquePairs.map((r) =>
            and(
              eq(schema.transactions.studentId, r.studentId),
              eq(schema.transactions.courseId, r.courseId),
            ),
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
      scopedCourseIds,
      id,
      studentId,
      status,
      courseId,
      categoryId,
      instructorId,
      trial,
      sortBy,
      sortOrder,
      page = 1,
      limit = 10,
    } = params;

    const offset = (page - 1) * limit;
    const where = this.buildEnrollmentConditions({
      scopedCourseIds,
      id,
      studentId,
      status,
      courseId,
      categoryId,
      instructorId,
      trial,
    });

    const enrollments = await this.database.query.enrollments.findMany({
      columns: {
        id: true,
        status: true,
        accessType: true,
        pricePaid: true,
        enrolledAt: true,
        completedAt: true,
        studentId: true,
        courseId: true,
        crn: true,
      },
      with: {
        student: {
          columns: {
            id: true,
            name: true,
            email: true,
            phoneNumber: true,
            whatsappNumber: true,
            dateOfBirth: true,
            address: true,
            currentAddress: true,
            homeAddress: true,
            occupation: true,
            academic: true,
          },
        },
        course: { columns: { title: true } },
      },
      where,
      orderBy: this.resolveEnrollmentOrderBy(sortBy, sortOrder),
      limit: limit + 1,
      offset,
    });

    const page_ = paginate(enrollments, limit, page);
    const withTransactions = await this.attachTransactions(page_.data);
    return { ...page_, data: await this.attachModuleStats(withTransactions) };
  }

  async exportForAdmin(
    params: Omit<EnrollmentsQueryParams, 'page' | 'limit'>,
  ): Promise<Record<string, CsvValue>[]> {
    const rows: Record<string, CsvValue>[] = [];
    for (let page = 1; page <= EXPORT_MAX_PAGES; page++) {
      const result = await this.findAllForAdmin({
        ...params,
        page,
        limit: EXPORT_PAGE_SIZE,
      });
      for (const row of result.data) {
        rows.push({
          name: row.student?.name,
          email: row.student?.email,
          phoneNumber: row.student?.phoneNumber,
          whatsappNumber: row.student?.whatsappNumber,
          dateOfBirth: row.student?.dateOfBirth,
          currentAddress: row.student?.currentAddress ?? row.student?.address,
          homeAddress: row.student?.homeAddress,
          occupation: row.student?.occupation,
          academic: row.student?.academic,
          course: row.course?.title,
          crn: row.crn,
          status: row.status,
          type: row.isFreeTrial ? 'free trial' : row.accessType,
          totalPaid: row.totalPaid,
          enrolledAt: row.enrolledAt,
          completedAt: row.completedAt,
        });
      }
      if (!result.hasMore) break;
    }
    return rows;
  }

  private async attachModuleStats<
    T extends {
      studentId: string;
      courseId: number;
      status: string;
      accessType: 'free' | 'partial' | 'full';
      pricePaid: string | null;
    },
  >(rows: T[]) {
    type WithStats = T & {
      totalPaid: string;
      attendance: { present: number; total: number };
      modulesCompleted: { completed: number; total: number };
      modules: EnrollmentModuleMeta[];
      cells: EnrollmentModuleCell[];
      isFreeTrial: boolean;
    };

    const empty = (row: T): WithStats => ({
      ...row,
      totalPaid: row.pricePaid ?? '0',
      attendance: { present: 0, total: 0 },
      modulesCompleted: { completed: 0, total: 0 },
      modules: [],
      cells: [],
      isFreeTrial: false,
    });

    const relevant = rows.filter((r) => r.accessType !== 'free');
    if (relevant.length === 0) return rows.map(empty);

    const courseIds = [...new Set(relevant.map((r) => r.courseId))];

    const modules = await this.database
      .select({
        id: schema.courseModules.id,
        courseId: schema.courseModules.courseId,
        title: schema.courseModules.title,
        order: schema.courseModules.order,
        startTime: schema.courses.startTime,
      })
      .from(schema.courseModules)
      .innerJoin(
        schema.courses,
        eq(schema.courses.id, schema.courseModules.courseId),
      )
      .where(
        and(
          inArray(schema.courseModules.courseId, courseIds),
          eq(schema.courseModules.type, 'regular'),
        ),
      )
      .orderBy(
        asc(schema.courseModules.courseId),
        asc(schema.courseModules.order),
      );

    const moduleIds = modules.map((m) => m.id);
    const modulesByCourse = new Map<number, typeof modules>();
    for (const m of modules) {
      const list = modulesByCourse.get(m.courseId) ?? [];
      list.push(m);
      modulesByCourse.set(m.courseId, list);
    }

    const [moduleEnrollments, attendance, progress] = await Promise.all([
      this.database
        .select({
          studentId: schema.moduleEnrollments.studentId,
          moduleId: schema.moduleEnrollments.moduleId,
          courseId: schema.moduleEnrollments.courseId,
          pricePaid: schema.moduleEnrollments.pricePaid,
          status: schema.moduleEnrollments.status,
        })
        .from(schema.moduleEnrollments)
        .where(inArray(schema.moduleEnrollments.courseId, courseIds)),
      this.database
        .select({
          studentId: schema.moduleAttendance.studentId,
          moduleId: schema.moduleAttendance.moduleId,
          status: schema.moduleAttendance.status,
        })
        .from(schema.moduleAttendance)
        .where(inArray(schema.moduleAttendance.moduleId, moduleIds)),
      this.database
        .select({
          studentId: schema.moduleProgress.studentId,
          moduleId: schema.moduleProgress.moduleId,
          isCompleted: schema.moduleProgress.isCompleted,
        })
        .from(schema.moduleProgress)
        .where(inArray(schema.moduleProgress.moduleId, moduleIds)),
    ]);

    const moduleEnrollmentByKey = new Map(
      moduleEnrollments.map((e) => [`${e.studentId}:${e.moduleId}`, e]),
    );
    const attendanceByKey = new Map(
      attendance.map((a) => [`${a.studentId}:${a.moduleId}`, a]),
    );
    const progressByKey = new Map(
      progress.map((p) => [`${p.studentId}:${p.moduleId}`, p]),
    );
    const paidByPair = new Map<string, number>();
    for (const e of moduleEnrollments) {
      const key = `${e.studentId}:${e.courseId}`;
      paidByPair.set(
        key,
        (paidByPair.get(key) ?? 0) + Number(e.pricePaid ?? 0),
      );
    }

    return rows.map((row): WithStats => {
      if (row.accessType === 'free') return empty(row);

      const courseModules = modulesByCourse.get(row.courseId) ?? [];
      const isFullAccess = row.accessType === 'full';
      const courseRefunded = row.status === 'refunded';

      const cells = courseModules.map((courseModule): EnrollmentModuleCell => {
        const key = `${row.studentId}:${courseModule.id}`;
        const found = moduleEnrollmentByKey.get(key);
        const moduleEnrollment =
          found?.status === 'cancelled' ? undefined : found;
        const record = attendanceByKey.get(key);

        const access = isFullAccess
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
              : access === 'course' && courseRefunded,
          attendance: access === 'none' ? null : (record?.status ?? null),
        };
      });

      const paidTotal = paidByPair.get(`${row.studentId}:${row.courseId}`) ?? 0;
      const accessible = cells.filter((c) => c.access !== 'none');
      const present = accessible.filter(
        (c) => c.attendance === 'present',
      ).length;
      const completed = accessible.filter(
        (c) => progressByKey.get(`${row.studentId}:${c.moduleId}`)?.isCompleted,
      ).length;

      return {
        ...row,
        pricePaid: isFullAccess ? row.pricePaid : paidTotal.toFixed(2),
        totalPaid: isFullAccess ? (row.pricePaid ?? '0') : paidTotal.toFixed(2),
        attendance: { present, total: accessible.length },
        modulesCompleted: { completed, total: accessible.length },
        modules: courseModules.map(({ courseId: _courseId, ...meta }) => meta),
        cells,
        isFreeTrial: row.accessType === 'partial' && paidTotal === 0,
      };
    });
  }

  async getEnrollmentTimeline(id: number) {
    const enrollment = await this.database.query.enrollments.findFirst({
      columns: {
        id: true,
        studentId: true,
        courseId: true,
        accessType: true,
      },
      where: eq(schema.enrollments.id, id),
    });
    if (!enrollment) throw new NotFoundException();

    const modules = await this.database
      .select({
        id: schema.courseModules.id,
        title: schema.courseModules.title,
        startTime: schema.courses.startTime,
        order: schema.courseModules.order,
      })
      .from(schema.courseModules)
      .innerJoin(
        schema.courses,
        eq(schema.courses.id, schema.courseModules.courseId),
      )
      .where(
        and(
          eq(schema.courseModules.courseId, enrollment.courseId),
          eq(schema.courseModules.type, 'regular'),
        ),
      )
      .orderBy(asc(schema.courseModules.order));

    if (modules.length === 0 || enrollment.accessType === 'free') {
      return { modules: [] };
    }

    const moduleIds = modules.map((m) => m.id);

    const [moduleEnrollments, attendance, progress] = await Promise.all([
      this.database
        .select({ moduleId: schema.moduleEnrollments.moduleId })
        .from(schema.moduleEnrollments)
        .where(
          and(
            eq(schema.moduleEnrollments.studentId, enrollment.studentId),
            inArray(schema.moduleEnrollments.moduleId, moduleIds),
          ),
        ),
      this.database
        .select({
          moduleId: schema.moduleAttendance.moduleId,
          status: schema.moduleAttendance.status,
          markedAt: schema.moduleAttendance.markedAt,
        })
        .from(schema.moduleAttendance)
        .where(
          and(
            eq(schema.moduleAttendance.studentId, enrollment.studentId),
            inArray(schema.moduleAttendance.moduleId, moduleIds),
          ),
        ),
      this.database
        .select({
          moduleId: schema.moduleProgress.moduleId,
          isCompleted: schema.moduleProgress.isCompleted,
          completedAt: schema.moduleProgress.completedAt,
        })
        .from(schema.moduleProgress)
        .where(
          and(
            eq(schema.moduleProgress.studentId, enrollment.studentId),
            inArray(schema.moduleProgress.moduleId, moduleIds),
          ),
        ),
    ]);

    const enrolledModuleIds = new Set(moduleEnrollments.map((e) => e.moduleId));
    const attendanceByModule = new Map(attendance.map((a) => [a.moduleId, a]));
    const progressByModule = new Map(progress.map((p) => [p.moduleId, p]));

    const accessible = modules.filter(
      (m) => enrollment.accessType === 'full' || enrolledModuleIds.has(m.id),
    );

    return {
      modules: accessible.map((m) => {
        const record = attendanceByModule.get(m.id);
        const prog = progressByModule.get(m.id);
        return {
          id: m.id,
          title: m.title,
          date: m.startTime,
          attendance: record?.status ?? null,
          markedAt: record?.markedAt ?? null,
          isCompleted: prog?.isCompleted ?? false,
          completedAt: prog?.completedAt ?? null,
        };
      }),
    };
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
        accessType: true,
        pricePaid: true,
        enrolledAt: true,
        completedAt: true,
        courseId: true,
      },
      with: {
        course: {
          columns: { id: true, title: true, slug: true, thumbnail: true },
          with: { teacher: { columns: { id: true, name: true } } },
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
      id?: number;
      status?: 'active' | 'completed' | 'cancelled' | 'refunded';
      courseId?: number;
      sortBy?: EnrollmentSortColumn;
      sortOrder?: 'asc' | 'desc';
      page?: number;
      limit?: number;
    },
  ) {
    const {
      id,
      status,
      courseId,
      sortBy,
      sortOrder,
      page = 1,
      limit = 10,
    } = params;

    const offset = (page - 1) * limit;

    const instructorId = this.instructorContext.resolveInstructorId(session);

    const conditions: (SQL | undefined)[] = [
      eq(schema.courses.teacherId, instructorId),
    ];

    if (id !== undefined) conditions.push(eq(schema.enrollments.id, id));
    if (courseId) conditions.push(eq(schema.enrollments.courseId, courseId));
    if (status) conditions.push(eq(schema.enrollments.status, status));

    const rows = await this.database
      .select({
        id: schema.enrollments.id,
        status: schema.enrollments.status,
        accessType: schema.enrollments.accessType,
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
    const withTransactions = await this.attachTransactions(page_.data);
    return { ...page_, data: await this.attachModuleStats(withTransactions) };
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
    const instructorId = this.instructorContext.resolveInstructorId(session);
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

    const pendingPayment = await findPendingPayment(
      this.database,
      session.user.id,
      courseId,
    );

    if (enrollment) return { ...enrollment, pendingPayment };

    if (pendingPayment?.paymentState === 'in_review') {
      return {
        id: null,
        status: PENDING_VERIFICATION,
        accessType: null,
        enrolledAt: null,
        pendingPayment,
      };
    }

    return null;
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
    const isOwnEnrollment = enrollment.studentId === session.user.id;
    const isInstructor =
      !isOwnEnrollment &&
      (await this.authorizationService.isInstructor(session));

    if (!isAdmin && !isInstructor && !isOwnEnrollment) {
      throw new ForbiddenException();
    }

    if (isAdmin) {
      await this.memberScope.assertCoursesInScope(session, [
        enrollment.courseId,
      ]);
    } else if (isInstructor) {
      await this.courseOwnershipService.assertCourseOwnership(
        enrollment.courseId,
        session,
      );
    }

    if (!isAdmin && !isInstructor) {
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

  async remove(
    id: number,
    session: UserSession,
  ): Promise<{ success: boolean }> {
    const [enrollment] = await this.database
      .select()
      .from(schema.enrollments)
      .where(eq(schema.enrollments.id, id))
      .limit(1);

    if (!enrollment) {
      throw new NotFoundException();
    }

    await this.memberScope.assertCoursesInScope(session, [enrollment.courseId]);

    await this.database
      .delete(schema.enrollments)
      .where(eq(schema.enrollments.id, id));

    return { success: true };
  }
}
