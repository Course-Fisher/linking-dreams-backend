import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { SetUiPreferencesDto } from './dto/set-ui-preferences.dto';
import {
  ACCENTS,
  CONTENT_WIDTHS,
  DENSITIES,
  FONT_SCALES,
  RADII,
  UI_PREFERENCE_DEFAULTS,
} from './ui-preferences.constants';

type UiPreferences = typeof schema.uiPreferences.$inferSelect;

function coerce<T extends string>(
  value: string,
  allowed: readonly T[],
  fallback: T,
): T {
  return (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

@Injectable()
export class UiPreferencesService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  async get(userId: string) {
    const existing = await this.database.query.uiPreferences.findFirst({
      where: eq(schema.uiPreferences.userId, userId),
    });

    return existing
      ? this.sanitize(existing)
      : { ...UI_PREFERENCE_DEFAULTS, userId };
  }

  async update(userId: string, dto: SetUiPreferencesDto) {
    const [saved] = await this.database
      .insert(schema.uiPreferences)
      .values({ userId, ...dto })
      .onConflictDoUpdate({
        target: schema.uiPreferences.userId,
        set: { ...dto, updatedAt: new Date() },
      })
      .returning();

    return this.sanitize(saved);
  }

  async reset(userId: string) {
    await this.database
      .delete(schema.uiPreferences)
      .where(eq(schema.uiPreferences.userId, userId));

    return { ...UI_PREFERENCE_DEFAULTS, userId };
  }

  private sanitize(row: UiPreferences) {
    return {
      userId: row.userId,
      fontScale: coerce(
        row.fontScale,
        FONT_SCALES,
        UI_PREFERENCE_DEFAULTS.fontScale,
      ),
      density: coerce(row.density, DENSITIES, UI_PREFERENCE_DEFAULTS.density),
      radius: coerce(row.radius, RADII, UI_PREFERENCE_DEFAULTS.radius),
      accent: coerce(row.accent, ACCENTS, UI_PREFERENCE_DEFAULTS.accent),
      contentWidth: coerce(
        row.contentWidth,
        CONTENT_WIDTHS,
        UI_PREFERENCE_DEFAULTS.contentWidth,
      ),
      reducedMotion: row.reducedMotion,
    };
  }
}
