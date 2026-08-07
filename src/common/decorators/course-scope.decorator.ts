import { SetMetadata } from '@nestjs/common';

export const SCOPE_CHECK_KEY = 'courseScopeCheck';

export interface ScopeCheckMeta {
  paramName: string;
  kind: 'course' | 'section' | 'lesson';
  onDenied: 'notFound' | 'forbidden';
}

export const RequireCourseScope = (
  paramName = 'id',
  onDenied: ScopeCheckMeta['onDenied'] = 'notFound',
) =>
  SetMetadata<string, ScopeCheckMeta>(SCOPE_CHECK_KEY, {
    paramName,
    kind: 'course',
    onDenied,
  });

export const RequireSectionScope = (
  paramName = 'sectionId',
  onDenied: ScopeCheckMeta['onDenied'] = 'notFound',
) =>
  SetMetadata<string, ScopeCheckMeta>(SCOPE_CHECK_KEY, {
    paramName,
    kind: 'section',
    onDenied,
  });

export const RequireLessonScope = (
  paramName = 'lessonId',
  onDenied: ScopeCheckMeta['onDenied'] = 'notFound',
) =>
  SetMetadata<string, ScopeCheckMeta>(SCOPE_CHECK_KEY, {
    paramName,
    kind: 'lesson',
    onDenied,
  });
