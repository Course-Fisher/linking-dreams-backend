import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { APIError } from 'better-auth';

import { schema } from '@db/schema';
import { SessionOrganizationHook } from '../../src/modules/organization/session-organization.hook';
import { createTestDatabase } from '../helpers/database';
import { createFactories } from '../helpers/factories';

const handle = await createTestDatabase();
const factories = createFactories(handle.db);

const ORG = 'org-platform';
const DASHBOARD = 'https://dashboard.example.com';

const hook = new SessionOrganizationHook(
  handle.db,
  { emit: () => true } as never,
  {
    getOrThrow: () => DASHBOARD,
    get: () => undefined,
  } as never,
);

afterAll(() => handle.close());
beforeEach(async () => {
  await handle.reset();
  await handle.db
    .insert(schema.organization)
    .values({ id: ORG, name: 'Platform', slug: 'platform', kind: 'platform' });
});

const fromDashboard = {
  path: '/sign-in/email',
  method: 'POST',
  headers: new Headers({ origin: DASHBOARD }),
};
const fromApp = {
  path: '/sign-in/email',
  method: 'POST',
  headers: new Headers(),
};

async function student() {
  return factories.user({ accountType: 'student' });
}

async function instructor() {
  return factories.user({ accountType: 'instructor' });
}

async function staff() {
  const user = await factories.user();
  await handle.db.insert(schema.member).values({
    id: `m-${user.id}`,
    organizationId: ORG,
    userId: user.id,
    role: 'owner',
  });
  return user;
}

async function rejection(userId: string, context: typeof fromApp) {
  try {
    await hook.beforeSessionCreate({ userId }, context);
  } catch (error) {
    return error as APIError;
  }
  return null;
}

describe('sign-in client access', () => {
  test('students can sign in from the app', async () => {
    const user = await student();

    expect(await rejection(user.id, fromApp)).toBeNull();
  });

  test('students cannot sign in to the dashboard', async () => {
    const user = await student();

    const error = await rejection(user.id, fromDashboard);

    expect(error?.statusCode).toBe(403);
    expect(error?.body?.code).toBe('STUDENT_ACCOUNT_USE_APP');
  });

  test('instructors cannot sign in from the app', async () => {
    const user = await instructor();

    const error = await rejection(user.id, fromApp);

    expect(error?.statusCode).toBe(403);
    expect(error?.body?.code).toBe('WORKSPACE_ACCOUNT_USE_DASHBOARD');
  });

  test('instructors can sign in to the dashboard', async () => {
    const user = await instructor();

    expect(await rejection(user.id, fromDashboard)).toBeNull();
  });

  test('platform staff cannot sign in from the app but can use the dashboard', async () => {
    const user = await staff();

    expect((await rejection(user.id, fromApp))?.body?.code).toBe(
      'WORKSPACE_ACCOUNT_USE_DASHBOARD',
    );
    expect(await rejection(user.id, fromDashboard)).toBeNull();
  });

  test('an applicant with a profile is treated as an instructor', async () => {
    const user = await factories.user({ accountType: null });
    await handle.db
      .insert(schema.instructorProfiles)
      .values({ userId: user.id, verificationStatus: 'pending' });

    expect((await rejection(user.id, fromApp))?.body?.code).toBe(
      'WORKSPACE_ACCOUNT_USE_DASHBOARD',
    );
    expect(await rejection(user.id, fromDashboard)).toBeNull();
  });

  test('the explicit client header overrides detection', async () => {
    const user = await instructor();
    const context = {
      ...fromApp,
      headers: new Headers({ 'x-client-type': 'dashboard' }),
    };

    expect(await rejection(user.id, context)).toBeNull();
  });

  test('browser navigations and impersonation are not blocked', async () => {
    const user = await student();

    expect(
      await rejection(user.id, {
        path: '/callback/google',
        method: 'GET',
        headers: new Headers(),
      }),
    ).toBeNull();
    expect(
      await rejection(user.id, {
        ...fromDashboard,
        path: '/admin/impersonate-user',
      }),
    ).toBeNull();
  });

  test('staff get the platform organization as their active workspace', async () => {
    const user = await staff();

    const result = await hook.beforeSessionCreate(
      { userId: user.id },
      fromDashboard,
    );

    expect(result.data.activeOrganizationId).toBe(ORG);
    expect(result.data.activeOrganizationKind).toBe('platform');
  });
});
