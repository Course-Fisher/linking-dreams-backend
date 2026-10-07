import 'reflect-metadata';
import { describe, expect, test } from 'bun:test';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { CreateCouponDto } from '@modules/commerce/coupons/dto/create-coupon.dto';
import { CouponsQueryDto } from '@modules/commerce/coupons/dto/coupons-query.dto';
import { UpdateCouponDto } from '@modules/commerce/coupons/dto/update-coupon.dto';

async function failures<T extends object>(cls: new () => T, input: object) {
  const errors = await validate(plainToInstance(cls, input) as object);
  return errors.map((error) => error.property);
}

const valid = { code: 'WELCOME10', type: 'percentage', value: 10 };

describe('CreateCouponDto', () => {
  test('accepts a minimal percentage coupon', async () => {
    expect(await failures(CreateCouponDto, valid)).toEqual([]);
  });

  test('accepts the full set of optional fields', async () => {
    expect(
      await failures(CreateCouponDto, {
        ...valid,
        type: 'fixed',
        value: '250',
        maxRedemptions: '100',
        perUserLimit: 2,
        minAmount: '500',
        validFrom: '2026-07-01',
        validUntil: '2026-07-31T10:00:00.000Z',
        isActive: false,
        courseIds: [1, 2, 3],
      }),
    ).toEqual([]);
  });

  test('requires a code', async () => {
    expect(
      await failures(CreateCouponDto, { type: 'fixed', value: 5 }),
    ).toContain('code');
  });

  test('rejects unknown coupon types', async () => {
    expect(
      await failures(CreateCouponDto, { ...valid, type: 'bogo' }),
    ).toContain('type');
  });

  test('rejects negative values', async () => {
    expect(await failures(CreateCouponDto, { ...valid, value: -1 })).toContain(
      'value',
    );
  });

  test('rejects redemption limits below one', async () => {
    const result = await failures(CreateCouponDto, {
      ...valid,
      maxRedemptions: 0,
      perUserLimit: 0,
    });
    expect(result).toContain('maxRedemptions');
    expect(result).toContain('perUserLimit');
  });

  test('rejects malformed dates', async () => {
    const result = await failures(CreateCouponDto, {
      ...valid,
      validFrom: 'tomorrow',
      validUntil: '31/07/2026',
    });
    expect(result).toContain('validFrom');
    expect(result).toContain('validUntil');
  });

  test('rejects non integer course ids', async () => {
    expect(
      await failures(CreateCouponDto, { ...valid, courseIds: [1, 'x'] }),
    ).toContain('courseIds');
  });
});

describe('UpdateCouponDto', () => {
  test('accepts an empty update', async () => {
    expect(await failures(UpdateCouponDto, {})).toEqual([]);
  });

  test('allows clearing the optional limits with null', async () => {
    expect(
      await failures(UpdateCouponDto, {
        maxRedemptions: null,
        minAmount: null,
        validFrom: null,
        validUntil: null,
      }),
    ).toEqual([]);
  });

  test('still validates the fields it does set', async () => {
    expect(await failures(UpdateCouponDto, { type: 'bogo' })).toContain('type');
  });
});

describe('CouponsQueryDto', () => {
  test('inherits pagination defaults', async () => {
    const dto = plainToInstance(CouponsQueryDto, {});
    expect(dto.page).toBe(1);
    expect(dto.limit).toBe(10);
  });

  test('rejects malformed range dates', async () => {
    expect(await failures(CouponsQueryDto, { from: 'yesterday' })).toContain(
      'from',
    );
  });
});
