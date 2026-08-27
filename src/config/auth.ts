import { createAccessControl } from 'better-auth/plugins/access';
import { defaultStatements } from 'better-auth/plugins/organization/access';

export const PLATFORM_ORG_SLUG = 'platform';
export const PLATFORM_ORG_NAME = 'Platform';

export const statement = {
  ...defaultStatements,
  dashboard: ['read', 'update'],
  courses: ['create', 'read', 'update', 'delete'],
  enrollments: ['create', 'read', 'update', 'delete'],
  categories: ['create', 'read', 'update', 'delete'],
  banners: ['create', 'read', 'update', 'delete'],
  advertisements: ['create', 'read', 'update', 'delete'],
  faqs: ['create', 'read', 'update', 'delete'],
  announcements: ['create', 'read', 'update', 'delete'],
  transactions: ['create', 'read', 'update', 'delete'],
  instructors: ['create', 'read', 'update', 'delete', 'manage_account'],
  students: ['create', 'read', 'update', 'delete', 'manage_account'],
  reviews: ['create', 'read', 'update', 'delete'],
  forums: ['create', 'read', 'update', 'delete'],
  organization: ['read', 'manage', 'manage_account', 'update', 'delete'],
  notifications: ['create', 'read', 'update', 'delete'],
  coupons: ['create', 'read', 'update', 'delete'],
  refunds: ['read', 'update'],
  finance: ['read', 'update'],
  finance_daybook: ['read', 'update'],
  finance_ledger: ['read', 'update'],
  activity: ['read'],
  settings: ['read', 'update'],
  ac: ['create', 'read', 'update', 'delete'],
  module_offers: ['create', 'read', 'update', 'delete'],
} as const;

const ORG_ADMIN_GRANTS = {
  member: ['create', 'update', 'delete'],
  invitation: ['create', 'cancel'],
  team: ['create', 'update', 'delete'],
} as const;

export const ac = createAccessControl(statement);

export const ownerRole = ac.newRole({
  ...ORG_ADMIN_GRANTS,
  dashboard: ['read', 'update'],
  courses: ['create', 'read', 'update', 'delete'],
  enrollments: ['create', 'read', 'update', 'delete'],
  categories: ['create', 'read', 'update', 'delete'],
  banners: ['create', 'read', 'update', 'delete'],
  advertisements: ['create', 'read', 'update', 'delete'],
  faqs: ['create', 'read', 'update', 'delete'],
  announcements: ['create', 'read', 'update', 'delete'],
  transactions: ['create', 'read', 'update', 'delete'],
  instructors: ['create', 'read', 'update', 'delete', 'manage_account'],
  students: ['create', 'read', 'update', 'delete', 'manage_account'],
  reviews: ['create', 'read', 'update', 'delete'],
  forums: ['create', 'read', 'update', 'delete'],
  organization: ['read', 'manage', 'manage_account', 'update', 'delete'],
  notifications: ['create', 'read', 'update', 'delete'],
  coupons: ['create', 'read', 'update', 'delete'],
  refunds: ['read', 'update'],
  finance: ['read', 'update'],
  finance_daybook: ['read', 'update'],
  finance_ledger: ['read', 'update'],
  activity: ['read'],
  settings: ['read', 'update'],
  ac: ['create', 'read', 'update', 'delete'],
  module_offers: ['create', 'read', 'update', 'delete'],
});

export const instructorOwnerRole = ac.newRole({
  ...ORG_ADMIN_GRANTS,
  dashboard: ['read'],
  courses: ['create', 'read', 'update', 'delete'],
  categories: ['create', 'read'],
  students: ['read'],
  enrollments: ['read', 'update'],
  transactions: ['read', 'update'],
  reviews: ['read', 'update', 'delete'],
  announcements: ['create', 'read', 'update', 'delete'],
  forums: ['create', 'read', 'update', 'delete'],
  banners: ['read'],
  faqs: ['read'],
  organization: ['read', 'manage', 'update'],
  notifications: ['create', 'update', 'delete'],
  coupons: ['read'],
  refunds: ['read', 'update'],
  finance: ['read'],
  ac: ['read'],
});

export const memberRole = ac.newRole({
  dashboard: ['read'],
  courses: ['read'],
  enrollments: ['read'],
  categories: ['read'],
  banners: ['read'],
  advertisements: ['read'],
  faqs: ['read'],
  announcements: ['read'],
  transactions: ['read'],
  students: ['read'],
  reviews: ['read'],
  forums: ['read'],
  organization: ['read'],
  coupons: ['read'],
  refunds: ['read'],
  finance: ['read'],
  ac: ['read'],
});
