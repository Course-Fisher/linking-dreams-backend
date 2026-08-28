import 'dotenv/config';
import { and, eq, isNull } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { schema } from '../src/common/database/schema';

const USERNAME_PATTERN = /^[a-z0-9_.]+$/;

function candidateFrom(email: string): string {
  const base = email
    .split('@')[0]
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, '.')
    .replace(/^\.+|\.+$/g, '');

  const padded = base.length >= 3 ? base : `${base}.staff`;
  return padded.slice(0, 30);
}

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set');
  }

  const pool = new Pool({ connectionString });
  const db = drizzle(pool, { schema });

  try {
    const platformOrgs = await db
      .select({ id: schema.organization.id })
      .from(schema.organization)
      .where(eq(schema.organization.kind, 'platform'));

    if (platformOrgs.length === 0) {
      console.log('No platform organization found. Nothing to backfill.');
      return;
    }

    const staff = await db
      .select({
        userId: schema.user.id,
        email: schema.user.email,
        name: schema.user.name,
      })
      .from(schema.member)
      .innerJoin(schema.user, eq(schema.member.userId, schema.user.id))
      .where(
        and(
          eq(schema.member.organizationId, platformOrgs[0].id),
          isNull(schema.user.username),
        ),
      );

    if (staff.length === 0) {
      console.log('Every platform member already has a username.');
      return;
    }

    const existing = await db
      .select({ username: schema.user.username })
      .from(schema.user);
    const taken = new Set(
      existing
        .map((row) => row.username)
        .filter((value): value is string => value !== null),
    );

    for (const person of staff) {
      const base = candidateFrom(person.email);
      let username = base;
      let suffix = 1;
      while (taken.has(username) || !USERNAME_PATTERN.test(username)) {
        const tail = String(++suffix);
        username = `${base.slice(0, 30 - tail.length)}${tail}`;
      }
      taken.add(username);

      await db
        .update(schema.user)
        .set({ username, displayUsername: username })
        .where(eq(schema.user.id, person.userId));

      console.log(`${person.name} <${person.email}> -> ${username}`);
    }

    console.log(
      `\nBackfilled ${staff.length} staff username(s). Hand these to the team, they are now the sign-in name at /admin/login.`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
