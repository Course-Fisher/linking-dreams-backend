import 'reflect-metadata';
import { describe, expect, mock, test } from 'bun:test';
import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import {
  RequireCourseOwnership,
  RequireSectionOwnership,
} from '@decorators/course-ownership.decorator';
import { CourseOwnershipGuard } from '@shared/course-ownership.guard';
import { buildExecutionContext } from '../../helpers/execution-context';
import { buildSession } from '../../helpers/session';

class SectionsController {
  @RequireCourseOwnership('courseId')
  byCourse() {}

  @RequireSectionOwnership()
  bySection() {}

  open() {}
}

function build() {
  const ownership = {
    assertCourseOwnership: mock(async (_id: number, _session: unknown) => {}),
    assertSectionOwnership: mock(async (_id: number, _session: unknown) => {}),
  };
  const guard = new CourseOwnershipGuard(new Reflector(), ownership as never);
  return { guard, ownership };
}

function contextFor(handler: () => void, params: Record<string, string>) {
  return buildExecutionContext({
    handler,
    controller: SectionsController,
    request: { params, session: buildSession({ id: 'teacher-1' }) },
  });
}

describe('CourseOwnershipGuard', () => {
  test('skips handlers without an ownership requirement', async () => {
    const { guard, ownership } = build();
    const context = contextFor(SectionsController.prototype.open, { id: '1' });

    expect(await guard.canActivate(context)).toBe(true);
    expect(ownership.assertCourseOwnership).not.toHaveBeenCalled();
    expect(ownership.assertSectionOwnership).not.toHaveBeenCalled();
  });

  test('checks course ownership using the configured route param', async () => {
    const { guard, ownership } = build();
    const context = contextFor(SectionsController.prototype.byCourse, {
      courseId: '42',
    });

    expect(await guard.canActivate(context)).toBe(true);
    expect(ownership.assertCourseOwnership.mock.calls[0][0]).toBe(42);
  });

  test('checks section ownership with the default param name', async () => {
    const { guard, ownership } = build();
    const context = contextFor(SectionsController.prototype.bySection, {
      sectionId: '7',
    });

    expect(await guard.canActivate(context)).toBe(true);
    expect(ownership.assertSectionOwnership.mock.calls[0][0]).toBe(7);
    expect(ownership.assertCourseOwnership).not.toHaveBeenCalled();
  });

  test('propagates ownership failures', async () => {
    const { guard, ownership } = build();
    ownership.assertCourseOwnership.mockRejectedValueOnce(
      new ForbiddenException('You do not own this course'),
    );
    const context = contextFor(SectionsController.prototype.byCourse, {
      courseId: '42',
    });

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
