import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';

export const DEFAULT_LOCALE = 'en';

const CACHE_TTL_MS = 60_000;

@Injectable()
export class I18nService {
  private readonly cache = new Map<
    string,
    { at: number; dictionary: Record<string, string> }
  >();

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  translateCached(locale: string, key: string): string | undefined {
    return (
      this.cache.get(locale)?.dictionary[key] ??
      this.cache.get(DEFAULT_LOCALE)?.dictionary[key]
    );
  }

  async preload(locale: string): Promise<void> {
    await this.getDictionary(locale);
  }

  async getDictionary(locale: string): Promise<Record<string, string>> {
    const cached = this.cache.get(locale);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      return cached.dictionary;
    }

    const [base, requested] = await Promise.all([
      this.rowsFor(DEFAULT_LOCALE),
      locale === DEFAULT_LOCALE ? Promise.resolve([]) : this.rowsFor(locale),
    ]);

    const dictionary: Record<string, string> = {};
    for (const row of base) dictionary[row.key] = row.value;
    for (const row of requested) dictionary[row.key] = row.value;
    this.cache.set(locale, { at: Date.now(), dictionary });
    return dictionary;
  }

  async listLocales(): Promise<string[]> {
    const rows = await this.database
      .selectDistinct({ locale: schema.translations.locale })
      .from(schema.translations);
    const locales = rows.map((row) => row.locale);
    return locales.includes(DEFAULT_LOCALE)
      ? locales.sort()
      : [DEFAULT_LOCALE, ...locales].sort();
  }

  async upsert(locale: string, key: string, value: string) {
    const [row] = await this.database
      .insert(schema.translations)
      .values({ locale, key, value })
      .onConflictDoUpdate({
        target: [schema.translations.locale, schema.translations.key],
        set: { value, updatedAt: new Date() },
      })
      .returning();
    this.cache.delete(locale);
    return row;
  }

  private rowsFor(locale: string) {
    return this.database
      .select({
        key: schema.translations.key,
        value: schema.translations.value,
      })
      .from(schema.translations)
      .where(eq(schema.translations.locale, locale));
  }
}
