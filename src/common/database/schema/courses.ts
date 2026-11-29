import { relations } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  time,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';
import { user } from './auth';

export const lessonTypeEnum = pgEnum('lesson_type', ['video', 'article']);

export const courseLevelEnum = pgEnum('course_level', [
  'beginner',
  'intermediate',
  'advanced',
]);

export const courseTypeEnum = pgEnum('course_type', [
  'online',
  'offline',
  'private',
  'blended',
  'video',
  'physical',
]);

export const courseDurationUnitEnum = pgEnum('course_duration_unit', [
  'days',
  'weeks',
  'months',
  'hours',
]);

export const courseStatusEnum = pgEnum('course_status', [
  'draft',
  'pending',
  'reviewed',
  'rejected',
]);

export const resourceScopeEnum = pgEnum('resource_scope', [
  'course',
  'section',
  'lesson',
  'student',
]);

export const contentScopeEnum = pgEnum('content_scope', [
  'course',
  'section',
  'lesson',
  'student',
]);

export const resourceTypeEnum = pgEnum('resource_type', [
  'text',
  'image',
  'video',
  'pdf',
  'link',
  'assignment',
]);

export const courseLabelEnum = pgEnum('course_label', [
  'best_seller',
  'hot_new',
  'value_for_money',
  'none',
]);

export const showcaseRailKeyEnum = pgEnum('showcase_rail_key', [
  'recommended',
  'featured',
  'popular',
  'top_rated',
  'trending',
  'related',
]);

export const categories = pgTable(
  'categories',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    slug: varchar({ length: 255 }).notNull().unique(),
    title: varchar({ length: 255 }).notNull(),
    description: text(),
    thumbnail: text(),
    parentId: integer('parent_id').references(
      (): AnyPgColumn => categories.id,
      { onDelete: 'cascade' },
    ),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [index('idx_categories_parent').on(t.parentId)],
);

export const courses = pgTable(
  'courses',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    slug: varchar({ length: 255 }).notNull().unique(),
    title: varchar({ length: 255 }).notNull(),
    subtitle: text(),
    description: text().notNull(),
    thumbnail: text(),

    whatYouWillLearn: text('what_you_will_learn'),
    requirements: text('requirements'),

    isFree: boolean('is_free').default(false).notNull(),
    isPublished: boolean('is_published').default(false).notNull(),
    enrollmentOpen: boolean('enrollment_open').default(true).notNull(),
    status: courseStatusEnum('status').notNull().default('draft'),
    splitPercentage: numeric('split_percentage', { precision: 5, scale: 2 }),

    price: numeric({ precision: 10, scale: 2 }),
    discountedPrice: numeric('discounted_price', { precision: 10, scale: 2 }),

    categoryId: integer('category_id').references(() => categories.id, {
      onDelete: 'set null',
    }),
    isFeatured: boolean('is_featured').default(false).notNull(),
    isValueForMoney: boolean('is_value_for_money').default(false).notNull(),
    labelOverride: courseLabelEnum('label_override'),
    totalSeats: integer('total_seats'),
    isHiddenFromApp: boolean('is_hidden_from_app').default(false).notNull(),
    includes: jsonb('includes').$type<string[]>().default([]),
    level: courseLevelEnum('level').notNull().default('beginner'),
    type: courseTypeEnum('type').notNull().default('online'),

    promotionalVideo: text('promotional_video'),

    language: varchar({ length: 50 }).default('English'),
    captions: jsonb('captions').default([]),
    discountStartsAt: timestamp('discount_starts_at'),
    discountEndsAt: timestamp('discount_ends_at'),
    hasCertificate: boolean('has_certificate').default(false).notNull(),

    startTime: timestamp('start_time', { withTimezone: true }),
    endTime: timestamp('end_time', { withTimezone: true }),
    startHour: time('start_hour'),
    endHour: time('end_hour'),
    defaultLocation: text('default_location'),
    defaultReportingTime: text('default_reporting_time'),

    durationValue: integer('duration_value'),
    durationUnit: courseDurationUnitEnum('duration_unit'),

    teacherId: text('teacher_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),

    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('idx_courses_teacher').on(t.teacherId),
    index('idx_courses_category').on(t.categoryId),
  ],
);

export const sections = pgTable(
  'sections',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    slug: varchar({ length: 255 }).notNull(),
    title: varchar({ length: 255 }).notNull(),
    description: text(),
    order: integer('order').notNull().default(0),

    isFree: boolean('is_free').default(false).notNull(),
    isPublished: boolean('is_published').default(false).notNull(),

    price: numeric({ precision: 10, scale: 2 }),

    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),

    createdBy: text('created_by'),
    isAdminCreated: boolean('is_admin_created').default(false).notNull(),
  },
  (t) => [uniqueIndex('uq_section_slug_course').on(t.courseId, t.slug)],
);

