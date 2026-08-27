import { notificationTypeEnum } from '@db/schema';

export const NOTIFICATION_TYPES = notificationTypeEnum.enumValues;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_CATEGORIES = [
  'review',
  'commerce',
  'content',
  'account',
] as const;

export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export const TYPES_BY_CATEGORY: Record<
  NotificationCategory,
  readonly NotificationType[]
> = {
  review: [
    'course_published',
    'course_unpublished',
    'course_rejected',
    'course_review_reply',
    'course_review_submitted',
    'course_price_split',
  ],
  commerce: [
    'enrollment',
    'transaction_initiated',
    'transaction_completed',
    'refund_requested',
    'refund_approved',
    'refund_rejected',
    'payout_released',
  ],
  content: [
    'announcement',
    'promotion',
    'review',
    'course_completed',
    'certificate_issued',
    'quiz_passed',
    'qa_question',
    'qa_answer',
    'student_checked_in',
    'module_published',
    'module_assignment',
    'module_assignment_submitted',
    'module_note',
    'module_resource',
    'module_announcement',
    'module_query',
    'offer_responded',
    'forum_thread',
    'forum_reply',
    'forum_reported',
    'forum_moderated',
    'class_reminder',
    'class_cancelled',
  ],
  account: ['welcome', 'instructor_application', 'instructor_approved'],
};

const TYPE_LABELS: Record<NotificationType, string> = {
  announcement: 'Announcement',
  review: 'Course review',
  enrollment: 'Enrollment',
  course_published: 'Course published',
  course_unpublished: 'Course unpublished',
  course_rejected: 'Course rejected',
  course_review_reply: 'Review thread reply',
  course_review_submitted: 'Review submitted',
  course_price_split: 'Price split updated',
  course_completed: 'Course completed',
  transaction_initiated: 'Payment started',
  transaction_completed: 'Payment completed',
  welcome: 'Welcome',
  instructor_application: 'Instructor application',
  instructor_approved: 'Instructor approved',
  certificate_issued: 'Certificate issued',
  quiz_passed: 'Quiz passed',
  qa_question: 'Q&A question',
  qa_answer: 'Q&A answer',
  refund_requested: 'Refund requested',
  refund_approved: 'Refund approved',
  refund_rejected: 'Refund rejected',
  payout_released: 'Payout released',
  student_checked_in: 'Student checked in',
  module_published: 'Module published',
  module_assignment: 'Assignment',
  module_assignment_submitted: 'Assignment submitted',
  module_note: 'Module note',
  module_resource: 'Module resource',
  module_announcement: 'Module announcement',
  module_query: 'Module query',
  offer_responded: 'Offer responded',
  forum_thread: 'Forum thread',
  forum_reply: 'Forum reply',
  forum_reported: 'Content reported',
  forum_moderated: 'Content moderated',
  class_reminder: 'Class starting soon',
  class_cancelled: 'Class cancelled',
  promotion: 'Promotion',
};

const CATEGORY_LABELS: Record<NotificationCategory, string> = {
  review: 'Course review',
  commerce: 'Payments',
  content: 'Content & activity',
  account: 'Account',
};

const ADMIN_ONLY_TYPES: readonly NotificationType[] = [
  'instructor_application',
];

const INSTRUCTOR_IRRELEVANT_TYPES: readonly NotificationType[] = [
  ...ADMIN_ONLY_TYPES,
  'transaction_initiated',
  'certificate_issued',
  'course_completed',
  'quiz_passed',
];

const STUDENT_IRRELEVANT_TYPES: readonly NotificationType[] = [
  ...ADMIN_ONLY_TYPES,
  'course_rejected',
  'course_review_reply',
  'instructor_approved',
  'student_checked_in',
  'module_assignment_submitted',
  'refund_approved',
  'refund_rejected',
  'forum_reported',
];

export type FilterPersona = 'admin' | 'instructor' | 'student';

function typesForPersona(persona: FilterPersona): NotificationType[] {
  const excluded =
    persona === 'admin'
      ? []
      : persona === 'instructor'
        ? INSTRUCTOR_IRRELEVANT_TYPES
        : STUDENT_IRRELEVANT_TYPES;

  return NOTIFICATION_TYPES.filter((type) => !excluded.includes(type));
}

export function buildFilterOptions(persona: FilterPersona) {
  const types = typesForPersona(persona);

  const categories = NOTIFICATION_CATEGORIES.filter((category) =>
    TYPES_BY_CATEGORY[category].some((type) => types.includes(type)),
  ).map((category) => ({
    value: category,
    label: CATEGORY_LABELS[category],
    types: TYPES_BY_CATEGORY[category].filter((type) => types.includes(type)),
  }));

  return {
    persona,
    categories,
    types: types.map((type) => ({ value: type, label: TYPE_LABELS[type] })),
  };
}

export function resolveTypeFilter(
  types?: NotificationType[],
  category?: NotificationCategory,
): NotificationType[] | undefined {
  if (!category) return types?.length ? types : undefined;

  const fromCategory = TYPES_BY_CATEGORY[category];
  if (!types?.length) return [...fromCategory];

  return types.filter((type) => fromCategory.includes(type));
}

export const SENDABLE_NOTIFICATION_TYPES: readonly NotificationType[] = [
  'announcement',
  'promotion',
  'module_announcement',
  'welcome',
  'review',
  'enrollment',
  'course_published',
  'course_unpublished',
  'certificate_issued',
  'class_reminder',
];

export function getSendableTypes() {
  return SENDABLE_NOTIFICATION_TYPES.map((type) => ({
    value: type,
    label: TYPE_LABELS[type],
  }));
}
