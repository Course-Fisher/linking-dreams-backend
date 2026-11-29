import { afterAll, beforeEach, describe, expect, test } from 'bun:test';

import { schema } from '@db/schema';
import { ShowcaseService } from '@modules/courses/showcase/showcase.service';
import { MemberScopeService } from '@shared/member-scope.service';
import { createTestDatabase } from '../helpers/database';
import { createFactories } from '../helpers/factories';
import { adminSession } from '../helpers/session';

const handle = await createTestDatabase();
const factories = createFactories(handle.db);
const service = new ShowcaseService(
  handle.db,
  new MemberScopeService(handle.db),
);
const session = adminSession();

afterAll(() => handle.close());
beforeEach(() => handle.reset());

async function courses(n: number) {
  const teacher = await factories.user();
  const out = [];
  for (let i = 0; i < n; i++) out.push(await factories.course(teacher.id));
  return out.map((c) => c.id);
}

const order = (rail: { courses: { courseId: number }[] } | undefined) =>
  rail?.courses.map((c) => c.courseId);

describe('showcase rails', () => {
  test('pins, reorders and adds to a global rail', async () => {
    const [a, b, c] = await courses(3);

    expect(
      order(
        await service.setRail({ key: 'featured', courseIds: [a, b] }, session),
      ),
    ).toEqual([a, b]);
    expect(
      order(
        await service.setRail({ key: 'featured', courseIds: [b, a] }, session),
      ),
    ).toEqual([b, a]);
    expect(
      order(
        await service.setRail(
          { key: 'featured', courseIds: [c, b, a] },
          session,
        ),
      ),
    ).toEqual([c, b, a]);
  });

  test('pins and reorders a category rail', async () => {
    const [cat] = await handle.db
      .insert(schema.categories)
      .values({ slug: 'c', title: 'C' })
      .returning();
    const [a, b] = await courses(2);

    await service.setRail(
      { key: 'featured', categoryId: cat.id, courseIds: [a] },
      session,
    );
    const rail = await service.setRail(
      { key: 'featured', categoryId: cat.id, courseIds: [b, a] },
      session,
    );

    expect(order(rail)).toEqual([b, a]);
  });
});

describe('recommended rail', () => {
  test('global pins show first even outside the student interests', async () => {
    const { CoursesService } = await import('@modules/courses/courses.service');
    const courses = new CoursesService(
      handle.db,
      ...(Array.from({ length: 9 }, () => ({})) as never[]),
    );
    const [english, finland] = await handle.db
      .insert(schema.categories)
      .values([
        { slug: 'english', title: 'English' },
        { slug: 'finland', title: 'Finland' },
      ])
      .returning();
    const teacher = await factories.user();
    const student = await factories.user();
    const pte = await factories.course(teacher.id, {
      categoryId: english.id,
      isPublished: true,
      isFeatured: true,
    });
    const finnish = await factories.course(teacher.id, {
      categoryId: finland.id,
      isPublished: true,
    });
    await handle.db
      .insert(schema.studentCategoryPreferences)
      .values({ studentId: student.id, categoryId: english.id });
    await service.setRail(
      { key: 'recommended', courseIds: [finnish.id] },
      session,
    );

    const rail = await courses.findRecommended({
      user: { id: student.id },
    });

    expect(rail.map((c) => c.id)).toEqual([finnish.id, pte.id]);
  });
});
