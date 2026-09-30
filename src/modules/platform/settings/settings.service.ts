import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { UpdateSettingsDto } from './dto/update-settings.dto';

type AppSettings = typeof schema.appSettings.$inferSelect;

const SETTINGS_PUBLIC_KEYS = [
  'siteName',
  'siteDescription',
  'logoUrl',
  'faviconUrl',
  'socialLinks',
  'seoTitle',
  'seoDescription',
  'maintenanceMode',
  'maintenanceMessage',
  'supportEmail',
  'contactPhone',
  'supportWhatsapp',
  'contactAddress',
  'contactHours',
  'mapUrl',
  'termsUrl',
  'privacyUrl',
] as const;

const SETTINGS_CONTACT_KEYS = [
  'supportEmail',
  'contactPhone',
  'supportWhatsapp',
  'contactAddress',
  'contactHours',
  'mapUrl',
  'socialLinks',
] as const;

export type PublicSettings = Pick<
  AppSettings,
  (typeof SETTINGS_PUBLIC_KEYS)[number]
>;

export type ContactInfo = Pick<
  AppSettings,
  (typeof SETTINGS_CONTACT_KEYS)[number]
>;

export interface LegalDocument {
  content: string | null;
  url: string | null;
  updatedAt: Date | null;
}

function project<K extends keyof AppSettings>(
  settings: AppSettings,
  keys: readonly K[],
): Pick<AppSettings, K> {
  return Object.fromEntries(keys.map((key) => [key, settings[key]])) as Pick<
    AppSettings,
    K
  >;
}

@Injectable()
export class SettingsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  async get() {
    const existing = await this.database.query.appSettings.findFirst();
    if (existing) return existing;

    const [created] = await this.database
      .insert(schema.appSettings)
      .values({})
      .returning();
    return created;
  }

  async getPublic(): Promise<PublicSettings> {
    return project(await this.get(), SETTINGS_PUBLIC_KEYS);
  }

  async getContact(): Promise<ContactInfo> {
    return project(await this.get(), SETTINGS_CONTACT_KEYS);
  }

  async getTerms(): Promise<LegalDocument> {
    const settings = await this.get();
    return {
      content: settings.termsContent,
      url: settings.termsUrl,
      updatedAt: settings.termsContentUpdatedAt,
    };
  }

  async getPrivacy(): Promise<LegalDocument> {
    const settings = await this.get();
    return {
      content: settings.privacyContent,
      url: settings.privacyUrl,
      updatedAt: settings.privacyContentUpdatedAt,
    };
  }

  async getPaymentQr() {
    const settings = await this.get();
    return { paymentQrImageUrl: settings.paymentQrImageUrl };
  }

  async update(updateSettingsDto: UpdateSettingsDto) {
    const current = await this.get();

    const changes: Partial<typeof schema.appSettings.$inferInsert> = {
      ...updateSettingsDto,
    };
    if (
      updateSettingsDto.termsContent !== undefined &&
      updateSettingsDto.termsContent !== current.termsContent
    ) {
      changes.termsContentUpdatedAt = new Date();
    }
    if (
      updateSettingsDto.privacyContent !== undefined &&
      updateSettingsDto.privacyContent !== current.privacyContent
    ) {
      changes.privacyContentUpdatedAt = new Date();
    }

    const [updated] = await this.database
      .update(schema.appSettings)
      .set(changes)
      .where(eq(schema.appSettings.id, current.id))
      .returning();

    return updated;
  }
}
