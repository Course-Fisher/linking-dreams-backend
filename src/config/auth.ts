import { createAccessControl } from 'better-auth/plugins/access';

export const PLATFORM_ORG_SLUG = 'platform';
export const PLATFORM_ORG_NAME = 'Platform';

const statement = {
  courses: ['create', 'read', 'update', 'delete'],
  categories: ['create', 'read', 'update', 'delete'],
  banners: ['create', 'read', 'update', 'delete'],
  announcements: ['create', 'read', 'update', 'delete'],
  transactions: ['create', 'read', 'update', 'delete'],
  instructors: ['create', 'read', 'update', 'delete'],
  students: ['create', 'read', 'update', 'delete'],
  reviews: ['create', 'read', 'update', 'delete'],
  organization: ['read', 'manage'],
} as const;

export const ac = createAccessControl(statement);

export const ownerRole = ac.newRole({
  courses: ['create', 'read', 'update', 'delete'],
  categories: ['create', 'read', 'update', 'delete'],
  banners: ['create', 'read', 'update', 'delete'],
  announcements: ['create', 'read', 'update', 'delete'],
  transactions: ['create', 'read', 'update', 'delete'],
  instructors: ['create', 'read', 'update', 'delete'],
  students: ['create', 'read', 'update', 'delete'],
  reviews: ['create', 'read', 'update', 'delete'],
  organization: ['read', 'manage'],
});

export const memberRole = ac.newRole({
  courses: ['read'],
  categories: ['read'],
  banners: ['read'],
  announcements: ['read'],
  transactions: ['read'],
  instructors: ['read'],
  students: ['read'],
  reviews: ['read'],
  organization: ['read'],
});
