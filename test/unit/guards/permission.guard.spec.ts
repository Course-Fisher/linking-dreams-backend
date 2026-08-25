import 'reflect-metadata';
import { describe, expect, mock, test } from 'bun:test';
import { Reflector } from '@nestjs/core';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { PermissionGuard } from '@shared/permission.guard';
import { buildExecutionContext } from '../../helpers/execution-context';
import { buildSession } from '../../helpers/session';

class CoursesController {
  @RequirePermission({ courses: ['read'] })
  list() {}

  @RequirePermission({ courses: ['create', 'delete'] })
  manage() {}

  open() {}
}

function build(options: {
  profile?: { id: number } | undefined;
  hasPermission?: boolean;
}) {
  const hasPermission = mock(async () => ({
    error: null,
    success: options.hasPermission ?? false,
  }));
  const findFirst = mock(async () => options.profile);
  const guard = new PermissionGuard(
    new Reflector(),
    { api: { hasPermission } } as never,
    { query: { instructorProfiles: { findFirst } } } as never,
  );
  return { guard, hasPermission, findFirst };
}

function contextFor(
  handler: () => void,
  session?: ReturnType<typeof buildSession>,
) {
  return buildExecutionContext({
    handler,
    controller: CoursesController,
    request: { session, headers: {} },
  });
}

describe('PermissionGuard', () => {
  test('allows handlers without a permission requirement', async () => {
    const { guard } = build({});
    const context = contextFor(CoursesController.prototype.open);
    expect(await guard.canActivate(context)).toBe(true);
  });

  test('denies requests without a session', async () => {
    const { guard } = build({});
    const context = contextFor(CoursesController.prototype.list);
    expect(await guard.canActivate(context)).toBe(false);
  });

  test('delegates to the organization permission check when an organization is active', async () => {
    const { guard, hasPermission } = build({ hasPermission: true });
    const session = buildSession({ id: 'u1', organizationId: 'org-1' });
    const context = contextFor(CoursesController.prototype.list, session);

    expect(await guard.canActivate(context)).toBe(true);
    expect(hasPermission).toHaveBeenCalledTimes(1);
  });

  test('denies when the organization check fails', async () => {
    const { guard } = build({ hasPermission: false });
    const session = buildSession({ id: 'u1', organizationId: 'org-1' });
    const context = contextFor(CoursesController.prototype.list, session);
    expect(await guard.canActivate(context)).toBe(false);
  });

  test('denies users without an instructor profile outside organizations', async () => {
    const { guard } = build({ profile: undefined });
    const session = buildSession({ id: 'u1', role: 'instructor' });
    const context = contextFor(CoursesController.prototype.list, session);
    expect(await guard.canActivate(context)).toBe(false);
  });

  test('grants instructor profiles what the instructor role allows', async () => {
    const { guard } = build({ profile: { id: 1 } });
    const session = buildSession({ id: 'u1', role: 'instructor' });
    const context = contextFor(CoursesController.prototype.manage, session);
    expect(await guard.canActivate(context)).toBe(true);
  });

  test('limits other profiles to the member role', async () => {
    const { guard } = build({ profile: { id: 1 } });
    const session = buildSession({ id: 'u1', role: 'user' });

    const read = contextFor(CoursesController.prototype.list, session);
    expect(await guard.canActivate(read)).toBe(true);

    const manage = contextFor(CoursesController.prototype.manage, session);
    expect(await guard.canActivate(manage)).toBe(false);
  });
});
