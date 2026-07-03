import * as auth from './auth';
import * as course from './course';
import * as courseReview from './course-review';
import * as instructorProfile from './instructor-profile';
import * as banner from './banner';
import * as organization from './organization';
import * as certificate from './certificate';
import * as quiz from './quiz';
import * as qa from './qa';
import * as attendance from './attendance';
import * as payment from './payment';
import * as settlement from './settlement';
import * as settings from './settings';
import * as notificationPreference from './notification-preference';
import * as learningContent from './learning-content';

export * from './auth';
export * from './course';
export * from './course-review';
export * from './instructor-profile';
export * from './banner';
export * from './organization';
export * from './certificate';
export * from './quiz';
export * from './qa';
export * from './attendance';
export * from './payment';
export * from './settlement';
export * from './settings';
export * from './notification-preference';
export * from './learning-content';

export const schema = {
  ...auth,
  ...course,
  ...courseReview,
  ...instructorProfile,
  ...banner,
  ...organization,
  ...certificate,
  ...quiz,
  ...qa,
  ...attendance,
  ...payment,
  ...settlement,
  ...settings,
  ...notificationPreference,
  ...learningContent,
};

export type Schema = typeof schema;