export const lessons = pgTable(
  'lessons',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    sectionId: integer('section_id')
      .notNull()
      .references(() => sections.id, { onDelete: 'cascade' }),
    slug: varchar({ length: 255 }).notNull(),
    title: varchar({ length: 255 }).notNull(),
    description: text(),
    type: lessonTypeEnum('type').notNull().default('video'),

    videoUrl: text('video_url'),
    videoDuration: integer('video_duration'),
    content: text(),

    order: integer('order').notNull().default(0),
    isFreePreview: boolean('is_free_preview').default(false).notNull(),
    isPublished: boolean('is_published').default(false).notNull(),

    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),

    createdBy: text('created_by'),
    isAdminCreated: boolean('is_admin_created').default(false).notNull(),
  },
  (t) => [uniqueIndex('uq_lesson_slug_section').on(t.sectionId, t.slug)],
);

export const reviews = pgTable(
  'reviews',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),

    rating: integer().notNull(),
    comment: text(),
    isPublished: boolean('is_published').default(true).notNull(),

    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    uniqueIndex('uq_review_student_course').on(t.studentId, t.courseId),
    index('idx_reviews_course').on(t.courseId),
  ],
);

export const wishlists = pgTable(
  'wishlists',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('uq_wishlist_user_course').on(t.userId, t.courseId)],
);

export const studentCategoryPreferences = pgTable(
  'student_category_preferences',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    categoryId: integer('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('uq_student_preference_student_category').on(
      t.studentId,
      t.categoryId,
    ),
  ],
);

export const showcaseRails = pgTable(
  'showcase_rails',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    key: showcaseRailKeyEnum('key').notNull(),
    categoryId: integer('category_id').references(() => categories.id, {
      onDelete: 'cascade',
    }),
    title: varchar({ length: 255 }).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    uniqueIndex('uq_showcase_rail_key_category').on(t.key, t.categoryId),
    index('idx_showcase_rails_category').on(t.categoryId),
  ],
);

export const showcaseRailCourses = pgTable(
  'showcase_rail_courses',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    railId: integer('rail_id')
      .notNull()
      .references(() => showcaseRails.id, { onDelete: 'cascade' }),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    position: integer().notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('uq_showcase_rail_course').on(t.railId, t.courseId),
    index('idx_showcase_rail_courses_rail').on(t.railId),
  ],
);

export const showcaseRailsRelations = relations(
  showcaseRails,
  ({ one, many }) => ({
    category: one(categories, {
      fields: [showcaseRails.categoryId],
      references: [categories.id],
    }),
    courses: many(showcaseRailCourses),
  }),
);

export const showcaseRailCoursesRelations = relations(
  showcaseRailCourses,
  ({ one }) => ({
    rail: one(showcaseRails, {
      fields: [showcaseRailCourses.railId],
      references: [showcaseRails.id],
    }),
    course: one(courses, {
      fields: [showcaseRailCourses.courseId],
      references: [courses.id],
    }),
  }),
);

export const courseResources = pgTable(
  'course_resources',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    sectionId: integer('section_id').references(() => sections.id, {
      onDelete: 'cascade',
    }),
    lessonId: integer('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    studentId: text('student_id').references(() => user.id, {
      onDelete: 'cascade',
    }),
    scope: resourceScopeEnum('scope').notNull().default('lesson'),
    type: resourceTypeEnum('type').notNull().default('link'),
    title: varchar({ length: 255 }).notNull(),
    url: text(),
    description: text(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}),
    order: integer().notNull().default(0),
    isFree: boolean('is_free').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('idx_course_resources_course').on(t.courseId),
    index('idx_course_resources_section').on(t.sectionId),
    index('idx_course_resources_lesson').on(t.lessonId),
    index('idx_course_resources_student').on(t.studentId),
  ],
);

export const announcements = pgTable(
  'announcements',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    sectionId: integer('section_id').references(() => sections.id, {
      onDelete: 'cascade',
    }),
    lessonId: integer('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    studentId: text('student_id').references(() => user.id, {
      onDelete: 'cascade',
    }),
    scope: contentScopeEnum('scope').notNull().default('lesson'),
    title: varchar({ length: 255 }).notNull(),
    content: text().notNull(),
    url: text(),
    isPublished: boolean('is_published').default(false).notNull(),
    publishedAt: timestamp('published_at'),
    expiresAt: timestamp('expires_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('idx_announcements_course').on(t.courseId),
    index('idx_announcements_section').on(t.sectionId),
    index('idx_announcements_lesson').on(t.lessonId),
    index('idx_announcements_student').on(t.studentId),
  ],
);

export const assignments = pgTable(
  'assignments',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    lessonId: integer('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    sectionId: integer('section_id')
      .notNull()
      .references(() => sections.id, { onDelete: 'cascade' }),
    title: varchar({ length: 255 }).notNull(),
    description: text(),
    dueAt: timestamp('due_at'),
    maxScore: integer('max_score'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}),
    order: integer().notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('idx_assignments_lesson').on(t.lessonId),
    index('idx_assignments_course').on(t.courseId),
    index('idx_assignments_section').on(t.sectionId),
  ],
);

