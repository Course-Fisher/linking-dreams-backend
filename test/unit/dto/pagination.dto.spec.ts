import 'reflect-metadata';
import { describe, expect, test } from 'bun:test';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { PaginationQueryDto, SearchQueryDto } from '@dto/pagination.dto';
import { ReorderDto } from '@dto/reorder.dto';

async function check<T extends object>(cls: new () => T, input: object) {
  const instance = plainToInstance(cls, input);
  const errors = await validate(instance as object);
  return { instance, errors };
}

describe('PaginationQueryDto', () => {
  test('applies defaults when the query is empty', async () => {
    const { instance, errors } = await check(PaginationQueryDto, {});
    expect(errors).toHaveLength(0);
    expect(instance.page).toBe(1);
    expect(instance.limit).toBe(10);
  });

  test('coerces numeric query strings', async () => {
    const { instance, errors } = await check(PaginationQueryDto, {
      page: '3',
      limit: '25',
    });
    expect(errors).toHaveLength(0);
    expect(instance.page).toBe(3);
    expect(instance.limit).toBe(25);
  });

  test('rejects a page below one', async () => {
    const { errors } = await check(PaginationQueryDto, { page: '0' });
    expect(errors.map((e) => e.property)).toContain('page');
  });

  test('rejects a limit above one hundred', async () => {
    const { errors } = await check(PaginationQueryDto, { limit: '101' });
    expect(errors.map((e) => e.property)).toContain('limit');
  });

  test('rejects non-integer values', async () => {
    const { errors } = await check(PaginationQueryDto, { page: '1.5' });
    expect(errors.map((e) => e.property)).toContain('page');
  });
});

describe('SearchQueryDto', () => {
  test('keeps the search term next to pagination', async () => {
    const { instance, errors } = await check(SearchQueryDto, {
      search: 'nest',
      page: '2',
    });
    expect(errors).toHaveLength(0);
    expect(instance.search).toBe('nest');
    expect(instance.page).toBe(2);
  });
});

describe('ReorderDto', () => {
  test('accepts a list of id and order pairs', async () => {
    const { instance, errors } = await check(ReorderDto, {
      orders: [
        { id: '1', order: '0' },
        { id: 2, order: 1 },
      ],
    });
    expect(errors).toHaveLength(0);
    expect(instance.orders.map((o) => [o.id, o.order])).toEqual([
      [1, 0],
      [2, 1],
    ]);
  });

  test('rejects a payload without the orders array', async () => {
    const { errors } = await check(ReorderDto, {});
    expect(errors.map((e) => e.property)).toContain('orders');
  });

  test('rejects entries with non numeric values', async () => {
    const { errors } = await check(ReorderDto, {
      orders: [{ id: 'abc', order: 1 }],
    });
    expect(errors).not.toHaveLength(0);
  });
});
