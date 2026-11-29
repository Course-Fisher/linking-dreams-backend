import { type SQL, sql } from 'drizzle-orm';

import { schema } from '@db/schema';

export const COURSE_RUN_STATUSES = ['upcoming', 'live', 'completed'] as const;
export type CourseRunStatus = (typeof COURSE_RUN_STATUSES)[number];

export function courseRunStatusCondition(status: CourseRunStatus): SQL {
  const { startTime, endTime } = schema.courses;
  if (status === 'completed') return sql`${endTime} < now()`;
  if (status === 'upcoming') {
    return sql`(${startTime} IS NULL OR ${startTime} > now()) AND (${endTime} IS NULL OR ${endTime} >= now())`;
  }
  return sql`${startTime} <= now() AND (${endTime} IS NULL OR ${endTime} >= now())`;
}
