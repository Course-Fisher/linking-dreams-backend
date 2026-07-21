import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

const MODULE_STATUSES = [
  'draft',
  'scheduled',
  'live',
  'completed',
  'cancelled',
] as const;

export class CreateCourseModuleDto {
  @IsString()
  @MaxLength(255)
  title!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  joinClassUrl?: string;

  @IsOptional()
  @IsString()
  recordedClassUrl?: string;

  @IsOptional()
  @IsDateString()
  startTime?: string;

  @IsOptional()
  @IsDateString()
  endTime?: string;

  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;

  @IsOptional()
  @IsIn(MODULE_STATUSES)
  status?: (typeof MODULE_STATUSES)[number];

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(0)
  price?: number;
}
