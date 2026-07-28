import { relations } from 'drizzle-orm';
import {
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { categories, courses } from './courses';

export const organization = pgTable('organization', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  logo: text('logo'),
  metadata: text('metadata'),
  kind: text('kind').default('instructor').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const member = pgTable(
  'member',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: text('role').default('member').notNull(),
    designation: text('designation'),
    department: text('department'),
    lineManagerId: text('line_manager_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('member_organizationId_idx').on(table.organizationId),
    index('member_userId_idx').on(table.userId),
    foreignKey({
      columns: [table.lineManagerId],
      foreignColumns: [table.id],
      name: 'member_line_manager_fk',
    }).onDelete('set null'),
  ],
);

export const invitation = pgTable(
  'invitation',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    role: text('role').notNull(),
    status: text('status').default('pending').notNull(),
    expiresAt: timestamp('expires_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    inviterId: text('inviter_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    designation: text('designation'),
    department: text('department'),
    lineManagerId: text('line_manager_id'),
    scopes: text('scopes'),
  },
  (table) => [
    index('invitation_organizationId_idx').on(table.organizationId),
    index('invitation_email_idx').on(table.email),
  ],
);

export const memberScope = pgTable(
  'member_scope',
  {
    id: text('id').primaryKey(),
    memberId: text('member_id')
      .notNull()
      .references(() => member.id, { onDelete: 'cascade' }),
    resource: text('resource').notNull(),
    scopeType: text('scope_type').notNull(),
    categoryId: integer('category_id').references(() => categories.id, {
      onDelete: 'cascade',
    }),
    courseId: integer('course_id').references(() => courses.id, {
      onDelete: 'cascade',
    }),
    instructorId: text('instructor_id').references(() => user.id, {
      onDelete: 'cascade',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('memberScope_memberId_idx').on(table.memberId),
    uniqueIndex('uq_member_scope_category').on(
      table.memberId,
      table.resource,
      table.categoryId,
    ),
    uniqueIndex('uq_member_scope_course').on(
      table.memberId,
      table.resource,
      table.courseId,
    ),
    uniqueIndex('uq_member_scope_instructor').on(
      table.memberId,
      table.resource,
      table.instructorId,
    ),
  ],
);

export const organizationRole = pgTable(
  'organization_role',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    role: text('role').notNull(),
    permission: text('permission').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').$onUpdate(() => new Date()),
  },
  (table) => [
    index('organizationRole_organizationId_idx').on(table.organizationId),
    index('organizationRole_role_idx').on(table.role),
  ],
);

export const organizationRelations = relations(organization, ({ many }) => ({
  members: many(member),
  invitations: many(invitation),
  roles: many(organizationRole),
}));

export const memberRelations = relations(member, ({ one, many }) => ({
  organization: one(organization, {
    fields: [member.organizationId],
    references: [organization.id],
  }),
  user: one(user, {
    fields: [member.userId],
    references: [user.id],
  }),
  lineManager: one(member, {
    fields: [member.lineManagerId],
    references: [member.id],
    relationName: 'member_line_manager',
  }),
  scopes: many(memberScope),
}));

export const memberScopeRelations = relations(memberScope, ({ one }) => ({
  member: one(member, {
    fields: [memberScope.memberId],
    references: [member.id],
  }),
  category: one(categories, {
    fields: [memberScope.categoryId],
    references: [categories.id],
  }),
  course: one(courses, {
    fields: [memberScope.courseId],
    references: [courses.id],
  }),
  instructor: one(user, {
    fields: [memberScope.instructorId],
    references: [user.id],
  }),
}));

export const invitationRelations = relations(invitation, ({ one }) => ({
  organization: one(organization, {
    fields: [invitation.organizationId],
    references: [organization.id],
  }),
  inviter: one(user, {
    fields: [invitation.inviterId],
    references: [user.id],
  }),
}));

export const organizationRoleRelations = relations(
  organizationRole,
  ({ one }) => ({
    organization: one(organization, {
      fields: [organizationRole.organizationId],
      references: [organization.id],
    }),
  }),
);
