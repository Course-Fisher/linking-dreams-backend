import { forumThreadTypeEnum } from '@db/schema';

export const FORUM_THREAD_TYPES = forumThreadTypeEnum.enumValues;
export type ForumThreadType = (typeof FORUM_THREAD_TYPES)[number];

export const FORUM_THREAD_SORTS = ['latest', 'top', 'unanswered'] as const;
export type ForumThreadSort = (typeof FORUM_THREAD_SORTS)[number];

export const FORUM_REPORT_REASONS = [
  'spam',
  'abuse',
  'off_topic',
  'other',
] as const;
export type ForumReportReason = (typeof FORUM_REPORT_REASONS)[number];

export const FORUM_MAX_POST_DEPTH = 2;
