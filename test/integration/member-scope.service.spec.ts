import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { ForbiddenException } from '@nestjs/common';

import { schema } from '@db/schema';
import { MemberScopeService } from '@shared/member-scope.service';
import { createTestDatabase } from '../helpers/database';
import { createFactories } from '../helpers/factories';
import { adminSession } from '../helpers/session';

const handle = await createTestDatabase();
const factories = createFactories(handle.db);
const scope = new MemberScopeService(handle.db);

const ORG = 'org-platform';

afterAll(() => handle.close());
beforeEach(() => handle.reset());

async function rejectionOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  return undefined;
}

async function seedWorld() {
  await handle.db
    .insert(schema.organization)
    .values({ id: ORG, name: 'Platform', slug: 'platform', kind: 'platform' });

  const [catA, catB] = await handle.db
    .insert(schema.categories)
    .values([
      { slug: 'cat-a', title: 'Category A' },
      { slug: 'cat-b', title: 'Category B' },
    ])
    .returning();
  const t1 = await factories.user();
  const t2 = await factories.user();
  const t3 = await factories.user();
  const manager = await factories.user();

  const inScopeA = await factories.course(t1.id, { categoryId: catA.id });
  const inScopeB = await factories.course(t2.id, { categoryId: catA.id });
  const otherCategory = await factories.course(t1.id, { categoryId: catB.id });
  const otherTeacher = await factories.course(t3.id, { categoryId: catA.id });

  return {
    catA,
    t1,
    t2,
    manager,
    inScopeA,
    inScopeB,
    otherCategory,
    otherTeacher,
  };
}

async function addMember(userId: string, role: string) {
  await handle.db
    .insert(schema.member)
    .values({ id: `member-${userId}`, organizationId: ORG, userId, role });
}

async function scopeRole(
  role: string,
  rows: Partial<typeof schema.roleScope.$inferInsert>[],
) {
  await handle.db.insert(schema.roleScope).values(
    rows.map((row, index) => ({
      id: `scope-${role}-${index}`,
      organizationId: ORG,
      role,
      scopeType: 'category',
      ...row,
    })),
  );
}

async function visibleCourseIds(userId: string) {
  const condition = await scope.courseCondition(sessionFor(userId));
  const rows = await handle.db
    .select({ id: schema.courses.id })
    .from(schema.courses)
    .where(condition);
  return rows.map((row) => row.id).sort((a, b) => a - b);
}

function sessionFor(userId: string) {
  const session = adminSession(userId);
  session.session.activeOrganizationId = ORG;
  return session;
}

