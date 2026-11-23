import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, count, eq, gte, inArray, lte, ne } from 'drizzle-orm';

import { parseRangeEnd, parseRangeStart } from '@utils/date-range.util';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { paginate } from '@utils/pagination.util';
import { CreateCouponDto } from './dto/create-coupon.dto';
import { UpdateCouponDto } from './dto/update-coupon.dto';
import { CouponsQueryDto } from './dto/coupons-query.dto';
import { MemberScopeService } from '@shared/member-scope.service';

type ScopedCourseIds = ReturnType<MemberScopeService['courseIdsWhere']>;

interface AdminCouponsQueryParams extends CouponsQueryDto {
  scopedCourseIds?: ScopedCourseIds;
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function parseCouponDate(value: string, edge: 'start' | 'end'): Date {
  if (!DATE_ONLY.test(value)) return new Date(value);
  return new Date(
    edge === 'start'
      ? `${value}T00:00:00+05:45`
      : `${value}T23:59:59.999+05:45`,
  );
}

@Injectable()
export class CouponsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  private async setCourses(
    tx: Pick<NodePgDatabase<typeof schema>, 'insert' | 'delete'>,
    couponId: number,
    courseIds: number[] | undefined,
  ) {
    await tx
      .delete(schema.couponCourses)
      .where(eq(schema.couponCourses.couponId, couponId));

    if (courseIds && courseIds.length > 0) {
      await tx.insert(schema.couponCourses).values(
        [...new Set(courseIds)].map((courseId) => ({
          couponId,
          courseId,
        })),
      );
    }
  }

  private async assertCoursesExist(courseIds: number[] | undefined) {
    const unique = [...new Set(courseIds ?? [])];
    if (unique.length === 0) return;

    const found = await this.database
      .select({ id: schema.courses.id })
      .from(schema.courses)
      .where(inArray(schema.courses.id, unique));
    if (found.length !== unique.length) {
      throw new BadRequestException('One or more courses do not exist');
    }
  }

  async create(dto: CreateCouponDto, createdById: string) {
    await this.assertCoursesExist(dto.courseIds);

    const existing = await this.database.query.coupons.findFirst({
      where: eq(schema.coupons.code, dto.code.toUpperCase()),
      columns: { id: true },
    });
    if (existing) {
      throw new ConflictException('A coupon with this code already exists');
    }

    return this.database.transaction(async (tx) => {
      const [coupon] = await tx
        .insert(schema.coupons)
        .values({
          code: dto.code.toUpperCase(),
          type: dto.type,
          value: dto.value.toString(),
          maxRedemptions: dto.maxRedemptions,
          perUserLimit: dto.perUserLimit ?? 1,
          minAmount: dto.minAmount?.toString(),
          validFrom: dto.validFrom
            ? parseCouponDate(dto.validFrom, 'start')
            : undefined,
          validUntil: dto.validUntil
            ? parseCouponDate(dto.validUntil, 'end')
            : undefined,
          isActive: dto.isActive ?? true,
          createdById,
        })
        .returning();

      await this.setCourses(tx, coupon.id, dto.courseIds);

      return coupon;
    });
  }

  async update(id: number, dto: UpdateCouponDto) {
    await this.assertCoursesExist(dto.courseIds);
    return this.database.transaction(async (tx) => {
      const [updated] = await tx
        .update(schema.coupons)
        .set({
          ...(dto.code !== undefined ? { code: dto.code.toUpperCase() } : {}),
          type: dto.type,
          value: dto.value?.toString(),
          maxRedemptions: dto.maxRedemptions,
          perUserLimit: dto.perUserLimit ?? undefined,
          minAmount: dto.minAmount === null ? null : dto.minAmount?.toString(),
          validFrom:
            dto.validFrom === null
              ? null
              : dto.validFrom
                ? parseCouponDate(dto.validFrom, 'start')
                : undefined,
          validUntil:
            dto.validUntil === null
              ? null
              : dto.validUntil
                ? parseCouponDate(dto.validUntil, 'end')
                : undefined,
          isActive: dto.isActive,
        })
        .where(eq(schema.coupons.id, id))
        .returning();

      if (!updated) {
        throw new NotFoundException(`Coupon with ID ${id} not found`);
      }

      if (dto.courseIds !== undefined) {
        await this.setCourses(tx, id, dto.courseIds);
      }

      return updated;
    });
  }

  async remove(id: number) {
    const [deleted] = await this.database
      .delete(schema.coupons)
      .where(eq(schema.coupons.id, id))
      .returning();

    if (!deleted) {
      throw new NotFoundException(`Coupon with ID ${id} not found`);
    }

    return { success: true };
  }

  private createdRange(query: { from?: string; to?: string }) {
    const from = parseRangeStart(query.from);
    const to = parseRangeEnd(query.to);
    return [
      from ? gte(schema.coupons.createdAt, from) : undefined,
      to ? lte(schema.coupons.createdAt, to) : undefined,
    ];
  }

  async findAllForAdmin(query: AdminCouponsQueryParams) {
    const { limit = 10, page = 1, search, isActive } = query;
    const offset = (page - 1) * limit;

    const where = and(
      ...this.createdRange(query),
      isActive !== undefined
        ? eq(schema.coupons.isActive, isActive)
        : undefined,
      search ? eq(schema.coupons.code, search.toUpperCase()) : undefined,
      query.scopedCourseIds
        ? inArray(
            schema.coupons.id,
            this.database
              .selectDistinct({ id: schema.couponCourses.couponId })
              .from(schema.couponCourses)
              .where(
                inArray(schema.couponCourses.courseId, query.scopedCourseIds),
              ),
          )
        : undefined,
    );

    const rows = await this.database.query.coupons.findMany({
      where,
      with: { courses: { columns: { courseId: true } } },
      orderBy: (coupons, { desc }) => [desc(coupons.createdAt)],
      limit: limit + 1,
      offset,
    });

    return paginate(rows, limit, page);
  }

