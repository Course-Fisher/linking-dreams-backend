import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { ConflictException, NotFoundException } from '@nestjs/common';

import { WishlistsService } from '@modules/courses/wishlists/wishlists.service';
import { AuthorizationService } from '@shared/authorization.service';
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
const service = new WishlistsService(
  handle.db,
  authorization,
  new InstructorContextService(authorization),
);

afterAll(() => handle.close());
beforeEach(() => handle.reset());

async function seed() {
  const teacher = await factories.user();
  const student = await factories.user();
  const other = await factories.user();
  const course = await factories.course(teacher.id, { isPublished: true });
  const second = await factories.course(teacher.id, { isPublished: true });
  return { teacher, student, other, course, second };
}

describe('WishlistsService.create', () => {
  test('adds a course to the wishlist of the signed in student', async () => {
    const { student, course } = await seed();

    const wishlist = await service.create(
      course.id,
      studentSession(student.id),
    );

    expect(wishlist.userId).toBe(student.id);
    expect(wishlist.courseId).toBe(course.id);
  });

  test('refuses to add the same course twice', async () => {
    const { student, course } = await seed();
    const session = studentSession(student.id);
    await service.create(course.id, session);

    await expect(service.create(course.id, session)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});

describe('WishlistsService.remove', () => {
  test('lets students remove their own entries', async () => {
    const { student, course } = await seed();
    const session = studentSession(student.id);
    const wishlist = await service.create(course.id, session);

    expect(await service.remove(wishlist.id, session)).toEqual({
      success: true,
    });
    await expect(service.remove(wishlist.id, session)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  test('hides other students entries behind a not found', async () => {
    const { student, other, course } = await seed();
    const wishlist = await service.create(
      course.id,
      studentSession(student.id),
    );

    await expect(
      service.remove(wishlist.id, studentSession(other.id)),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  test('lets admins remove any entry', async () => {
    const { student, course } = await seed();
    const wishlist = await service.create(
      course.id,
      studentSession(student.id),
    );

    expect(await service.remove(wishlist.id, adminSession())).toEqual({
      success: true,
    });
  });
});

describe('WishlistsService listings', () => {
  test('student listing only contains the own entries', async () => {
    const { student, other, course, second } = await seed();
    await service.create(course.id, studentSession(student.id));
    await service.create(second.id, studentSession(student.id));
    await service.create(course.id, studentSession(other.id));

    const page = await service.findAllForUser(studentSession(student.id), {});

    expect(page.data).toHaveLength(2);
    expect(page.data.every((row) => row.userId === student.id)).toBe(true);
    expect(page.data.map((row) => row.course?.id).sort()).toEqual(
      [course.id, second.id].sort(),
    );
  });

  test('student listing paginates with a look-ahead row', async () => {
    const { student, course, second } = await seed();
    await service.create(course.id, studentSession(student.id));
    await service.create(second.id, studentSession(student.id));

    const page = await service.findAllForUser(studentSession(student.id), {
      limit: 1,
    });

    expect(page.data).toHaveLength(1);
    expect(page.hasMore).toBe(true);
  });

  test('admin listing can be narrowed to one student', async () => {
    const { student, other, course } = await seed();
    await service.create(course.id, studentSession(student.id));
    await service.create(course.id, studentSession(other.id));

    expect((await service.findAllForAdmin({})).data).toHaveLength(2);
    const narrowed = await service.findAllForAdmin({ studentId: student.id });
    expect(narrowed.data.map((row) => row.userId)).toEqual([student.id]);
  });

  test('instructors see who wishlisted their own courses only', async () => {
    const { teacher, student, course } = await seed();
    const outsider = await factories.user();
    const outsiderCourse = await factories.course(outsider.id);
    await service.create(course.id, studentSession(student.id));
    await service.create(outsiderCourse.id, studentSession(student.id));

    const own = await service.findByCourseForInstructor(
      course.id,
      instructorSession(teacher.id),
      {},
    );
    expect(own.data.map((row) => row.student.id)).toEqual([student.id]);

    const foreign = await service.findByCourseForInstructor(
      outsiderCourse.id,
      instructorSession(teacher.id),
      {},
    );
    expect(foreign.data).toEqual([]);
  });

  test('admins can inspect the wishlist of any course', async () => {
    const { student, course } = await seed();
    await service.create(course.id, studentSession(student.id));

    const page = await service.findByCourseForAdmin(course.id, {});
    expect(page.data).toHaveLength(1);
    expect(page.data[0].student?.email).toContain('@example.com');
  });
});
