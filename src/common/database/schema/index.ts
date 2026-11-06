import * as auth from './auth';
import * as courses from './courses';
import * as commerce from './commerce';
import * as learning from './learning';
import * as platform from './platform';
import * as courseReview from './course-review';
import * as instructorProfile from './instructor-profile';
import * as banner from './banner';
import * as advertisement from './advertisement';
import * as faq from './faq';
import * as customerCare from './customer-care';
import * as certificate from './certificate';
import * as quiz from './quiz';
import * as qa from './qa';
import * as forum from './forum';
import * as courseChat from './course-chat';
import * as attendance from './attendance';
import * as payment from './payment';
import * as settlement from './settlement';
import * as ledger from './ledger';
import * as settings from './settings';
import * as notificationPreference from './notification-preference';
import * as uiPreference from './ui-preference';
import * as learningContent from './learning-content';
import * as courseModules from './course-modules';
import * as activityLog from './activity-log';
import * as instructorReview from './instructor-review';
import * as translation from './translation';

export * from './auth';
export * from './activity-log';
export * from './instructor-review';
export * from './translation';
export * from './courses';
export * from './commerce';
export * from './learning';
export * from './platform';
export * from './course-review';
export * from './instructor-profile';
export * from './banner';
export * from './advertisement';
export * from './faq';
export * from './customer-care';
export * from './certificate';
export * from './quiz';
export * from './qa';
export * from './forum';
export * from './course-chat';
export * from './attendance';
export * from './payment';
export * from './settlement';
export * from './ledger';
export * from './settings';
export * from './notification-preference';
export * from './ui-preference';
export * from './learning-content';
export * from './course-modules';

export const schema = {
  ...auth,
  ...courses,
  ...commerce,
  ...learning,
  ...platform,
  ...courseReview,
  ...instructorProfile,
  ...banner,
  ...advertisement,
  ...faq,
  ...customerCare,
  ...certificate,
  ...quiz,
  ...qa,
  ...forum,
  ...courseChat,
  ...attendance,
  ...payment,
  ...settlement,
  ...ledger,
  ...settings,
  ...notificationPreference,
  ...uiPreference,
  ...learningContent,
  ...courseModules,
  ...activityLog,
  ...instructorReview,
  ...translation,
};

export type Schema = typeof schema;
