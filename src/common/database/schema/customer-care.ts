import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';

export const customerCareChannel = pgEnum('customer_care_channel', [
  'phone',
  'email',
  'whatsapp',
  'viber',
  'messenger',
  'telegram',
  'other',
]);

export const customerCareContacts = pgTable(
  'customer_care_contacts',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    label: varchar({ length: 100 }).notNull(),
    channel: customerCareChannel().notNull(),
    value: varchar({ length: 255 }).notNull(),
    description: text(),
    availableHours: varchar('available_hours', { length: 255 }),
    order: integer('order').default(0).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('idx_customer_care_contacts_active_order').on(t.isActive, t.order),
  ],
);
