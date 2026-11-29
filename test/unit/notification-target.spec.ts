import { describe, expect, test } from 'bun:test';

import {
  buildDeepLink,
  resolveTarget,
} from '../../src/modules/platform/notifications/notification-target';

describe('notification deep links', () => {
  test('an assignment opens its class on the assignments tab', () => {
    const target = resolveTarget({
      type: 'module_assignment',
      relatedId: 12,
      targetType: 'module',
      targetCourseId: 3,
      targetTab: 'assignments',
      targetItemId: 40,
    });
    expect(buildDeepLink(target)).toBe(
      'coursefisher://module/12?courseId=3&tab=assignments&itemId=40',
    );
  });

  test('a course target needs no extra params', () => {
    const target = resolveTarget({
      type: 'enrollment',
      relatedId: 3,
      targetType: 'course',
      targetCourseId: null,
    });
    expect(buildDeepLink(target)).toBe('coursefisher://course/3');
  });

  test('a module class keeps the course id', () => {
    const target = resolveTarget({
      type: 'class_started',
      relatedId: 9,
      targetType: null,
      targetCourseId: 3,
    });
    expect(buildDeepLink(target)).toBe('coursefisher://module/9?courseId=3');
  });
});
