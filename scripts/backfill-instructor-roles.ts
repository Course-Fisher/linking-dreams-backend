import 'dotenv/config';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { schema } from '../src/common/database/schema';

const INSTRUCTOR_FULL_ACCESS_ROLE = 'instructor-owner';

async function main() {
  const isDryRun = process.argv.includes('--dry-run');
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set');
  }

  const pool = new Pool({ connectionString });
  const db = drizzle(pool, { schema });

  try {
    const orgs = await db
      .select({ id: schema.organization.id, name: schema.organization.name })
      .from(schema.organization)
      .where(eq(schema.organization.kind, 'instructor'));

    console.log(`Found ${orgs.length} instructor organization(s).`);

    let migrated = 0;
    let skipped = 0;
    const extraStaff: string[] = [];

    for (const org of orgs) {
      const members = await db
        .select({
          id: schema.member.id,
          userId: schema.member.userId,
          role: schema.member.role,
        })
        .from(schema.member)
        .where(eq(schema.member.organizationId, org.id));

      if (members.length === 0) {
        skipped++;
        continue;
      }

      const owner = members.find((m) =>
        m.role.split(',').includes(INSTRUCTOR_FULL_ACCESS_ROLE),
      );

      if (owner) {
        console.log(`  ${org.name}: ${owner.userId} -> instructor`);
        if (!isDryRun) {
          await db
            .update(schema.user)
            .set({ role: 'instructor' })
            .where(eq(schema.user.id, owner.userId));
        }
        migrated++;
      }

      for (const member of members) {
        if (member === owner) continue;
        if (!owner) {
          console.log(`  ${org.name}: ${member.userId} -> user`);
          if (!isDryRun) {
            await db
              .update(schema.user)
              .set({ role: 'user' })
              .where(eq(schema.user.id, member.userId));
          }
          migrated++;
          continue;
        }
        extraStaff.push(`${org.name} (${org.id}): ${member.userId}`);
      }
    }

    if (skipped > 0) {
      console.log(`Skipped ${skipped} instructor org(s) with no members.`);
    }
    if (extraStaff.length > 0) {
      console.log(
        `\n${extraStaff.length} extra staff member(s) found on instructor orgs, NOT migrated, review manually:`,
      );
      for (const line of extraStaff) console.log(`  ${line}`);
    }
    console.log(
      isDryRun
        ? `\nDry run, ${migrated} user(s) would be updated. Re-run without --dry-run to apply.`
        : `\nUpdated ${migrated} user(s).`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error('Backfill failed:', error);
  process.exit(1);
});
