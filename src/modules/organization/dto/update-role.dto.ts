import { Type } from 'class-transformer';
import { IsObject, IsOptional, ValidateNested } from 'class-validator';

import { ResourceScopeDto } from './resource-scope.dto';

export class UpdateRoleDto {
  @IsObject()
  permission: Record<string, string[]>;

  @IsOptional()
  @IsObject()
  @ValidateNested({ each: true })
  @Type(() => ResourceScopeDto)
  scopes?: Record<string, ResourceScopeDto>;
}
