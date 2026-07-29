import { IsObject, IsOptional, IsString } from 'class-validator';

import { ResourceScopeDto } from './resource-scope.dto';

export class CreateRoleDto {
  @IsString()
  name: string;

  @IsObject()
  permission: Record<string, string[]>;

  @IsOptional()
  @IsObject()
  scopes?: Record<string, ResourceScopeDto>;
}
