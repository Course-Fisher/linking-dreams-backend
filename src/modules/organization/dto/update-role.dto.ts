import { Type } from 'class-transformer';
import { IsObject, IsOptional, ValidateNested } from 'class-validator';

import { RoleScopeDto } from './role-scope.dto';

export class UpdateRoleDto {
  @IsObject()
  permission: Record<string, string[]>;

  @IsOptional()
  @ValidateNested()
  @Type(() => RoleScopeDto)
  scope?: RoleScopeDto;
}
