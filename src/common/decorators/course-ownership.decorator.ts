import { SetMetadata } from '@nestjs/common';

export const OWNERSHIP_CHECK_KEY = 'ownershipCheck';

export interface OwnershipCheckMeta {
  paramName: string;
  kind: 'course' | 'section';
}

export const RequireCourseOwnership = (paramName = 'id') =>
  SetMetadata<string, OwnershipCheckMeta>(OWNERSHIP_CHECK_KEY, {
    paramName,
    kind: 'course',
  });

export const RequireSectionOwnership = (paramName = 'sectionId') =>
  SetMetadata<string, OwnershipCheckMeta>(OWNERSHIP_CHECK_KEY, {
    paramName,
    kind: 'section',
  });
