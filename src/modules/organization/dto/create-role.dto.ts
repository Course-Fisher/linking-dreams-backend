import { Type } from 'class-transformer';
import {
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

import { RoleScopeDto } from './role-scope.dto';

export class CreateRoleDto {
  @IsString()
  name: string;

  @IsObject()
  permission: Record<string, string[]>;

  @IsOptional()
  @ValidateNested()
  @Type(() => RoleScopeDto)
  scope?: RoleScopeDto;
}
