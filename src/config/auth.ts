import { createAccessControl } from 'better-auth/plugins/access';

export const PLATFORM_ORG_SLUG = 'platform';
export const PLATFORM_ORG_NAME = 'Platform';

const statement = {
  courses: ['create', 'read', 'update', 'delete'],
  categories: ['create', 'read', 'update', 'delete'],
  banners: ['create', 'read', 'update', 'delete'],
  advertisements: ['create', 'read', 'update', 'delete'],
  faqs: ['create', 'read', 'update', 'delete'],
  announcements: ['create', 'read', 'update', 'delete'],
  transactions: ['create', 'read', 'update', 'delete'],
  instructors: ['create', 'read', 'update', 'delete'],
  students: ['create', 'read', 'update', 'delete'],
  reviews: ['create', 'read', 'update', 'delete'],
  organization: ['read', 'manage'],
  notifications: ['create', 'update', 'delete'],
  coupons: ['create', 'read', 'update', 'delete'],
  refunds: ['read', 'update'],
  finance: ['read', 'update'],
  settings: ['read', 'update'],
  ac: ['create', 'read', 'update', 'delete'],
} as const;

export const ac = createAccessControl(statement);

export const ownerRole = ac.newRole({
  courses: ['create', 'read', 'update', 'delete'],
  categories: ['create', 'read', 'update', 'delete'],
  banners: ['create', 'read', 'update', 'delete'],
  advertisements: ['create', 'read', 'update', 'delete'],
  faqs: ['create', 'read', 'update', 'delete'],
  announcements: ['create', 'read', 'update', 'delete'],
  transactions: ['create', 'read', 'update', 'delete'],
  instructors: ['create', 'read', 'update', 'delete'],
  students: ['create', 'read', 'update', 'delete'],
  reviews: ['create', 'read', 'update', 'delete'],
  organization: ['read', 'manage'],
  notifications: ['create', 'update', 'delete'],
  coupons: ['create', 'read', 'update', 'delete'],
  refunds: ['read', 'update'],
  finance: ['read', 'update'],
  settings: ['read', 'update'],
  ac: ['create', 'read', 'update', 'delete'],
});

export const instructorOwnerRole = ac.newRole({
  courses: ['create', 'read', 'update', 'delete'],
  categories: ['create', 'read'],
  students: ['read'],
  transactions: ['read', 'update'],
  reviews: ['read', 'update', 'delete'],
  announcements: ['create', 'read', 'update', 'delete'],
  banners: ['read'],
  advertisements: ['read'],
  faqs: ['read'],
  organization: ['read', 'manage'],
  notifications: ['create', 'update', 'delete'],
  coupons: ['read'],
  refunds: ['read', 'update'],
  finance: ['read'],
  ac: ['create', 'read', 'update', 'delete'],
});

export const memberRole = ac.newRole({
  courses: ['read'],
  categories: ['read'],
  banners: ['read'],
  advertisements: ['read'],
  faqs: ['read'],
  announcements: ['read'],
  transactions: ['read'],
  students: ['read'],
  reviews: ['read'],
  organization: ['read'],
  coupons: ['read'],
  refunds: ['read'],
  finance: ['read'],
  ac: ['read'],
});
