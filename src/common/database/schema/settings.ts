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
    .default('Coursefisher'),
  siteDescription: text('site_description'),
  supportEmail: varchar('support_email', { length: 255 }),
  contactPhone: varchar('contact_phone', { length: 50 }),
  supportWhatsapp: varchar('support_whatsapp', { length: 50 }),

  contactAddress: text('contact_address'),
  contactHours: varchar('contact_hours', { length: 255 }),
  mapUrl: text('map_url'),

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
  termsContent: text('terms_content'),
  privacyContent: text('privacy_content'),
  termsContentUpdatedAt: timestamp('terms_content_updated_at'),
  privacyContentUpdatedAt: timestamp('privacy_content_updated_at'),

  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});
