import { afterAll, beforeEach, describe, expect, test } from 'bun:test';

import { CoursesService } from '@modules/courses/courses.service';
import { createTestDatabase } from '../helpers/database';
import { createFactories } from '../helpers/factories';
import { instructorSession } from '../helpers/session';

const handle = await createTestDatabase();
const factories = createFactories(handle.db);

afterAll(() => handle.close());
beforeEach(() => handle.reset());

const day = 24 * 60 * 60 * 1000;
const fromNow = (days: number) => new Date(Date.now() + days * day);

describe('instructor course run status', () => {
  test('filters upcoming, live and completed courses', async () => {
    const teacher = await factories.user();
    const upcoming = await factories.course(teacher.id, {
      startTime: fromNow(3),
      endTime: fromNow(30),
    });
    const live = await factories.course(teacher.id, {
      startTime: fromNow(-3),
      endTime: fromNow(30),
    });
    const completed = await factories.course(teacher.id, {
      startTime: fromNow(-30),
      endTime: fromNow(-1),
    });
    const service = new CoursesService(
      handle.db,
      {} as never,
      {} as never,
      { resolveInstructorId: () => teacher.id } as never,
      ...(Array.from({ length: 6 }, () => ({})) as never[]),
    );

    const ids = async (runStatus: 'upcoming' | 'live' | 'completed') => {
      const result = (await service.findAllForInstructor(
        instructorSession(teacher.id),
        { runStatus },
      )) as unknown as { data: { id: number }[] };
      return result.data.map((c) => c.id);
    };

    expect(await ids('upcoming')).toEqual([upcoming.id]);
    expect(await ids('live')).toEqual([live.id]);
    expect(await ids('completed')).toEqual([completed.id]);
  });
});
