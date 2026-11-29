import { afterAll, beforeEach, describe, expect, mock, test } from 'bun:test';

import { schema } from '@db/schema';
import { NotificationsListener } from '../../src/modules/platform/notifications/notifications.listener';
import { createTestDatabase } from '../helpers/database';
import { createFactories } from '../helpers/factories';

const handle = await createTestDatabase();
const factories = createFactories(handle.db);

afterAll(() => handle.close());
beforeEach(() => handle.reset());

describe('class started', () => {
  test('notifies scoped staff but not the teacher who started it', async () => {
    const teacher = await factories.user({ name: 'Asha' });
    const manager = await factories.user();
    const course = await factories.course(teacher.id, { title: 'IELTS' });
    const [courseModule] = await handle.db
      .insert(schema.courseModules)
      .values({ courseId: course.id, title: 'Day 3' })
      .returning();
    const createMany = mock(
      async (_rows: { userId: string; message: string }[]) => undefined,
    );
    const getStaffUserIdsForCourse = mock(async () => [manager.id, teacher.id]);
    const listener = new NotificationsListener(
      { createMany, getStaffUserIdsForCourse } as never,
      handle.db,
    );

    await listener.handleModuleLiveStarted({
      moduleId: courseModule.id,
      courseId: course.id,
      moduleTitle: 'Day 3',
      actorId: teacher.id,
    });

    expect(getStaffUserIdsForCourse).toHaveBeenCalledWith(course.id);
    const rows = createMany.mock.calls[0][0];
    expect(rows.map((r) => r.userId)).toEqual([manager.id]);
    expect(rows[0].message).toBe('Asha started "Day 3" (IELTS).');
  });
});
