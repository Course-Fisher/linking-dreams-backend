import { notificationTargetEnum } from '@db/schema';
import type { NotificationType } from './notification-categories';

export const NOTIFICATION_TARGET_TYPES = notificationTargetEnum.enumValues;

export type NotificationTargetType = (typeof NOTIFICATION_TARGET_TYPES)[number];

export interface NotificationTarget {
  type: NotificationTargetType;
  id: number;
  courseId: number | null;
  tab: string | null;
  itemId: number | null;
}

const DEFAULT_TARGET: Record<NotificationType, NotificationTargetType | null> =
  {
    announcement: 'course',
    review: 'course',
    enrollment: 'course',
    course_published: 'course',
    course_unpublished: 'course',
    course_rejected: 'course',
    course_review_reply: 'course',
    course_review_submitted: 'course',
    course_price_split: 'course',
    course_completed: 'course',
    transaction_initiated: 'transaction',
    transaction_completed: 'course',
    transaction_rejected: 'transaction',
    welcome: 'profile',
    instructor_application: 'profile',
    instructor_approved: 'profile',
    certificate_issued: 'certificate',
    quiz_passed: 'course',
    qa_question: 'qa_question',
    qa_answer: 'qa_question',
    refund_requested: 'transaction',
    refund_approved: 'transaction',
    refund_rejected: 'transaction',
    student_checked_in: 'course',
    module_published: 'module',
    module_assignment: 'assignment',
    module_assignment_submitted: 'assignment',
    module_note: 'module',
    module_resource: 'module',
    module_announcement: 'module',
    module_query: 'module',
    payout_released: 'profile',
    offer_responded: 'module',
    forum_thread: 'forum_thread',
    forum_reply: 'forum_thread',
    forum_reported: 'forum_thread',
    forum_moderated: 'forum_thread',
    chat_message: 'chat',
    class_reminder: 'course',
    class_cancelled: 'module',
    promotion: null,
    class_started: 'module',
    class_rescheduled: 'course',
    assignment_graded: 'module',
  };

interface TargetSource {
  type: NotificationType;
  relatedId: number | null;
  targetType: NotificationTargetType | null;
  targetCourseId: number | null;
  targetTab?: string | null;
  targetItemId?: number | null;
}

export function resolveTarget(
  notification: TargetSource,
): NotificationTarget | null {
  if (notification.relatedId === null) return null;

  const type = notification.targetType ?? DEFAULT_TARGET[notification.type];
  if (!type) return null;

  return {
    type,
    id: notification.relatedId,
    courseId:
      notification.targetCourseId ??
      (type === 'course' ? notification.relatedId : null),
    tab: notification.targetTab ?? null,
    itemId: notification.targetItemId ?? null,
  };
}

export function buildDeepLink(
  target: NotificationTarget | null,
): string | null {
  if (!target) return null;

  const params = new URLSearchParams();
  if (target.type !== 'course' && target.courseId) {
    params.set('courseId', String(target.courseId));
  }
  if (target.tab) params.set('tab', target.tab);
  if (target.itemId !== null) params.set('itemId', String(target.itemId));
  const query = params.toString();
  const path = `coursefisher://${target.type}/${target.id}`;
  return query ? `${path}?${query}` : path;
}
