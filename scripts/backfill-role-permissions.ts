import 'dotenv/config';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { schema } from '../src/common/database/schema';

type Permission = Record<string, string[]>;

const RULES: ReadonlyArray<readonly [string, string, string, string]> = [
  ['finance', 'read', 'finance_daybook', 'read'],
  ['finance', 'read', 'finance_ledger', 'read'],
  ['finance', 'update', 'finance_daybook', 'update'],
  ['finance', 'update', 'finance_ledger', 'update'],
  ['students', 'read', 'enrollments', 'read'],
  ['students', 'delete', 'enrollments', 'delete'],
  ['organization', 'manage', 'activity', 'read'],
  ['organization', 'read', 'dashboard', 'read'],
];

function parsePermission(raw: string): Permission | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    const permission: Permission = {};
    for (const [resource, actions] of Object.entries(parsed)) {
      if (
        Array.isArray(actions) &&
        actions.every((a) => typeof a === 'string')
      ) {
        permission[resource] = actions;
      }
    }
    return permission;
  } catch {
    return null;
  }
}

function applyRules(permission: Permission): string[] {
  const added: string[] = [];
  for (const [source, sourceAction, target, targetAction] of RULES) {
    if (!permission[source]?.includes(sourceAction)) continue;
    const current = permission[target] ?? [];
    if (current.includes(targetAction)) continue;
    permission[target] = [...current, targetAction];
    added.push(`${target}:${targetAction}`);
  }
  return added;
}

async function main() {
  const isDryRun = process.argv.includes('--dry-run');
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set');
  }

  const pool = new Pool({ connectionString });
  const db = drizzle(pool, { schema });

  try {
    const roles = await db
      .select({
        id: schema.organizationRole.id,
        role: schema.organizationRole.role,
        permission: schema.organizationRole.permission,
      })
      .from(schema.organizationRole);

    console.log(`Found ${roles.length} custom role(s).`);

    let changed = 0;
    let skipped = 0;

    for (const row of roles) {
      const permission = parsePermission(row.permission);
      if (!permission) {
        console.warn(
          `  ! ${row.role} (${row.id}): unparseable permission, skipped`,
        );
        skipped++;
        continue;
      }

      const added = applyRules(permission);
      if (added.length === 0) continue;

      console.log(`  ${row.role}: +${added.join(', +')}`);
      changed++;

      if (!isDryRun) {
        await db
          .update(schema.organizationRole)
          .set({ permission: JSON.stringify(permission) })
          .where(eq(schema.organizationRole.id, row.id));
      }
    }

    if (skipped > 0) {
      console.log(`Skipped ${skipped} role(s) with unreadable permissions.`);
    }
    console.log(
      isDryRun
        ? `Dry run, ${changed} role(s) would be updated. Re-run without --dry-run to apply.`
        : `Updated ${changed} role(s).`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error('Backfill failed:', error);
  process.exit(1);
});
