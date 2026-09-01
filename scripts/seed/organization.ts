import { randomUUID } from 'node:crypto';

import { and, eq } from 'drizzle-orm';

import { schema } from '../../src/common/database/schema';
import {
  ownerRole,
  PLATFORM_ORG_NAME,
  PLATFORM_ORG_SLUG,
} from '../../src/config/auth';
import { buildCredentialAccount } from '../utils/accounts';
import { type Database, runSeed } from '../utils/db';

export const ADMIN_EMAIL = 'coursefisheradmin@gmail.com';
export const ADMIN_USERNAME = 'coursefisheradmin';
export const ADMIN_PASSWORD = 'SuperAdmin@123';

export async function getOrCreatePlatformOrganization(
  db: Database,
): Promise<string> {
  const existing = await db.query.organization.findFirst({
    where: eq(schema.organization.slug, PLATFORM_ORG_SLUG),
    columns: { id: true },
  });
  if (existing) {
    console.log(`Reusing platform org: ${PLATFORM_ORG_SLUG} (${existing.id})`);
    return existing.id;
  }

  const organizationId = randomUUID();
  await db.insert(schema.organization).values({
    id: organizationId,
    name: PLATFORM_ORG_NAME,
    slug: PLATFORM_ORG_SLUG,
    kind: 'platform',
    createdAt: new Date(),
  });

  console.log(`Created platform org: ${PLATFORM_ORG_SLUG} (${organizationId})`);
  return organizationId;
}

export async function getOrCreateAdmin(
  db: Database,
  organizationId: string,
): Promise<{ id: string; created: boolean }> {
  const existing = await db.query.user.findFirst({
    where: eq(schema.user.email, ADMIN_EMAIL),
    columns: { id: true },
  });

  const userId = existing?.id ?? randomUUID();
  const now = new Date();

  if (existing) {
    console.log(`Reusing admin: ${ADMIN_USERNAME} (${userId})`);
  } else {
    await db.insert(schema.user).values({
      id: userId,
      name: 'Coursefisher Admin',
      email: ADMIN_EMAIL,
      emailVerified: true,
      username: ADMIN_USERNAME,
      displayUsername: ADMIN_USERNAME,
      role: 'admin',
      createdAt: now,
      updatedAt: now,
    });
    await db
      .insert(schema.account)
      .values(await buildCredentialAccount(userId, ADMIN_PASSWORD));
    console.log(`Created admin: ${ADMIN_USERNAME}`);
  }

  const membership = await db.query.member.findFirst({
    where: and(
      eq(schema.member.organizationId, organizationId),
      eq(schema.member.userId, userId),
    ),
    columns: { id: true },
  });
  if (!membership) {
    await db.insert(schema.member).values({
      id: randomUUID(),
      organizationId,
      userId,
      role: 'owner',
      createdAt: now,
    });
    console.log('Added admin as owner of the platform org');
  }

  return { id: userId, created: !existing };
}

export const ADMIN_ROLE_NAME = 'admin';

export async function getOrCreateAdminRole(
  db: Database,
  organizationId: string,
): Promise<void> {
  const existing = await db.query.organizationRole.findFirst({
    where: and(
      eq(schema.organizationRole.organizationId, organizationId),
      eq(schema.organizationRole.role, ADMIN_ROLE_NAME),
    ),
    columns: { id: true },
  });
  if (existing) {
    console.log(`Reusing role: ${ADMIN_ROLE_NAME}`);
    return;
  }

  await db.insert(schema.organizationRole).values({
    id: randomUUID(),
    organizationId,
    role: ADMIN_ROLE_NAME,
    permission: JSON.stringify(ownerRole.statements),
    createdAt: new Date(),
  });
  console.log(`Created role: ${ADMIN_ROLE_NAME}`);
}

runSeed('organization', async (db) => {
  const organizationId = await getOrCreatePlatformOrganization(db);
  const admin = await getOrCreateAdmin(db, organizationId);
  await getOrCreateAdminRole(db, organizationId);

  console.log('\nOrganization seed complete.\n');
  console.table([
    {
      login: ADMIN_USERNAME,
      password: admin.created ? ADMIN_PASSWORD : '(unchanged)',
      signInWith: 'username',
    },
  ]);
  console.log(
    `\nAdmin owns the platform org (${PLATFORM_ORG_SLUG}). Staff sign in by username, not email.`,
  );
  console.log(
    'Next: npm run db:seed:translations, then npm run db:seed:course\n',
  );
});
