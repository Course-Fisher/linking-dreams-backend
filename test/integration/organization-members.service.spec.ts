import { afterAll, beforeEach, describe, expect, mock, test } from 'bun:test';
import { eq } from 'drizzle-orm';

import { schema } from '@db/schema';
import { MemberScopeService } from '@shared/member-scope.service';
import { OrganizationService } from '../../src/modules/organization/organization.service';
import { createTestDatabase } from '../helpers/database';
import { createFactories } from '../helpers/factories';

const handle = await createTestDatabase();
const factories = createFactories(handle.db);

const ORG = 'org-platform';
const session = { activeOrganizationId: ORG };
const headers = new Headers();

afterAll(() => handle.close());
beforeEach(async () => {
  await handle.reset();
  await handle.db
    .insert(schema.organization)
    .values({ id: ORG, name: 'Platform', slug: 'platform', kind: 'platform' });
});

function build() {
  const createUser = mock(async () => {
    throw new Error('should reuse the account');
  });
  const addMember = mock(
    async ({ body }: { body: { userId: string; role: string } }) => {
      await handle.db.insert(schema.member).values({
        id: `member-${body.userId}`,
        organizationId: ORG,
        userId: body.userId,
        role: body.role,
        createdAt: new Date(),
      });
      return { id: `member-${body.userId}` };
    },
  );
  const removeMember = mock(
    async ({ body }: { body: { memberIdOrEmail: string } }) => {
      await handle.db
        .delete(schema.member)
        .where(eq(schema.member.id, body.memberIdOrEmail));
      return {};
    },
  );
  const updatePassword = mock(async () => undefined);
  const deleteUserSessions = mock(async () => undefined);
  const service = new OrganizationService(
    {
      api: { createUser, addMember, removeMember },
      instance: {
        $context: Promise.resolve({
          internalAdapter: {
            updatePassword,
            deleteUserSessions,
            linkAccount: mock(async () => undefined),
          },
          password: { hash: async (p: string) => `hashed:${p}` },
        }),
      },
    } as never,
    {} as never,
    handle.db,
    new MemberScopeService(handle.db),
    {} as never,
    {} as never,
  );
  return {
    service,
    createUser,
    addMember,
    removeMember,
    updatePassword,
    deleteUserSessions,
  };
}

async function staffUser(username: string) {
  const user = await factories.user({
    username,
    email: `${username}@team.coursefisher.local`,
    banned: true,
  });
  await handle.db.insert(schema.account).values({
    id: `acc-${user.id}`,
    userId: user.id,
    accountId: user.id,
    providerId: 'credential',
    password: 'old',
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  return user;
}

describe('staff members', () => {
  test('re-adding a removed username reuses the old account', async () => {
    const old = await staffUser('ram');
    const { service, addMember, updatePassword, createUser } = build();

    await service.createMember(headers, session, {
      username: 'Ram',
      name: 'Ram Thapa',
      password: 'new-password',
      role: 'Class Manager',
    });

    expect(createUser).not.toHaveBeenCalled();
    expect(updatePassword).toHaveBeenCalledWith(old.id, 'hashed:new-password');
    expect(addMember.mock.calls[0][0].body).toMatchObject({
      userId: old.id,
      role: 'class manager',
    });
    const row = await handle.db.query.user.findFirst({
      where: eq(schema.user.id, old.id),
    });
    expect(row?.name).toBe('Ram Thapa');
    expect(row?.banned).toBe(false);
  });

  test('a username held by an active member stays taken', async () => {
    const old = await staffUser('sita');
    await handle.db.insert(schema.member).values({
      id: 'm1',
      organizationId: ORG,
      userId: old.id,
      role: 'member',
      createdAt: new Date(),
    });
    const { service } = build();

    await expect(
      service.createMember(headers, session, {
        username: 'sita',
        name: 'Sita',
        password: 'x-password',
      }),
    ).rejects.toThrow('already taken');
  });

  test('a student username is never taken over', async () => {
    await factories.user({ username: 'hari', email: 'hari@gmail.com' });
    const { service } = build();

    await expect(
      service.createMember(headers, session, {
        username: 'hari',
        name: 'Hari',
        password: 'x-password',
      }),
    ).rejects.toThrow('already taken');
  });

  test('removing a member signs them out', async () => {
    const user = await staffUser('gita');
    await handle.db.insert(schema.member).values({
      id: 'm2',
      organizationId: ORG,
      userId: user.id,
      role: 'member',
      createdAt: new Date(),
    });
    const { service, deleteUserSessions } = build();

    await service.removeMember(headers, session, 'm2');

    expect(deleteUserSessions).toHaveBeenCalledWith(user.id);
  });
});
