import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import {
  DEFAULT_LOCALE,
  isSupportedLocale,
  normalizeLocale,
  SUPPORTED_LOCALES,
  type SupportedLocale,
} from './locales';

export { DEFAULT_LOCALE };

const CACHE_TTL_MS = 60_000;

@Injectable()
export class I18nService implements OnModuleInit {
  private readonly logger = new Logger(I18nService.name);

  private readonly cache = new Map<
    SupportedLocale,
    { at: number; dictionary: Record<string, string> }
  >();

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  async onModuleInit(): Promise<void> {
    await Promise.all(
      SUPPORTED_LOCALES.map((locale) =>
        this.getDictionary(locale).catch((error: unknown) => {
          this.logger.warn(
            `Could not preload "${locale}" translations: ${String(error)}`,
          );
        }),
      ),
    );
  }

  translateCached(locale: string, key: string): string | undefined {
    return (
      this.cache.get(normalizeLocale(locale))?.dictionary[key] ??
      this.cache.get(DEFAULT_LOCALE)?.dictionary[key]
    );
  }

  async preload(locale: string): Promise<void> {
    await this.getDictionary(locale);
  }

  async getDictionary(
    requestedLocale: string,
  ): Promise<Record<string, string>> {
    const locale = normalizeLocale(requestedLocale);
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

  listLocales(): readonly SupportedLocale[] {
    return SUPPORTED_LOCALES;
  }

  async upsert(locale: string, key: string, value: string) {
    if (!isSupportedLocale(locale)) {
      throw new BadRequestException(
        `Unsupported locale "${locale}". Supported: ${SUPPORTED_LOCALES.join(', ')}.`,
      );
    }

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