describe('MemberScopeService', () => {
  test('a member whose role has no scope rows is unrestricted', async () => {
    const world = await seedWorld();
    await addMember(world.manager.id, 'class_manager');

    expect(await scope.scopesForMember(ORG, world.manager.id)).toBeNull();
    expect(await scope.courseCondition(sessionFor(world.manager.id))).toBe(
      undefined,
    );
  });

  test('category and instructor scopes narrow to their intersection', async () => {
    const world = await seedWorld();
    await addMember(world.manager.id, 'class_manager');
    await scopeRole('class_manager', [
      { scopeType: 'category', categoryId: world.catA.id },
      { scopeType: 'instructor', instructorId: world.t1.id },
      { scopeType: 'instructor', instructorId: world.t2.id },
    ]);

    expect(await visibleCourseIds(world.manager.id)).toEqual(
      [world.inScopeA.id, world.inScopeB.id].sort((a, b) => a - b),
    );
  });

  test('a scope whose targets were all deleted matches nothing', async () => {
    const world = await seedWorld();
    await addMember(world.manager.id, 'class_manager');
    await scopeRole('class_manager', [
      { scopeType: 'category', categoryId: null },
    ]);

    expect(await visibleCourseIds(world.manager.id)).toEqual([]);
  });

  test('a member with a scoped and an unscoped role is unrestricted', async () => {
    const world = await seedWorld();
    await addMember(world.manager.id, 'class_manager,support');
    await scopeRole('class_manager', [
      { scopeType: 'category', categoryId: world.catA.id },
    ]);

    expect(await scope.scopesForMember(ORG, world.manager.id)).toBeNull();
  });

  test('two scoped roles combine their courses', async () => {
    const world = await seedWorld();
    await addMember(world.manager.id, 'cat_manager,teacher_manager');
    await scopeRole('cat_manager', [
      { scopeType: 'course', courseId: world.otherCategory.id },
    ]);
    await scopeRole('teacher_manager', [
      { scopeType: 'instructor', instructorId: world.t2.id },
    ]);

    expect(await visibleCourseIds(world.manager.id)).toEqual(
      [world.otherCategory.id, world.inScopeB.id].sort((a, b) => a - b),
    );
  });

  test('isCourseInMemberScope follows the scope', async () => {
    const world = await seedWorld();
    await addMember(world.manager.id, 'class_manager');
    await scopeRole('class_manager', [
      { scopeType: 'category', categoryId: world.catA.id },
      { scopeType: 'instructor', instructorId: world.t1.id },
    ]);

    expect(
      await scope.isCourseInMemberScope(
        ORG,
        world.manager.id,
        world.inScopeA.id,
      ),
    ).toBe(true);
    expect(
      await scope.isCourseInMemberScope(
        ORG,
        world.manager.id,
        world.otherTeacher.id,
      ),
    ).toBe(false);
    expect(
      await scope.isCourseInMemberScope(
        ORG,
        world.manager.id,
        world.otherCategory.id,
      ),
    ).toBe(false);
  });

  test('isCourseInMemberScope allows everything for an unscoped member', async () => {
    const world = await seedWorld();
    await addMember(world.manager.id, 'owner');

    expect(
      await scope.isCourseInMemberScope(
        ORG,
        world.manager.id,
        world.otherTeacher.id,
      ),
    ).toBe(true);
  });

  test('assertCoursesInScope rejects a course outside the scope', async () => {
    const world = await seedWorld();
    await addMember(world.manager.id, 'class_manager');
    await scopeRole('class_manager', [
      { scopeType: 'category', categoryId: world.catA.id },
      { scopeType: 'instructor', instructorId: world.t1.id },
    ]);
    const session = sessionFor(world.manager.id);

    await scope.assertCoursesInScope(session, [world.inScopeA.id]);
    expect(
      await rejectionOf(
        scope.assertCoursesInScope(session, [
          world.inScopeA.id,
          world.otherTeacher.id,
        ]),
      ),
    ).toBeInstanceOf(ForbiddenException);
  });
});

describe('role scope edge cases from production', () => {
  test('matches a member whose role was saved with different capitals', async () => {
    const world = await seedWorld();
    await addMember(world.manager.id, 'Class Manager');
    await scopeRole('class manager', [
      { scopeType: 'category', categoryId: world.catA.id },
      { scopeType: 'instructor', instructorId: world.t1.id },
    ]);

    expect(await visibleCourseIds(world.manager.id)).toEqual([
      world.inScopeA.id,
    ]);
  });

  test('a parent category covers courses in its subcategories', async () => {
    const world = await seedWorld();
    const [child] = await handle.db
      .insert(schema.categories)
      .values({ slug: 'child', title: 'IELTS', parentId: world.catA.id })
      .returning();
    const inChild = await factories.course(world.t1.id, {
      categoryId: child.id,
    });
    await addMember(world.manager.id, 'class_manager');
    await scopeRole('class_manager', [
      { scopeType: 'category', categoryId: world.catA.id },
      { scopeType: 'instructor', instructorId: world.t1.id },
    ]);

    expect(await visibleCourseIds(world.manager.id)).toEqual(
      [world.inScopeA.id, inChild.id].sort((a, b) => a - b),
    );
  });

  test('deleted course rows are ignored when other scope rows remain', async () => {
    const world = await seedWorld();
    await addMember(world.manager.id, 'class_manager');
    await scopeRole('class_manager', [
      { scopeType: 'category', categoryId: world.catA.id },
      { scopeType: 'instructor', instructorId: world.t1.id },
      { scopeType: 'instructor', instructorId: world.t2.id },
      { scopeType: 'course', courseId: null },
    ]);

    expect(await visibleCourseIds(world.manager.id)).toEqual(
      [world.inScopeA.id, world.inScopeB.id].sort((a, b) => a - b),
    );
  });
});
