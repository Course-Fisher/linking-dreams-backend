import {
  afterAll,
  beforeEach,
  describe,
  expect,
  mock,
  spyOn,
  test,
} from 'bun:test';
import { BadRequestException } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import { schema } from '@db/schema';
import { MemberScopeService } from '@shared/member-scope.service';
import { OrganizationService } from '../../src/modules/organization/organization.service';
import { createTestDatabase } from '../helpers/database';
import { createFactories } from '../helpers/factories';

const handle = await createTestDatabase();
const factories = createFactories(handle.db);

const ORG = 'org-platform';
const session = { activeOrganizationId: ORG };
const headers = new Headers();

afterAll(() => handle.close());
beforeEach(async () => {
  await handle.reset();
  await handle.db
    .insert(schema.organization)
    .values({ id: ORG, name: 'Platform', slug: 'platform', kind: 'platform' });
});

async function rejectionOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  return undefined;
}

function build() {
  const createOrgRole = mock(async ({ body }: { body: { role: string } }) => {
    const role = body.role.toLowerCase();
    await handle.db.insert(schema.organizationRole).values({
      id: `role-${role}`,
      organizationId: ORG,
      role,
      permission: '{}',
    });
    return { success: true };
  });
  const deleteOrgRole = mock(async ({ body }: { body: { roleId: string } }) => {
    await handle.db
      .delete(schema.organizationRole)
      .where(eq(schema.organizationRole.id, body.roleId));
    return { success: true };
  });

  const service = new OrganizationService(
    { api: { createOrgRole, deleteOrgRole } } as never,
    {} as never,
    handle.db,
    new MemberScopeService(handle.db),
    {} as never,
    {} as never,
  );
  return { service, createOrgRole, deleteOrgRole };
}

async function roleScopeRows(role: string) {
  return handle.db
    .select()
    .from(schema.roleScope)
    .where(eq(schema.roleScope.role, role));
}

describe('OrganizationService role scope', () => {
  test('creates the role and stores its scope under the lowercase name', async () => {
    const [category] = await handle.db
      .insert(schema.categories)
      .values({ slug: 'cat', title: 'Category' })
      .returning();
    const { service, createOrgRole } = build();

    await service.createRole(
      headers,
      session,
      'Class Manager',
      { courses: ['read'] },
      {
        categoryIds: [category.id],
      },
    );

    expect(createOrgRole).toHaveBeenCalledTimes(1);
    const rows = await roleScopeRows('class manager');
    expect(rows).toHaveLength(1);
    expect(rows[0].categoryId).toBe(category.id);
  });

  test('rejects an invalid scope before the role is created', async () => {
    const { service, createOrgRole } = build();

    const error = await rejectionOf(
      service.createRole(
        headers,
        session,
        'Broken',
        { courses: ['read'] },
        { categoryIds: [9999] },
      ),
    );

    expect(error).toBeInstanceOf(BadRequestException);

    expect(createOrgRole).not.toHaveBeenCalled();
    expect(await handle.db.select().from(schema.organizationRole)).toHaveLength(
      0,
    );
  });

  test('removes the role again when storing its scope fails', async () => {
    const teacher = await factories.user();
    const [category] = await handle.db
      .insert(schema.categories)
      .values({ slug: 'cat', title: 'Category' })
      .returning();
    await factories.course(teacher.id, { categoryId: category.id });
    const { service, deleteOrgRole } = build();
    const failing = spyOn(handle.db, 'transaction').mockRejectedValueOnce(
      new Error('write failed'),
    );

    const error = await rejectionOf(
      service.createRole(
        headers,
        session,
        'Scoped',
        { courses: ['read'] },
        { categoryIds: [category.id] },
      ),
    );
    failing.mockRestore();

    expect((error as Error).message).toBe('write failed');
    expect(deleteOrgRole).toHaveBeenCalledTimes(1);
    expect(await handle.db.select().from(schema.organizationRole)).toHaveLength(
      0,
    );
    expect(await roleScopeRows('scoped')).toHaveLength(0);
  });

  test('creates an unscoped role when no scope is given', async () => {
    const { service, createOrgRole } = build();

    await service.createRole(headers, session, 'Support', {
      students: ['read'],
    });

    expect(createOrgRole).toHaveBeenCalledTimes(1);
    expect(await roleScopeRows('support')).toHaveLength(0);
  });
});
