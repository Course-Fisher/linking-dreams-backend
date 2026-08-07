import { SetMetadata } from '@nestjs/common';

export const AUDIT_ACTION_KEY = 'auditAction';

export type AuditTable =
  | 'courses'
  | 'sections'
  | 'lessons'
  | 'categories'
  | 'enrollments'
  | 'transactions'
  | 'coupons'
  | 'refundRequests'
  | 'reviews'
  | 'announcements'
  | 'member'
  | 'organizationRole'
  | 'organization'
  | 'appSettings'
  | 'banners'
  | 'advertisements'
  | 'faqs'
  | 'instructorProfiles';

export interface AuditActionMeta {
  resource: string;
  action: string;
  table?: AuditTable;
  idParam?: string;
  courseFrom?: string;
  security?: boolean;
}

export const AuditAction = (meta: AuditActionMeta) =>
  SetMetadata<string, AuditActionMeta>(AUDIT_ACTION_KEY, meta);
