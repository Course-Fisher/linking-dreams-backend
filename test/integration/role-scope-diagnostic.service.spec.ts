import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { NotFoundException } from '@nestjs/common';

import { schema } from '@db/schema';
import { MemberScopeService } from '@shared/member-scope.service';
import { RoleScopeDiagnosticService } from '../../src/modules/organization/role-scope-diagnostic.service';
import { createTestDatabase } from '../helpers/database';
import { createFactories } from '../helpers/factories';

const handle = await createTestDatabase();
const factories = createFactories(handle.db);
const diagnostic = new RoleScopeDiagnosticService(
  handle.db,
  new MemberScopeService(handle.db),
);

const ORG = 'org-platform';
const session = { activeOrganizationId: ORG };

afterAll(() => handle.close());
beforeEach(async () => {
  await handle.reset();
  await handle.db
    .insert(schema.organization)
    .values({ id: ORG, name: 'Platform', slug: 'platform', kind: 'platform' });
});

async function seed() {
  const [catA, catB] = await handle.db
    .insert(schema.categories)
    .values([
      { slug: 'cat-a', title: 'Finland' },
      { slug: 'cat-b', title: 'Test Prep' },
    ])
    .returning();
  const t1 = await factories.user({ name: 'Teacher One' });
  const t2 = await factories.user({ name: 'Teacher Two' });
  await factories.course(t1.id, { title: 'A1', categoryId: catA.id });
  await factories.course(t2.id, { title: 'A2', categoryId: catA.id });
  await factories.course(t1.id, { title: 'B1', categoryId: catB.id });
  return { catA, catB, t1, t2 };
}

async function makeRole(
  role: string,
  scope: Partial<typeof schema.roleScope.$inferInsert>[],
) {
  await handle.db.insert(schema.organizationRole).values({
    id: `role-${role}`,
    organizationId: ORG,
    role,
    permission: JSON.stringify({ courses: ['read'] }),
  });
  if (scope.length > 0) {
    await handle.db.insert(schema.roleScope).values(
      scope.map((row, index) => ({
        id: `scope-${role}-${index}-${row.role ?? ''}`,
        organizationId: ORG,
        role,
        scopeType: 'category',
        ...row,
      })),
    );
  }
  return `role-${role}`;
}

async function assign(role: string) {
  const user = await factories.user({ name: 'Class Manager' });
  await handle.db.insert(schema.member).values({
    id: `member-${user.id}`,
    organizationId: ORG,
    userId: user.id,
    role,
  });
  return user;
}

describe('RoleScopeDiagnosticService', () => {
  test('reports what a healthy scoped role can see', async () => {
    const world = await seed();
    const roleId = await makeRole('class_manager', [
      { scopeType: 'category', categoryId: world.catA.id },
      { scopeType: 'instructor', instructorId: world.t1.id },
      { scopeType: 'instructor', instructorId: world.t2.id },
    ]);
    await assign('class_manager');

    const result = await diagnostic.diagnose(session, roleId);

    expect(result.isScoped).toBe(true);
    expect(result.totals).toMatchObject({
      courses: 3,
      inCategories: 2,
      byInstructors: 3,
      inCourseList: null,
      visibleToRole: 2,
    });
    expect(result.sampleVisibleCourses.map((c) => c.title).sort()).toEqual([
      'A1',
      'A2',
    ]);
    expect(result.scopeRows.map((row) => row.targetLabel)).toEqual(
      expect.arrayContaining(['Finland', 'Teacher One', 'Teacher Two']),
    );
    expect(result.members).toHaveLength(1);
    expect(result.findings).toContain('This role can see 2 of 3 courses.');
  });

  test('flags scope rows whose target was deleted', async () => {
    await seed();
    const roleId = await makeRole('stale', [
      { scopeType: 'category', categoryId: null },
    ]);

    const result = await diagnostic.diagnose(session, roleId);

    expect(result.scopeRows[0].isOrphaned).toBe(true);
    expect(result.totals.visibleToRole).toBe(0);
    expect(result.findings.join(' ')).toContain('no longer exists');
  });

  test('explains selections that match courses only separately', async () => {
    const world = await seed();
    const roleId = await makeRole('disjoint', [
      { scopeType: 'category', categoryId: world.catB.id },
      { scopeType: 'instructor', instructorId: world.t2.id },
    ]);

    const result = await diagnostic.diagnose(session, roleId);

    expect(result.totals.visibleToRole).toBe(0);
    expect(result.findings.join(' ')).toContain(
      'no course matches all of them',
    );
  });

  test('says an unscoped role is unrestricted', async () => {
    await seed();
    const roleId = await makeRole('support', []);

    const result = await diagnostic.diagnose(session, roleId);

    expect(result.isScoped).toBe(false);
    expect(result.totals.visibleToRole).toBe(3);
    expect(result.findings.join(' ')).toContain('unrestricted');
  });

  test('counts scope rows saved with different capitals and flags the member', async () => {
    const world = await seed();
    const roleId = await makeRole('manager', []);
    await handle.db.insert(schema.roleScope).values({
      id: 'scope-wrong-case',
      organizationId: ORG,
      role: 'Manager',
      scopeType: 'category',
      categoryId: world.catA.id,
    });
    await assign('Manager');

    const result = await diagnostic.diagnose(session, roleId);

    expect(result.isScoped).toBe(true);
    expect(result.totals.visibleToRole).toBe(2);
    expect(result.members[0].hasExactRole).toBe(false);
    expect(result.findings.join(' ')).toContain('different capitals');
  });

  test('notes members who hold other roles as well', async () => {
    const world = await seed();
    const roleId = await makeRole('class_manager', [
      { scopeType: 'category', categoryId: world.catA.id },
    ]);
    await assign('class_manager,support');

    const result = await diagnostic.diagnose(session, roleId);

    expect(result.members[0].otherRoles).toEqual(['support']);
    expect(result.findings.join(' ')).toContain('also holds support');
  });

  test('rejects an unknown role', async () => {
    let error: unknown;
    try {
      await diagnostic.diagnose(session, 'role-missing');
    } catch (caught) {
      error = caught;
    }

    expect(error).toBeInstanceOf(NotFoundException);
  });
});
