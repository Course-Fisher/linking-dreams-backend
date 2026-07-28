import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

export class ResourceScopeDto {
  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Type(() => Number)
  categoryIds?: number[];

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Type(() => Number)
  courseIds?: number[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  instructorIds?: string[];
}

export class UpdateMemberProfileDto {
  @IsOptional()
  @IsString()
  designation?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  lineManagerId?: string | null;

  @IsOptional()
  @IsString()
  role?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested({ each: true })
  @Type(() => ResourceScopeDto)
  scopes?: Record<string, ResourceScopeDto>;
}
