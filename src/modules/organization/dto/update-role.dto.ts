import { IsObject, IsOptional } from 'class-validator';

import { ResourceScopeDto } from './resource-scope.dto';

export class UpdateRoleDto {
  @IsObject()
  permission: Record<string, string[]>;

  @IsOptional()
  @IsObject()
  scopes?: Record<string, ResourceScopeDto>;
}
