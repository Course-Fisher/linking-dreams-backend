import { SetMetadata } from '@nestjs/common';

export const REQUIRE_PERMISSION_KEY = 'requirePermission';

export interface RequirePermissionMeta {
  permissions: Record<string, string[]>;
}

export const RequirePermission = (permissions: Record<string, string[]>) =>
  SetMetadata<string, RequirePermissionMeta>(REQUIRE_PERMISSION_KEY, {
    permissions,
  });
