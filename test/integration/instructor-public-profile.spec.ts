import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { NotFoundException } from '@nestjs/common';

import { schema } from '@db/schema';
import { InstructorPublicProfileService } from '../../src/modules/users/instructor-profiles/instructor-public-profile.service';
import { InstructorsPublicController } from '../../src/modules/users/instructor-profiles/instructors-public.controller';
import { createTestDatabase } from '../helpers/database';
import { createFactories } from '../helpers/factories';

const handle = await createTestDatabase();
const factories = createFactories(handle.db);
const service = new InstructorPublicProfileService(handle.db);
const controller = new InstructorsPublicController(service);

afterAll(() => handle.close());
beforeEach(() => handle.reset());

async function rejectionOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  return undefined;
}

describe('public instructor profile', () => {
  test('includes the teacher id, name and image so the app can open it from a course', async () => {
    const teacher = await factories.user({
      name: 'Puskar Nepal',
      image: 'https://example.com/puskar.png',
    });
    await factories.course(teacher.id, { isPublished: true });

    const profile = await controller.findOne(teacher.id);

    expect(profile).toMatchObject({
      id: teacher.id,
      name: 'Puskar Nepal',
      image: 'https://example.com/puskar.png',
      coursesCount: 1,
    });
  });

  test('opens for an approved instructor who has no bio and no public course yet', async () => {
    const teacher = await factories.user({ name: 'New Teacher' });
    await handle.db
      .insert(schema.instructorProfiles)
      .values({ userId: teacher.id, verificationStatus: 'approved' });

    const profile = await controller.findOne(teacher.id);

    expect(profile.name).toBe('New Teacher');
    expect(profile.courses).toEqual([]);
  });

  test('does not expose a student account', async () => {
    const student = await factories.user({ name: 'A Student' });

    const error = await rejectionOf(controller.findOne(student.id));

    expect(error).toBeInstanceOf(NotFoundException);
  });

  test('is not found for an unknown id', async () => {
    const error = await rejectionOf(controller.findOne('missing-user'));

    expect(error).toBeInstanceOf(NotFoundException);
  });
});
