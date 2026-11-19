import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { schema } from '@db/schema';
import { type AccountKind, classifyAccount } from './client-access';

type UserLookup = { id: string } | { email: string };

export async function findAccountKind(
  database: NodePgDatabase<typeof schema>,
  lookup: UserLookup,
): Promise<AccountKind | null> {
  const [found] = await database
    .select({
      id: schema.user.id,
      role: schema.user.role,
      accountType: schema.user.accountType,
    })
    .from(schema.user)
    .where(
      'id' in lookup
        ? eq(schema.user.id, lookup.id)
        : eq(schema.user.email, lookup.email),
    )
    .limit(1);
  if (!found) return null;

  const [membership, profile] = await Promise.all([
    database
      .select({ id: schema.member.id })
      .from(schema.member)
      .innerJoin(
        schema.organization,
        eq(schema.member.organizationId, schema.organization.id),
      )
      .where(eq(schema.member.userId, found.id))
      .limit(1),
    database
      .select({ id: schema.instructorProfiles.id })
      .from(schema.instructorProfiles)
      .where(eq(schema.instructorProfiles.userId, found.id))
      .limit(1),
  ]);

  return classifyAccount({
    role: found.role,
    accountType: found.accountType,
    isPlatformMember: membership.length > 0,
    hasInstructorProfile: profile.length > 0,
  });
}
