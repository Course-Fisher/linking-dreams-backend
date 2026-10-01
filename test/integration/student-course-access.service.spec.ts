import { afterAll, beforeEach, describe, expect, test } from 'bun:test';

import { schema } from '@db/schema';
import { StudentCourseAccessService } from '@shared/student-course-access.service';
import { createTestDatabase } from '../helpers/database';
import { createFactories } from '../helpers/factories';

const handle = await createTestDatabase();
const factories = createFactories(handle.db);
const service = new StudentCourseAccessService(handle.db);

afterAll(() => handle.close());
beforeEach(() => handle.reset());

type EnrollmentStatus = (typeof schema.enrollments.$inferInsert)['status'];
type AccessType = (typeof schema.enrollments.$inferInsert)['accessType'];

async function seed() {
  const teacher = await factories.user();
  const student = await factories.user();
  const course = await factories.course(teacher.id);
  const [freeSection] = await handle.db
    .insert(schema.sections)
    .values({
      courseId: course.id,
      slug: 'preview',
      title: 'Preview',
      isFree: true,
    })
    .returning();
  const [paidSection] = await handle.db
    .insert(schema.sections)
    .values({ courseId: course.id, slug: 'core', title: 'Core' })
    .returning();
  return { teacher, student, course, freeSection, paidSection };
}

async function enroll(
  studentId: string,
  courseId: number,
  status: EnrollmentStatus = 'active',
  accessType: AccessType = 'full',
  crn = 1,
) {
  await handle.db
    .insert(schema.enrollments)
    .values({ studentId, courseId, status, accessType, crn });
}

describe('StudentCourseAccessService course access', () => {
  test('active and completed enrollments grant full access', async () => {
    const { student, course } = await seed();
    const completer = await factories.user();
    await enroll(student.id, course.id, 'active', 'full', 1);
    await enroll(completer.id, course.id, 'completed', 'full', 2);

    expect(await service.hasFullCourseAccess(course.id, student.id)).toBe(true);
    expect(await service.hasFullCourseAccess(course.id, completer.id)).toBe(
      true,
    );
  });

  test('students without an enrollment have no access', async () => {
    const { student, course } = await seed();

    expect(await service.hasFullCourseAccess(course.id, student.id)).toBe(
      false,
    );
    expect(await service.isEnrolled(course.id, student.id)).toBe(false);
    expect(await service.hasAnyPurchasedAccess(course.id, student.id)).toBe(
      false,
    );
  });

  test('inactive enrollments do not grant access', async () => {
    const { student, course } = await seed();
    await enroll(student.id, course.id, 'cancelled');

    expect(await service.isEnrolled(course.id, student.id)).toBe(false);
  });

  test('partial access is enrolled but not full', async () => {
    const { student, course } = await seed();
    await enroll(student.id, course.id, 'active', 'partial');

    expect(await service.isEnrolled(course.id, student.id)).toBe(true);
    expect(await service.hasFullCourseAccess(course.id, student.id)).toBe(
      false,
    );
    expect(await service.hasAnyPurchasedAccess(course.id, student.id)).toBe(
      true,
    );
  });
});

describe('StudentCourseAccessService section access', () => {
  test('free sections are open to everyone', async () => {
    const { student, course, freeSection } = await seed();

    expect(
      await service.hasSectionAccess(freeSection.id, course.id, student.id),
    ).toBe(true);
  });

  test('paid sections need full access', async () => {
    const { student, course, paidSection } = await seed();
    expect(
      await service.hasSectionAccess(paidSection.id, course.id, student.id),
    ).toBe(false);

    await enroll(student.id, course.id);
    expect(
      await service.hasSectionAccess(paidSection.id, course.id, student.id),
    ).toBe(true);
  });

  test('lists accessible sections by enrollment', async () => {
    const { student, course, freeSection, paidSection } = await seed();

    expect(
      await service.getAccessibleSectionIds(course.id, student.id),
    ).toEqual([freeSection.id]);

    await enroll(student.id, course.id);
    const all = await service.getAccessibleSectionIds(course.id, student.id);
    expect(all.sort()).toEqual([freeSection.id, paidSection.id].sort());
  });

  test('builds the audience for a paid section from full enrollments', async () => {
    const { student, course, paidSection } = await seed();
    const partial = await factories.user();
    await enroll(student.id, course.id, 'active', 'full', 1);
    await enroll(partial.id, course.id, 'active', 'partial', 2);

    expect(
      await service.getSectionAudienceStudentIds(paidSection.id, course.id),
    ).toEqual([student.id]);
  });

  test('widens the audience of a free section to every enrolled student', async () => {
    const { student, course, freeSection } = await seed();
    const partial = await factories.user();
    await enroll(student.id, course.id, 'active', 'full', 1);
    await enroll(partial.id, course.id, 'active', 'partial', 2);

    const audience = await service.getSectionAudienceStudentIds(
      freeSection.id,
      course.id,
    );
    expect(audience.sort()).toEqual([student.id, partial.id].sort());
  });
});
