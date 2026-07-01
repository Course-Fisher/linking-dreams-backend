import * as auth from './auth';
import * as course from './course';
import * as instructorProfile from './instructor-profile';
import * as banner from './banner';
import * as organization from './organization';
import * as certificate from './certificate';
import * as quiz from './quiz';
import * as qa from './qa';
import * as attendance from './attendance';
import * as payment from './payment';

export * from './auth';
export * from './course';
export * from './instructor-profile';
export * from './banner';
export * from './organization';
export * from './certificate';
export * from './quiz';
export * from './qa';
export * from './attendance';
export * from './payment';

export const schema = {
  ...auth,
  ...course,
  ...instructorProfile,
  ...banner,
  ...organization,
  ...certificate,
  ...quiz,
  ...qa,
  ...attendance,
  ...payment,
};

export type Schema = typeof schema;