  async findAllForInstructor(instructorId: string, query: CouponsQueryDto) {
    const { limit = 10, page = 1 } = query;
    const offset = (page - 1) * limit;

    const rows = await this.database
      .selectDistinct({
        id: schema.coupons.id,
        code: schema.coupons.code,
        type: schema.coupons.type,
        value: schema.coupons.value,
        maxRedemptions: schema.coupons.maxRedemptions,
        perUserLimit: schema.coupons.perUserLimit,
        minAmount: schema.coupons.minAmount,
        validFrom: schema.coupons.validFrom,
        validUntil: schema.coupons.validUntil,
        isActive: schema.coupons.isActive,
        createdAt: schema.coupons.createdAt,
      })
      .from(schema.coupons)
      .innerJoin(
        schema.couponCourses,
        eq(schema.couponCourses.couponId, schema.coupons.id),
      )
      .innerJoin(
        schema.courses,
        eq(schema.courses.id, schema.couponCourses.courseId),
      )
      .where(
        and(
          eq(schema.courses.teacherId, instructorId),
          ...this.createdRange(query),
        ),
      )
      .orderBy(schema.coupons.id)
      .limit(limit + 1)
      .offset(offset);

    return paginate(rows, limit, page);
  }

  async findOneForAdmin(id: number) {
    const coupon = await this.database.query.coupons.findFirst({
      where: eq(schema.coupons.id, id),
      with: { courses: { columns: { courseId: true } } },
    });

    if (!coupon) {
      throw new NotFoundException(`Coupon with ID ${id} not found`);
    }

    return coupon;
  }

  private async countLiveRedemptions(
    executor: Pick<NodePgDatabase<typeof schema>, 'select'>,
    couponId: number,
    studentId?: string,
  ): Promise<number> {
    const [{ value }] = await executor
      .select({ value: count() })
      .from(schema.couponRedemptions)
      .innerJoin(
        schema.transactions,
        eq(schema.couponRedemptions.transactionId, schema.transactions.id),
      )
      .where(
        and(
          eq(schema.couponRedemptions.couponId, couponId),
          studentId
            ? eq(schema.couponRedemptions.studentId, studentId)
            : undefined,
          ne(schema.transactions.status, 'failed'),
        ),
      );
    return value;
  }

  async validateAndCompute(
    code: string,
    courseId: number,
    amount: string,
    studentId: string,
  ): Promise<{ couponId: number; discountAmount: string }> {
    const coupon = await this.database.query.coupons.findFirst({
      where: eq(schema.coupons.code, code.toUpperCase()),
      with: { courses: { columns: { courseId: true } } },
    });

    if (!coupon || !coupon.isActive) {
      throw new BadRequestException('Invalid coupon code');
    }

    const now = new Date();
    if (coupon.validFrom && now < coupon.validFrom) {
      throw new BadRequestException('Coupon is not yet valid');
    }
    if (coupon.validUntil && now > coupon.validUntil) {
      throw new BadRequestException('Coupon has expired');
    }

    const amountNum = Number(amount);
    if (coupon.minAmount && amountNum < Number(coupon.minAmount)) {
      throw new BadRequestException(
        `Coupon requires a minimum purchase of ${coupon.minAmount}`,
      );
    }

    if (
      coupon.courses.length > 0 &&
      !coupon.courses.some((c) => c.courseId === courseId)
    ) {
      throw new BadRequestException('Coupon is not applicable to this course');
    }

    if (coupon.maxRedemptions !== null) {
      const totalRedemptions = await this.countLiveRedemptions(
        this.database,
        coupon.id,
      );

      if (totalRedemptions >= coupon.maxRedemptions) {
        throw new BadRequestException('Coupon redemption limit reached');
      }
    }

    const studentRedemptions = await this.countLiveRedemptions(
      this.database,
      coupon.id,
      studentId,
    );

    if (studentRedemptions >= coupon.perUserLimit) {
      throw new BadRequestException(
        'You have already used this coupon the maximum number of times',
      );
    }

    const rawDiscount =
      coupon.type === 'percentage'
        ? (amountNum * Number(coupon.value)) / 100
        : Number(coupon.value);
    const discountAmount = Math.min(rawDiscount, amountNum);

    return { couponId: coupon.id, discountAmount: discountAmount.toFixed(2) };
  }

  async lockAndRevalidateRedemption(
    tx: NodePgDatabase<typeof schema>,
    couponId: number,
    studentId: string,
  ) {
    const [coupon] = await tx
      .select()
      .from(schema.coupons)
      .where(eq(schema.coupons.id, couponId))
      .for('update');

    if (!coupon) {
      throw new NotFoundException(`Coupon with ID ${couponId} not found`);
    }

    if (coupon.maxRedemptions !== null) {
      const totalRedemptions = await this.countLiveRedemptions(tx, couponId);

      if (totalRedemptions >= coupon.maxRedemptions) {
        throw new ConflictException('Coupon redemption limit reached');
      }
    }

    const studentRedemptions = await this.countLiveRedemptions(
      tx,
      couponId,
      studentId,
    );

    if (studentRedemptions >= coupon.perUserLimit) {
      throw new ConflictException(
        'You have already used this coupon the maximum number of times',
      );
    }
  }

  async recordRedemption(
    tx: Pick<NodePgDatabase<typeof schema>, 'insert'>,
    data: {
      couponId: number;
      studentId: string;
      transactionId: number;
      discountAmount: string;
    },
  ) {
    await tx.insert(schema.couponRedemptions).values(data);
  }
}
