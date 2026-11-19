import 'reflect-metadata';
import { describe, expect, mock, test } from 'bun:test';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import {
  RequireCourseScope,
  RequireLessonScope,
} from '@decorators/course-scope.decorator';
import { CourseScopeGuard } from '@shared/course-scope.guard';
import { buildExecutionContext } from '../../helpers/execution-context';
import { buildSession } from '../../helpers/session';

class LessonsController {
  @RequireCourseScope('courseId')
  notFoundOnDenied() {}

  @RequireLessonScope('lessonId', 'forbidden')
  forbiddenOnDenied() {}

  open() {}
}

interface ScopeOptions {
  condition?: unknown;
  courseId?: number | null;
  denied?: boolean;
}

function build(options: ScopeOptions = {}) {
  const memberScope = {
    courseCondition: mock(async () =>
      'condition' in options ? options.condition : {},
    ),
    resolveCourseId: mock(async () =>
      'courseId' in options ? options.courseId : 10,
    ),
    assertCoursesInScope: mock(async () => {
      if (options.denied) throw new ForbiddenException('Out of scope');
    }),
  };
  const guard = new CourseScopeGuard(new Reflector(), memberScope as never);
  return { guard, memberScope };
}

function contextFor(
  handler: () => void,
  params: Record<string, string>,
  withSession = true,
) {
  return buildExecutionContext({
    handler,
    controller: LessonsController,
    request: {
      params,
      session: withSession ? buildSession({ id: 'member-1' }) : undefined,
    },
  });
}

describe('CourseScopeGuard', () => {
  test('skips handlers without a scope requirement', async () => {
    const { guard, memberScope } = build();
    const context = contextFor(LessonsController.prototype.open, { id: '1' });

    expect(await guard.canActivate(context)).toBe(true);
    expect(memberScope.courseCondition).not.toHaveBeenCalled();
  });

  test('lets unauthenticated requests through for the auth layer to handle', async () => {
    const { guard, memberScope } = build();
    const context = contextFor(
      LessonsController.prototype.notFoundOnDenied,
      { courseId: '10' },
      false,
    );

    expect(await guard.canActivate(context)).toBe(true);
    expect(memberScope.courseCondition).not.toHaveBeenCalled();
  });

  test('ignores non numeric ids', async () => {
    const { guard, memberScope } = build();
    const context = contextFor(LessonsController.prototype.notFoundOnDenied, {
      courseId: 'abc',
    });

    expect(await guard.canActivate(context)).toBe(true);
    expect(memberScope.courseCondition).not.toHaveBeenCalled();
  });

  test('allows unrestricted members without resolving the course', async () => {
    const { guard, memberScope } = build({ condition: undefined });
    const context = contextFor(LessonsController.prototype.notFoundOnDenied, {
      courseId: '10',
    });

    expect(await guard.canActivate(context)).toBe(true);
    expect(memberScope.resolveCourseId).not.toHaveBeenCalled();
  });

  test('allows ids that do not resolve to a course', async () => {
    const { guard, memberScope } = build({ courseId: null });
    const context = contextFor(LessonsController.prototype.notFoundOnDenied, {
      courseId: '10',
    });

    expect(await guard.canActivate(context)).toBe(true);
    expect(memberScope.assertCoursesInScope).not.toHaveBeenCalled();
  });

  test('allows courses inside the member scope', async () => {
    const { guard, memberScope } = build();
    const context = contextFor(LessonsController.prototype.notFoundOnDenied, {
      courseId: '10',
    });

    expect(await guard.canActivate(context)).toBe(true);
    expect(memberScope.resolveCourseId).toHaveBeenCalledWith('course', 10);
  });

  test('hides out of scope courses behind a not found by default', async () => {
    const { guard } = build({ denied: true });
    const context = contextFor(LessonsController.prototype.notFoundOnDenied, {
      courseId: '10',
    });

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  test('keeps the original error when the handler asks for forbidden', async () => {
    const { guard, memberScope } = build({ denied: true });
    const context = contextFor(LessonsController.prototype.forbiddenOnDenied, {
      lessonId: '5',
    });

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(memberScope.resolveCourseId).toHaveBeenCalledWith('lesson', 5);
  });
});
