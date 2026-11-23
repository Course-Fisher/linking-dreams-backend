import { afterAll, beforeEach, describe, expect, mock, test } from 'bun:test';

import { schema } from '@db/schema';
import { NotificationsListener } from '../../src/modules/platform/notifications/notifications.listener';
import { createTestDatabase } from '../helpers/database';
import { createFactories } from '../helpers/factories';

const handle = await createTestDatabase();
const factories = createFactories(handle.db);

afterAll(() => handle.close());
beforeEach(() => handle.reset());

async function setup() {
  const teacher = await factories.user({ name: 'Teacher' });
  const admin = await factories.user({ name: 'Admin' });
  const quiet = await factories.user({ name: 'Quiet student' });
  const unread = await factories.user({ name: 'Student with unread' });
  const cancelled = await factories.user({ name: 'Cancelled student' });
  const course = await factories.course(teacher.id);

  let crn = 1;
  for (const [student, status] of [
    [quiet, 'active'],
    [unread, 'active'],
    [cancelled, 'cancelled'],
  ] as const) {
    await handle.db.insert(schema.enrollments).values({
      studentId: student.id,
      courseId: course.id,
      accessType: 'full',
      status,
      crn: crn++,
    });
  }

  const createMany = mock(async (_rows: { userId: string }[]) => undefined);
  const listener = new NotificationsListener(
    {
      createMany,
      getStaffUserIdsForCourse: async () => [admin.id],
    } as never,
    handle.db,
  );

  const addUnread = (createdAt: Date) =>
    handle.db.insert(schema.notifications).values({
      userId: unread.id,
      type: 'chat_message',
      relatedId: course.id,
      message: 'earlier message',
      createdAt,
    });

  const send = (authorId: string) =>
    listener.handleChatMessageCreated({
      courseId: course.id,
      authorId,
      authorName: 'Someone',
      body: 'hello class',
    });

  const recipients = () =>
    (createMany.mock.calls[0]?.[0] ?? []).map((row) => row.userId).sort();

  return {
    teacher,
    admin,
    quiet,
    unread,
    cancelled,
    createMany,
    addUnread,
    send,
    recipients,
  };
}

const hourAgo = () => new Date(Date.now() - 60 * 60 * 1000);

describe('chat message notifications', () => {
  test('an admin message reaches every active student and the teacher', async () => {
    const world = await setup();

    await world.send(world.admin.id);

    expect(world.recipients()).toEqual(
      [world.teacher.id, world.quiet.id, world.unread.id].sort(),
    );
  });

  test('an admin message still notifies a student with an older unread one', async () => {
    const world = await setup();
    await world.addUnread(hourAgo());

    await world.send(world.admin.id);

    expect(world.recipients()).toContain(world.unread.id);
  });

  test('a burst of admin messages does not notify the same student twice in a minute', async () => {
    const world = await setup();
    await world.addUnread(new Date());

    await world.send(world.admin.id);

    expect(world.recipients()).not.toContain(world.unread.id);
    expect(world.recipients()).toContain(world.quiet.id);
  });

  test('a teacher message notifies students like an admin message', async () => {
    const world = await setup();
    await world.addUnread(hourAgo());

    await world.send(world.teacher.id);

    expect(world.recipients()).toEqual(
      [world.admin.id, world.quiet.id, world.unread.id].sort(),
    );
  });

  test('a student message keeps one unread notification per person', async () => {
    const world = await setup();
    await world.addUnread(hourAgo());

    await world.send(world.quiet.id);

    expect(world.recipients()).toEqual(
      [world.admin.id, world.teacher.id].sort(),
    );
  });

  test('cancelled enrollments are never notified', async () => {
    const world = await setup();

    await world.send(world.admin.id);

    expect(world.recipients()).not.toContain(world.cancelled.id);
  });
});
