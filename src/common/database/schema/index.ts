import * as auth from './auth';
import * as course from './course';
import * as instructorProfile from './instructor-profile';
import * as banner from './banner';
import * as organization from './organization';

export * from './auth';
export * from './course';
export * from './instructor-profile';
export * from './banner';
export * from './organization';

export const schema = {
  ...auth,
  ...course,
  ...instructorProfile,
  ...banner,
  ...organization,
};

export type Schema = typeof schema;