export const assignmentRecipients = pgTable(
  'assignment_recipients',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    assignmentId: integer('assignment_id')
      .notNull()
      .references(() => assignments.id, { onDelete: 'cascade' }),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('uq_assignment_recipient_assignment_student').on(
      t.assignmentId,
      t.studentId,
    ),
    index('idx_assignment_recipients_student').on(t.studentId),
  ],
);

export const resourceRecipients = pgTable(
  'resource_recipients',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    resourceId: integer('resource_id')
      .notNull()
      .references(() => courseResources.id, { onDelete: 'cascade' }),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('uq_resource_recipient_resource_student').on(
      t.resourceId,
      t.studentId,
    ),
    index('idx_resource_recipients_student').on(t.studentId),
  ],
);

export const announcementRecipients = pgTable(
  'announcement_recipients',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    announcementId: integer('announcement_id')
      .notNull()
      .references(() => announcements.id, { onDelete: 'cascade' }),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('uq_announcement_recipient_announcement_student').on(
      t.announcementId,
      t.studentId,
    ),
    index('idx_announcement_recipients_student').on(t.studentId),
  ],
);

export const coursesRelations = relations(courses, ({ one, many }) => ({
  teacher: one(user, {
    fields: [courses.teacherId],
    references: [user.id],
  }),
  category: one(categories, {
    fields: [courses.categoryId],
    references: [categories.id],
  }),
  sections: many(sections),
  reviews: many(reviews),
  resources: many(courseResources),
}));

export const categoriesRelations = relations(categories, ({ one, many }) => ({
  courses: many(courses),
  parent: one(categories, {
    fields: [categories.parentId],
    references: [categories.id],
    relationName: 'categoryHierarchy',
  }),
  subcategories: many(categories, { relationName: 'categoryHierarchy' }),
}));

export const sectionsRelations = relations(sections, ({ one, many }) => ({
  course: one(courses, {
    fields: [sections.courseId],
    references: [courses.id],
  }),
  lessons: many(lessons),
}));

export const lessonsRelations = relations(lessons, ({ one }) => ({
  section: one(sections, {
    fields: [lessons.sectionId],
    references: [sections.id],
  }),
}));

export const reviewsRelations = relations(reviews, ({ one }) => ({
  student: one(user, {
    fields: [reviews.studentId],
    references: [user.id],
  }),
  course: one(courses, {
    fields: [reviews.courseId],
    references: [courses.id],
  }),
}));

export const wishlistsRelations = relations(wishlists, ({ one }) => ({
  user: one(user, {
    fields: [wishlists.userId],
    references: [user.id],
  }),
  course: one(courses, {
    fields: [wishlists.courseId],
    references: [courses.id],
  }),
}));

export const courseResourcesRelations = relations(
  courseResources,
  ({ one, many }) => ({
    course: one(courses, {
      fields: [courseResources.courseId],
      references: [courses.id],
    }),
    recipients: many(resourceRecipients),
  }),
);

export const resourceRecipientsRelations = relations(
  resourceRecipients,
  ({ one }) => ({
    resource: one(courseResources, {
      fields: [resourceRecipients.resourceId],
      references: [courseResources.id],
    }),
    student: one(user, {
      fields: [resourceRecipients.studentId],
      references: [user.id],
    }),
  }),
);

export const studentCategoryPreferencesRelations = relations(
  studentCategoryPreferences,
  ({ one }) => ({
    student: one(user, {
      fields: [studentCategoryPreferences.studentId],
      references: [user.id],
    }),
    category: one(categories, {
      fields: [studentCategoryPreferences.categoryId],
      references: [categories.id],
    }),
  }),
);

export const announcementsRelations = relations(
  announcements,
  ({ one, many }) => ({
    course: one(courses, {
      fields: [announcements.courseId],
      references: [courses.id],
    }),
    section: one(sections, {
      fields: [announcements.sectionId],
      references: [sections.id],
    }),
    recipients: many(announcementRecipients),
  }),
);

export const announcementRecipientsRelations = relations(
  announcementRecipients,
  ({ one }) => ({
    announcement: one(announcements, {
      fields: [announcementRecipients.announcementId],
      references: [announcements.id],
    }),
    student: one(user, {
      fields: [announcementRecipients.studentId],
      references: [user.id],
    }),
  }),
);

export const assignmentsRelations = relations(assignments, ({ one, many }) => ({
  lesson: one(lessons, {
    fields: [assignments.lessonId],
    references: [lessons.id],
  }),
  course: one(courses, {
    fields: [assignments.courseId],
    references: [courses.id],
  }),
  section: one(sections, {
    fields: [assignments.sectionId],
    references: [sections.id],
  }),
  recipients: many(assignmentRecipients),
}));

export const assignmentRecipientsRelations = relations(
  assignmentRecipients,
  ({ one }) => ({
    assignment: one(assignments, {
      fields: [assignmentRecipients.assignmentId],
      references: [assignments.id],
    }),
    student: one(user, {
      fields: [assignmentRecipients.studentId],
      references: [user.id],
    }),
  }),
);
