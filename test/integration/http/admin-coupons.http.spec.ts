import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from 'bun:test';

import { AdminCouponsController } from '@modules/commerce/coupons/admin-coupons.controller';
import { CouponsService } from '@modules/commerce/coupons/coupons.service';
import { MemberScopeService } from '@shared/member-scope.service';
import { createTestApp, type TestApp } from '../../helpers/app';
import { createTestDatabase } from '../../helpers/database';
import { createFactories } from '../../helpers/factories';
import { adminSession } from '../../helpers/session';

const handle = await createTestDatabase();
const factories = createFactories(handle.db);
let api: TestApp;
let admin: Awaited<ReturnType<typeof factories.user>>;

const unscopedMemberScope = {
  courseCondition: async () => undefined,
  courseIdsWhere: () => undefined,
  assertCoursesInScope: async () => undefined,
};

beforeAll(async () => {
  api = await createTestApp(handle.db, {
    controllers: [AdminCouponsController],
    providers: [
      CouponsService,
      { provide: MemberScopeService, useValue: unscopedMemberScope },
    ],
  });
});

afterAll(async () => {
  await api.close();
  await handle.close();
});

beforeEach(async () => {
  await handle.reset();
  admin = await factories.user({ id: 'admin-1' });
});

function create(body: unknown) {
  return api.request('/admin/coupons', {
    method: 'POST',
    body,
    session: adminSession(admin.id),
  });
}

describe('POST /admin/coupons', () => {
  test('creates a coupon owned by the signed in admin', async () => {
    const { status, body } = await create({
      code: 'launch25',
      type: 'percentage',
      value: 25,
    });

    expect(status).toBe(201);
    expect(body.code).toBe('LAUNCH25');
    expect(body.createdById).toBe(admin.id);
  });

  test('reports validation errors for malformed payloads', async () => {
    const { status, body } = await create({ code: 'BAD', type: 'bogo' });

    expect(status).toBe(400);
    expect(body.message).toEqual(
      expect.arrayContaining([
        expect.stringContaining('type must be one of'),
        expect.stringContaining('value must be a number'),
      ]),
    );
  });

  test('rejects fields outside the dto', async () => {
    const { status, body } = await create({
      code: 'EXTRA',
      type: 'fixed',
      value: 5,
      createdById: 'someone-else',
    });

    expect(status).toBe(400);
    expect(body.message).toContain('property createdById should not exist');
  });

  test('responds with a conflict for duplicate codes', async () => {
    await create({ code: 'DUPE', type: 'fixed', value: 5 });
    const { status, body } = await create({
      code: 'dupe',
      type: 'fixed',
      value: 5,
    });

    expect(status).toBe(409);
    expect(body.message).toBe('A coupon with this code already exists');
  });
});

describe('GET /admin/coupons', () => {
  test('lists and paginates coupons', async () => {
    for (const code of ['ONE', 'TWO', 'THREE']) {
      await create({ code, type: 'fixed', value: 5 });
    }

    const first = await api.request('/admin/coupons?limit=2', {
      session: adminSession(admin.id),
    });
    expect(first.status).toBe(200);
    expect(first.body.data).toHaveLength(2);
    expect(first.body.hasMore).toBe(true);

    const second = await api.request('/admin/coupons?limit=2&page=2', {
      session: adminSession(admin.id),
    });
    expect(second.body.data).toHaveLength(1);
    expect(second.body.hasMore).toBe(false);
  });

  test('filters by activity flag', async () => {
    await create({ code: 'LIVE', type: 'fixed', value: 5 });
    await create({ code: 'OFF', type: 'fixed', value: 5, isActive: false });

    const { body } = await api.request('/admin/coupons?isActive=true', {
      session: adminSession(admin.id),
    });
    expect(body.data.map((c: any) => c.code)).toEqual(['LIVE']);
  });
});

describe('/admin/coupons/:id', () => {
  test('returns, updates and deletes a coupon', async () => {
    const created = await create({ code: 'CYCLE', type: 'fixed', value: 5 });
    const id = created.body.id;
    const session = adminSession(admin.id);

    const fetched = await api.request(`/admin/coupons/${id}`, { session });
    expect(fetched.status).toBe(200);
    expect(fetched.body.courses).toEqual([]);

    const patched = await api.request(`/admin/coupons/${id}`, {
      method: 'PATCH',
      body: { value: 15, isActive: false },
      session,
    });
    expect(patched.status).toBe(200);
    expect(patched.body.value).toBe('15.00');
    expect(patched.body.isActive).toBe(false);

    const removed = await api.request(`/admin/coupons/${id}`, {
      method: 'DELETE',
      session,
    });
    expect(removed.body).toEqual({ success: true });

    const missing = await api.request(`/admin/coupons/${id}`, { session });
    expect(missing.status).toBe(404);
    expect(missing.body.message).toBe(`Coupon with ID ${id} not found`);
  });

  test('rejects non numeric ids', async () => {
    const { status } = await api.request('/admin/coupons/abc', {
      session: adminSession(admin.id),
    });

    expect(status).toBe(400);
  });
});
