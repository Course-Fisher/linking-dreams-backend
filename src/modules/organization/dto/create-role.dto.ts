import { Type } from 'class-transformer';
import {
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

import { ResourceScopeDto } from './resource-scope.dto';

export class CreateRoleDto {
  @IsString()
  name: string;

  @IsObject()
  permission: Record<string, string[]>;

  @IsOptional()
  @IsObject()
  @ValidateNested({ each: true })
  @Type(() => ResourceScopeDto)
  scopes?: Record<string, ResourceScopeDto>;
}
