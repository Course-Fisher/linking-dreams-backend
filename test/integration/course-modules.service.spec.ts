import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { and, eq } from 'drizzle-orm';

import { schema } from '@db/schema';
import { CourseModulesService } from '@modules/live-classes/course-modules/course-modules.service';
import { visibleToStudents } from '@modules/live-classes/course-modules/module-type.util';
import { createTestDatabase } from '../helpers/database';
import { createFactories } from '../helpers/factories';
import { adminSession } from '../helpers/session';

const handle = await createTestDatabase();
const factories = createFactories(handle.db);
const events: { name: string; payload: unknown }[] = [];
const service = new CourseModulesService(
  handle.db,
  { assertCourseOwnership: async () => undefined } as never,
  {} as never,
  { isAdmin: () => true } as never,
  {
    emit: (name: string, payload: unknown) => events.push({ name, payload }),
  } as never,
);
const session = adminSession();

afterAll(() => handle.close());
beforeEach(async () => {
  events.length = 0;
  await handle.reset();
});

async function courseWithBundles() {
  const teacher = await factories.user();
  const course = await factories.course(teacher.id);
  const [trial, paid] = await handle.db
    .insert(schema.moduleBundles)
    .values([
      { courseId: course.id, title: 'Trial', price: '0', order: 0 },
      { courseId: course.id, title: 'Part 1', price: '100', order: 1 },
    ])
    .returning();
  return { course, trial, paid };
}

async function addModule(
  courseId: number,
  values: Partial<typeof schema.courseModules.$inferInsert> = {},
) {
  const [row] = await handle.db
    .insert(schema.courseModules)
    .values({ courseId, title: 'Class', isPublished: true, ...values })
    .returning();
  return row;
}

async function enrolPartial(courseId: number) {
  const student = await factories.user();
  await handle.db.insert(schema.enrollments).values({
    studentId: student.id,
    courseId,
    accessType: 'partial',
    crn: Math.floor(Math.random() * 1_000_000),
  });
  return student;
}

async function owns(studentId: string, moduleId: number) {
  const rows = await handle.db
    .select()
    .from(schema.moduleEnrollments)
    .where(
      and(
        eq(schema.moduleEnrollments.studentId, studentId),
        eq(schema.moduleEnrollments.moduleId, moduleId),
      ),
    );
  return rows.length > 0;
}

describe('trial access', () => {
  test('a trial class published later unlocks for paying students', async () => {
    const { course, trial, paid } = await courseWithBundles();
    await addModule(course.id, { bundleId: paid.id });
    const student = await enrolPartial(course.id);
    const late = await addModule(course.id, {
      bundleId: trial.id,
      isPublished: false,
    });

    await service.update(late.id, { isPublished: true }, session);

    expect(await owns(student.id, late.id)).toBe(true);
  });

  test('paid classes are not granted', async () => {
    const { course, paid } = await courseWithBundles();
    const student = await enrolPartial(course.id);
    const paidClass = await addModule(course.id, { bundleId: paid.id });

    await service.grantTrialAccess(course.id, handle.db);

    expect(await owns(student.id, paidClass.id)).toBe(false);
  });
});

describe('student visibility', () => {
  test('hides draft notices but keeps published classes', async () => {
    const teacher = await factories.user();
    const course = await factories.course(teacher.id);
    const lesson = await addModule(course.id, { status: 'draft' });
    const live = await addModule(course.id, {
      type: 'payment',
      status: 'scheduled',
    });
    await addModule(course.id, { type: 'payment', status: 'draft' });
    await addModule(course.id, { isPublished: false });

    const rows = await handle.db
      .select({ id: schema.courseModules.id })
      .from(schema.courseModules)
      .where(
        and(eq(schema.courseModules.courseId, course.id), visibleToStudents()),
      );

    expect(rows.map((r) => r.id).sort()).toEqual([lesson.id, live.id].sort());
  });
});

describe('holiday notice', () => {
  const at = (day: number, hour = 19) =>
    new Date(
      `2026-11-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:00:00+05:45`,
    );

  async function weekdayClasses() {
    const teacher = await factories.user();
    const course = await factories.course(teacher.id, {
      endTime: at(20, 23),
    });
    const done = await addModule(course.id, {
      order: 1,
      status: 'completed',
      liveStartedAt: at(16),
      liveEndedAt: at(16, 20),
    });
    const days = [17, 18, 19];
    const classes = [];
    for (const [index, day] of days.entries()) {
      classes.push(
        await addModule(course.id, {
          order: index + 2,
          liveStartedAt: at(day),
          liveEndedAt: at(day, 20),
        }),
      );
    }
    return { course, done, classes };
  }

  async function windowOf(id: number) {
    const row = await handle.db.query.courseModules.findFirst({
      where: eq(schema.courseModules.id, id),
    });
    return row!;
  }

  test('pushes each later class into the next class slot', async () => {
    const { course, done, classes } = await weekdayClasses();

    const notice = await service.create(
      course.id,
      {
        title: 'No class today',
        isPublished: true,
        liveStartedAt: at(17, 0).toISOString(),
        shiftFollowingClasses: true,
      },
      session,
      'notification',
    );

    expect((await windowOf(done.id)).liveStartedAt).toEqual(at(16));
    expect((await windowOf(classes[0].id)).liveStartedAt).toEqual(at(18));
    expect((await windowOf(classes[1].id)).liveStartedAt).toEqual(at(19));
    const last = await windowOf(classes[2].id);
    expect(last.liveStartedAt).toEqual(at(20));
    expect(last.liveEndedAt).toEqual(at(20, 20));

    const placed = await windowOf(notice.id);
    expect(placed.liveStartedAt).toEqual(at(17, 0));
    expect(placed.order).toBe(2);
    expect((await windowOf(classes[0].id)).order).toBe(3);

    const updatedCourse = await handle.db.query.courses.findFirst({
      where: eq(schema.courses.id, course.id),
    });
    expect(updatedCourse?.endTime?.getTime()).toBeGreaterThanOrEqual(
      at(20, 20).getTime(),
    );
    expect(events.some((e) => e.name === 'module.classes.shifted')).toBe(true);
  });

  test('a dated notice without the flag moves nothing', async () => {
    const { course, classes } = await weekdayClasses();

    await service.create(
      course.id,
      { title: 'Exam on Friday', liveStartedAt: at(18, 0).toISOString() },
      session,
      'notification',
    );

    expect((await windowOf(classes[0].id)).liveStartedAt).toEqual(at(17));
  });
});
