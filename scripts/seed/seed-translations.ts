import 'dotenv/config';
import { and, eq, notInArray, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { schema } from '../../src/common/database/schema';
import {
  SUPPORTED_LOCALES,
  type SupportedLocale,
} from '../../src/modules/platform/i18n/locales';
import { en } from './translations/en';
import { ne } from './translations/ne';

const CATALOGS: Record<SupportedLocale, Record<string, string>> = { en, ne };

const CHUNK_SIZE = 200;

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

function validateCatalogs(): boolean {
  const englishKeys = Object.keys(en);
  let ok = true;

  for (const locale of SUPPORTED_LOCALES) {
    const missing = englishKeys.filter((key) => !(key in CATALOGS[locale]));
    if (missing.length > 0) {
      console.error(
        `"${locale}" is missing ${missing.length} key(s):\n  ${missing.join('\n  ')}`,
      );
      ok = false;
    }

    const extra = Object.keys(CATALOGS[locale]).filter(
      (key) => !englishKeys.includes(key),
    );
    if (extra.length > 0) {
      console.warn(
        `"${locale}" has ${extra.length} key(s) not in English (typo, or a rename that missed a file):\n  ${extra.join('\n  ')}`,
      );
    }
  }

  return ok;
}

async function main() {
  const prune = process.argv.includes('--prune');
  const dryRun = process.argv.includes('--dry-run');

  if (!validateCatalogs()) {
    process.exitCode = 1;
    return;
  }

  const rows = SUPPORTED_LOCALES.flatMap((locale) =>
    Object.entries(CATALOGS[locale]).map(([key, value]) => ({
      locale,
      key,
      value,
    })),
  );

  if (dryRun) {
    console.log(`Dry run: catalogs valid, would upsert ${rows.length} row(s).`);
    return;
  }

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const database = drizzle(pool, { schema });

  try {
    for (const batch of chunk(rows, CHUNK_SIZE)) {
      await database
        .insert(schema.translations)
        .values(batch)
        .onConflictDoUpdate({
          target: [schema.translations.locale, schema.translations.key],
          set: { value: sql`excluded.value`, updatedAt: new Date() },
        });
    }

    if (prune) {
      for (const locale of SUPPORTED_LOCALES) {
        const deleted = await database
          .delete(schema.translations)
          .where(
            and(
              eq(schema.translations.locale, locale),
              notInArray(schema.translations.key, Object.keys(CATALOGS[locale])),
            ),
          )
          .returning({ key: schema.translations.key });
        if (deleted.length > 0) {
          console.log(
            `Pruned ${deleted.length} stale "${locale}" key(s): ${deleted
              .map((row) => row.key)
              .join(', ')}`,
          );
        }
      }

      const orphaned = await database
        .delete(schema.translations)
        .where(notInArray(schema.translations.locale, [...SUPPORTED_LOCALES]))
        .returning({ locale: schema.translations.locale });
      if (orphaned.length > 0) {
        console.log(`Pruned ${orphaned.length} row(s) in unsupported locales.`);
      }
    }

    const counts = SUPPORTED_LOCALES.map(
      (locale) => `${locale}: ${Object.keys(CATALOGS[locale]).length}`,
    ).join(', ');
    console.log(`Seeded ${rows.length} translations (${counts})`);
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
