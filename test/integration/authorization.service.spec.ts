import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { ForbiddenException, NotFoundException } from '@nestjs/common';

import { schema } from '@db/schema';
import { AuthorizationService } from '@shared/authorization.service';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { InstructorContextService } from '@shared/instructor-context.service';
import { createTestDatabase } from '../helpers/database';
import { createFactories } from '../helpers/factories';
import {
  adminSession,
  instructorSession,
  studentSession,
} from '../helpers/session';

const handle = await createTestDatabase();
const factories = createFactories(handle.db);
const authorization = new AuthorizationService(handle.db);
const instructorContext = new InstructorContextService(authorization);
const ownership = new CourseOwnershipService(
  handle.db,
  authorization,
  instructorContext,
);

afterAll(() => handle.close());
beforeEach(() => handle.reset());

describe('AuthorizationService', () => {
  test('treats the platform organization as admin', () => {
    expect(authorization.isAdmin(adminSession())).toBe(true);
    expect(authorization.isAdmin(instructorSession('t1'))).toBe(false);
    expect(authorization.isAdmin(studentSession('s1'))).toBe(false);
  });

  test('only approved instructor profiles count as instructors', async () => {
    const approved = await factories.user();
    const pending = await factories.user();
    const none = await factories.user();
    await handle.db.insert(schema.instructorProfiles).values([
      { userId: approved.id, verificationStatus: 'approved' },
      { userId: pending.id, verificationStatus: 'pending' },
    ]);

    expect(
      await authorization.isInstructor(instructorSession(approved.id)),
    ).toBe(true);
    expect(
      await authorization.isInstructor(instructorSession(pending.id)),
    ).toBe(false);
    expect(await authorization.isInstructor(studentSession(none.id))).toBe(
      false,
    );
  });
});

describe('InstructorContextService', () => {
  test('resolves the user id for instructors', () => {
    const session = instructorSession('t1');
    expect(instructorContext.resolveInstructorId(session)).toBe('t1');
    expect(instructorContext.tryResolveInstructorId(session)).toBe('t1');
  });

  test('has no instructor context for admins', () => {
    const session = adminSession();
    expect(instructorContext.tryResolveInstructorId(session)).toBeNull();
    expect(() => instructorContext.resolveInstructorId(session)).toThrow(
      ForbiddenException,
    );
  });
});

describe('CourseOwnershipService', () => {
  async function seed() {
    const teacher = await factories.user();
    const other = await factories.user();
    const course = await factories.course(teacher.id);
    const [section] = await handle.db
      .insert(schema.sections)
      .values({ courseId: course.id, slug: 'intro', title: 'Intro' })
      .returning();
    return { teacher, other, course, section };
  }

  test('lets the course owner through', async () => {
    const { teacher, course } = await seed();
    expect(
      await ownership.validateCourseOwnership(
        course.id,
        instructorSession(teacher.id),
      ),
    ).toBe(true);
  });

  test('lets admins through without looking the course up', async () => {
    expect(await ownership.validateCourseOwnership(999, adminSession())).toBe(
      true,
    );
    expect(await ownership.validateSectionOwnership(999, adminSession())).toBe(
      true,
    );
  });

  test('refuses other instructors', async () => {
    const { other, course } = await seed();
    const session = instructorSession(other.id);

    expect(await ownership.validateCourseOwnership(course.id, session)).toBe(
      false,
    );
    await expect(
      ownership.assertCourseOwnership(course.id, session),
    ).rejects.toThrow('You do not own this course');
  });

  test('reports unknown courses and sections', async () => {
    const { teacher } = await seed();
    const session = instructorSession(teacher.id);

    await expect(
      ownership.validateCourseOwnership(999, session),
    ).rejects.toThrow(NotFoundException);
    await expect(
      ownership.validateSectionOwnership(999, session),
    ).rejects.toThrow(NotFoundException);
  });

  test('resolves section ownership through the parent course', async () => {
    const { teacher, other, section } = await seed();

    expect(
      await ownership.validateSectionOwnership(
        section.id,
        instructorSession(teacher.id),
      ),
    ).toBe(true);
    await expect(
      ownership.assertSectionOwnership(section.id, instructorSession(other.id)),
    ).rejects.toThrow('You do not own this section');
  });
});
