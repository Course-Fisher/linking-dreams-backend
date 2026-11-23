import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

import { eq } from 'drizzle-orm';

import { schema } from '@db/schema';
import { CouponsService } from '@modules/commerce/coupons/coupons.service';
import { createTestDatabase } from '../helpers/database';
import { createFactories } from '../helpers/factories';

const handle = await createTestDatabase();
const factories = createFactories(handle.db);
const service = new CouponsService(handle.db);

afterAll(() => handle.close());
beforeEach(() => handle.reset());

async function seed() {
  const admin = await factories.user();
  const teacher = await factories.user();
  const student = await factories.user();
  const course = await factories.course(teacher.id);
  const otherCourse = await factories.course(teacher.id);
  return { admin, teacher, student, course, otherCourse };
}

async function redeem(couponId: number, studentId: string, courseId: number) {
  const [transaction] = await handle.db
    .insert(schema.transactions)
    .values({ studentId, courseId, amount: '900', status: 'completed' })
    .returning();
  await service.recordRedemption(handle.db, {
    couponId,
    studentId,
    transactionId: transaction.id,
    discountAmount: '100',
  });
  return transaction;
}

describe('CouponsService.create', () => {
  test('stores the code upper cased and links the courses', async () => {
    const { admin, course } = await seed();

    const coupon = await service.create(
      {
        code: 'welcome10',
        type: 'percentage',
        value: 10,
        courseIds: [course.id],
      },
      admin.id,
    );

    expect(coupon.code).toBe('WELCOME10');
    expect(coupon.perUserLimit).toBe(1);
    expect(coupon.isActive).toBe(true);

    const found = await service.findOneForAdmin(coupon.id);
    expect(found.courses.map((c) => c.courseId)).toEqual([course.id]);
  });

  test('rejects duplicate codes regardless of case', async () => {
    const { admin } = await seed();
    await service.create({ code: 'SAVE', type: 'fixed', value: 50 }, admin.id);

    await expect(
      service.create({ code: 'save', type: 'fixed', value: 10 }, admin.id),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  test('anchors bare dates to the Nepal day boundaries', async () => {
    const { admin } = await seed();
    const coupon = await service.create(
      {
        code: 'WINDOW',
        type: 'fixed',
        value: 50,
        validFrom: '2026-07-10',
        validUntil: '2026-07-12',
      },
      admin.id,
    );

    expect(coupon.validFrom?.toISOString()).toBe('2026-07-09T18:15:00.000Z');
    expect(coupon.validUntil?.toISOString()).toBe('2026-07-12T18:14:59.999Z');
  });
});

describe('CouponsService.update and remove', () => {
  test('replaces the linked courses', async () => {
    const { admin, course, otherCourse } = await seed();
    const coupon = await service.create(
      { code: 'LINKED', type: 'fixed', value: 50, courseIds: [course.id] },
      admin.id,
    );

    await service.update(coupon.id, {
      isActive: true,
      courseIds: [otherCourse.id],
    });

    const found = await service.findOneForAdmin(coupon.id);
    expect(found.courses.map((c) => c.courseId)).toEqual([otherCourse.id]);
  });

  test('clears optional limits when null is sent', async () => {
    const { admin } = await seed();
    const coupon = await service.create(
      {
        code: 'LIMITED',
        type: 'fixed',
        value: 50,
        maxRedemptions: 5,
        minAmount: 100,
      },
      admin.id,
    );

    const updated = await service.update(coupon.id, {
      maxRedemptions: null,
      minAmount: null,
    });

    expect(updated.maxRedemptions).toBeNull();
    expect(updated.minAmount).toBeNull();
  });

  test('reports missing coupons', async () => {
    await expect(
      service.update(999, { isActive: false }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.remove(999)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.findOneForAdmin(999)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  test('removes a coupon', async () => {
    const { admin } = await seed();
    const coupon = await service.create(
      { code: 'GONE', type: 'fixed', value: 50 },
      admin.id,
    );

    expect(await service.remove(coupon.id)).toEqual({ success: true });
    await expect(service.findOneForAdmin(coupon.id)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('CouponsService.validateAndCompute', () => {
  test('computes a percentage discount', async () => {
    const { admin, student, course } = await seed();
    await service.create(
      { code: 'TEN', type: 'percentage', value: 10 },
      admin.id,
    );

    expect(
      await service.validateAndCompute('ten', course.id, '2000', student.id),
    ).toMatchObject({ discountAmount: '200.00' });
  });

  test('caps a fixed discount at the purchase amount', async () => {
    const { admin, student, course } = await seed();
    await service.create({ code: 'BIG', type: 'fixed', value: 5000 }, admin.id);

    const result = await service.validateAndCompute(
      'BIG',
      course.id,
      '1500',
      student.id,
    );
    expect(result.discountAmount).toBe('1500.00');
  });

  test('rejects unknown and inactive codes', async () => {
    const { admin, student, course } = await seed();
    await service.create(
      { code: 'OFF', type: 'fixed', value: 5, isActive: false },
      admin.id,
    );

    for (const code of ['MISSING', 'OFF']) {
      await expect(
        service.validateAndCompute(code, course.id, '100', student.id),
      ).rejects.toThrow('Invalid coupon code');
    }
  });

  test('rejects coupons outside their validity window', async () => {
    const { admin, student, course } = await seed();
    await service.create(
      {
        code: 'FUTURE',
        type: 'fixed',
        value: 5,
        validFrom: '2999-01-01',
      },
      admin.id,
    );
    await service.create(
      {
        code: 'PAST',
        type: 'fixed',
        value: 5,
        validUntil: '2000-01-01',
      },
      admin.id,
    );

    await expect(
      service.validateAndCompute('FUTURE', course.id, '100', student.id),
    ).rejects.toThrow('not yet valid');
    await expect(
      service.validateAndCompute('PAST', course.id, '100', student.id),
    ).rejects.toThrow('expired');
  });

  test('enforces the minimum purchase amount', async () => {
    const { admin, student, course } = await seed();
    await service.create(
      { code: 'MIN', type: 'fixed', value: 5, minAmount: 1000 },
      admin.id,
    );

    await expect(
      service.validateAndCompute('MIN', course.id, '999', student.id),
    ).rejects.toThrow('minimum purchase');
    expect(
      (await service.validateAndCompute('MIN', course.id, '1000', student.id))
        .discountAmount,
    ).toBe('5.00');
  });

  test('restricts course specific coupons', async () => {
    const { admin, student, course, otherCourse } = await seed();
    await service.create(
      {
        code: 'ONLY',
        type: 'fixed',
        value: 5,
        courseIds: [course.id],
      },
      admin.id,
    );

    await expect(
      service.validateAndCompute('ONLY', otherCourse.id, '100', student.id),
    ).rejects.toThrow('not applicable');
    expect(
      (await service.validateAndCompute('ONLY', course.id, '100', student.id))
        .couponId,
    ).toBeGreaterThan(0);
  });

  test('stops once the global redemption limit is reached', async () => {
    const { admin, student, course } = await seed();
    const other = await factories.user();
    const coupon = await service.create(
      { code: 'ONCE', type: 'fixed', value: 5, maxRedemptions: 1 },
      admin.id,
    );
    await redeem(coupon.id, other.id, course.id);

    await expect(
      service.validateAndCompute('ONCE', course.id, '100', student.id),
    ).rejects.toThrow('redemption limit reached');
  });

  test('enforces the per user limit', async () => {
    const { admin, student, course } = await seed();
    const coupon = await service.create(
      { code: 'SOLO', type: 'fixed', value: 5, perUserLimit: 1 },
      admin.id,
    );
    await redeem(coupon.id, student.id, course.id);

    await expect(
      service.validateAndCompute('SOLO', course.id, '100', student.id),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  test('does not count redemptions from failed transactions', async () => {
    const { admin, student, course } = await seed();
    const coupon = await service.create(
      { code: 'RETRY', type: 'fixed', value: 5, perUserLimit: 1 },
      admin.id,
    );
    const transaction = await redeem(coupon.id, student.id, course.id);
    await handle.db
      .update(schema.transactions)
      .set({ status: 'failed' })
      .where(eq(schema.transactions.id, transaction.id));

    expect(
      (await service.validateAndCompute('RETRY', course.id, '100', student.id))
        .couponId,
    ).toBe(coupon.id);
  });
});

describe('CouponsService.lockAndRevalidateRedemption', () => {
  test('passes while the coupon still has capacity', async () => {
    const { admin, student } = await seed();
    const coupon = await service.create(
      { code: 'LOCK', type: 'fixed', value: 5, maxRedemptions: 2 },
      admin.id,
    );

    await handle.db.transaction(async (tx) => {
      await service.lockAndRevalidateRedemption(tx, coupon.id, student.id);
    });
  });

  test('conflicts when another checkout used the last redemption', async () => {
    const { admin, student, course } = await seed();
    const other = await factories.user();
    const coupon = await service.create(
      { code: 'RACE', type: 'fixed', value: 5, maxRedemptions: 1 },
      admin.id,
    );
    await redeem(coupon.id, other.id, course.id);

    await expect(
      handle.db.transaction((tx) =>
        service.lockAndRevalidateRedemption(tx as never, coupon.id, student.id),
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  test('reports missing coupons', async () => {
    const { student } = await seed();
    await expect(
      handle.db.transaction((tx) =>
        service.lockAndRevalidateRedemption(tx as never, 999, student.id),
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('CouponsService listings', () => {
  test('paginates the admin listing and filters by activity', async () => {
    const { admin } = await seed();
    for (const [index, isActive] of [true, true, false].entries()) {
      await service.create(
        { code: `LIST${index}`, type: 'fixed', value: 5, isActive },
        admin.id,
      );
    }

    const firstPage = await service.findAllForAdmin({ limit: 2, page: 1 });
    expect(firstPage.data).toHaveLength(2);
    expect(firstPage.hasMore).toBe(true);

    const active = await service.findAllForAdmin({ isActive: true });
    expect(active.data).toHaveLength(2);

    const searched = await service.findAllForAdmin({ search: 'list2' });
    expect(searched.data.map((c) => c.code)).toEqual(['LIST2']);
  });

  test('lists only coupons attached to the instructor courses', async () => {
    const { admin, teacher, course } = await seed();
    const outsider = await factories.user();
    const outsiderCourse = await factories.course(outsider.id);
    await service.create(
      { code: 'MINE', type: 'fixed', value: 5, courseIds: [course.id] },
      admin.id,
    );
    await service.create(
      {
        code: 'THEIRS',
        type: 'fixed',
        value: 5,
        courseIds: [outsiderCourse.id],
      },
      admin.id,
    );
    await service.create({ code: 'GLOBAL', type: 'fixed', value: 5 }, admin.id);

    const result = await service.findAllForInstructor(teacher.id, {});
    expect(result.data.map((c) => c.code)).toEqual(['MINE']);
  });
});

describe('coupon course restriction', () => {
  test('a coupon can be limited to a single course', async () => {
    const { admin, course } = await seed();

    const coupon = await service.create(
      { code: 'ONE', type: 'percentage', value: 10, courseIds: [course.id] },
      admin.id,
    );

    const rows = await handle.db
      .select()
      .from(schema.couponCourses)
      .where(eq(schema.couponCourses.couponId, coupon.id));
    expect(rows.map((row) => row.courseId)).toEqual([course.id]);
  });

  test('a coupon can be limited to several courses and duplicates are ignored', async () => {
    const { admin, course, otherCourse } = await seed();

    const coupon = await service.create(
      {
        code: 'TWO',
        type: 'percentage',
        value: 10,
        courseIds: [course.id, otherCourse.id, course.id],
      },
      admin.id,
    );

    const rows = await handle.db
      .select()
      .from(schema.couponCourses)
      .where(eq(schema.couponCourses.couponId, coupon.id));
    expect(rows).toHaveLength(2);
  });

  test('rejects a course that does not exist instead of failing with a database error', async () => {
    const { admin } = await seed();

    await expect(
      service.create(
        { code: 'BAD', type: 'percentage', value: 10, courseIds: [9999] },
        admin.id,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  test('updating without courseIds keeps the existing restriction', async () => {
    const { admin, course } = await seed();
    const coupon = await service.create(
      { code: 'KEEP', type: 'percentage', value: 10, courseIds: [course.id] },
      admin.id,
    );

    await service.update(coupon.id, { isActive: false });

    const rows = await handle.db
      .select()
      .from(schema.couponCourses)
      .where(eq(schema.couponCourses.couponId, coupon.id));
    expect(rows).toHaveLength(1);
  });
});
