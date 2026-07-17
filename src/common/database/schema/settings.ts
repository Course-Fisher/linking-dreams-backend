import {
  boolean,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';

export interface SocialLinks {
  facebook?: string;
  twitter?: string;
  instagram?: string;
  linkedin?: string;
  youtube?: string;
}

export const appSettings = pgTable('app_settings', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),

  siteName: varchar('site_name', { length: 255 })
    .notNull()
    .default('Linking Dreams'),
  siteDescription: text('site_description'),
  supportEmail: varchar('support_email', { length: 255 }),
  contactPhone: varchar('contact_phone', { length: 50 }),

  logoUrl: text('logo_url'),
  faviconUrl: text('favicon_url'),

  paymentQrImageUrl: text('payment_qr_image_url'),

  socialLinks: jsonb('social_links').$type<SocialLinks>(),

  maintenanceMode: boolean('maintenance_mode').default(false).notNull(),
  maintenanceMessage: text('maintenance_message'),

  seoTitle: varchar('seo_title', { length: 255 }),
  seoDescription: text('seo_description'),

  termsUrl: text('terms_url'),
  privacyUrl: text('privacy_url'),

  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});
