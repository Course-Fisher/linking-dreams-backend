import { Logger } from '@nestjs/common';

jest.mock('./notifications.service', () => ({
  NotificationsService: class NotificationsService {},
}));

import { NotificationsListener } from './notifications.listener';
import { buildDeepLink, resolveTarget } from './notification-target';

function build() {
  const notificationsService = {
    createMany: jest.fn().mockResolvedValue([]),
  };
  const listener = new NotificationsListener(notificationsService as never);
  return { listener, notificationsService };
}

const PAYLOAD = {
  moduleId: 7,
  moduleTitle: 'Recursion, part 2',
  courseId: 42,
  courseTitle: 'Algorithms',
  startTime: '14:35',
  studentIds: ['student-1', 'student-2'],
};

describe('NotificationsListener, class.reminder', () => {
  it('writes one notification per student, targeted at the module', async () => {
    const { listener, notificationsService } = build();

    await listener.handleClassReminder({ ...PAYLOAD, kind: 't_minus_60' });

    expect(notificationsService.createMany).toHaveBeenCalledWith([
      {
        userId: 'student-1',
        type: 'class_reminder',
        relatedId: 7,
        targetType: 'module',
        targetCourseId: 42,
        message:
          '"Recursion, part 2" in Algorithms starts in 1 hour, at 14:35.',
      },
      {
        userId: 'student-2',
        type: 'class_reminder',
        relatedId: 7,
        targetType: 'module',
        targetCourseId: 42,
        message:
          '"Recursion, part 2" in Algorithms starts in 1 hour, at 14:35.',
      },
    ]);
  });

  it('drops the lead time from the message on the start reminder', async () => {
    const { listener, notificationsService } = build();

    await listener.handleClassReminder({ ...PAYLOAD, kind: 'start' });

    const [created] = notificationsService.createMany.mock.calls as [
      { message: string }[],
    ][];
    expect(created[0][0].message).toBe(
      '"Recursion, part 2" in Algorithms is starting now.',
    );
  });

  it('swallows and logs a write failure rather than breaking the cron', async () => {
    const logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const { listener, notificationsService } = build();
    notificationsService.createMany.mockRejectedValueOnce(
      new Error('insert failed'),
    );

    await expect(
      listener.handleClassReminder({ ...PAYLOAD, kind: 'start' }),
    ).resolves.toBeUndefined();
    expect(logError).toHaveBeenCalledWith(
      'Failed to handle class.reminder',
      expect.any(Error),
    );

    logError.mockRestore();
  });
});

describe('class_reminder deep links', () => {
  it('opens the class itself for a reminder written since reminders became per-module', () => {
    const target = resolveTarget({
      type: 'class_reminder',
      relatedId: 7,
      targetType: 'module',
      targetCourseId: 42,
    });

    expect(target).toEqual({ type: 'module', id: 7, courseId: 42 });
    expect(buildDeepLink(target)).toBe('linkingdreams://module/7?courseId=42');
  });

  it('still opens the course for the older, course-keyed rows', () => {
    const target = resolveTarget({
      type: 'class_reminder',
      relatedId: 42,
      targetType: null,
      targetCourseId: null,
    });

    expect(target).toEqual({ type: 'course', id: 42, courseId: 42 });
    expect(buildDeepLink(target)).toBe('linkingdreams://course/42');
  });
});
