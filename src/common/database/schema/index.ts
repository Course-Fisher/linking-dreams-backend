import * as auth from './auth';
import * as course from './course';
import * as instructorProfile from './instructor-profile';
import * as banner from './banner';

export * from './auth';
export * from './course';
export * from './instructor-profile';
export * from './banner';

export const schema = { ...auth, ...course, ...instructorProfile, ...banner };

export type Schema = typeof schema;
