import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import {
  MAX_REQUESTED_MODULES,
  MIN_SCAFFOLD_MODULES,
} from '../course-scaffold';

export class CreateCourseDto {
  @IsString()
  @MaxLength(255)
  title!: string;

  @IsString()
  @IsOptional()
  @MaxLength(255)
  subtitle?: string | null;

  @IsString()
  description!: string;

  @IsString()
  @IsOptional()
  whatYouWillLearn?: string;

  @IsString()
  @IsOptional()
  requirements?: string;

  @IsOptional()
  thumbnail?: string | null;

  @IsBoolean()
  isFree!: boolean;

  @IsBoolean()
  isPublished!: boolean;

  @IsNumber()
  @IsOptional()
  @Min(0)
  @Type(() => Number)
  price?: number | null;

  @IsNumber()
  @IsOptional()
  @Min(0)
  @Type(() => Number)
  discountedPrice?: number | null;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  categoryId?: number | null;

  @IsBoolean()
  @IsOptional()
  isFeatured?: boolean;

  @IsString()
  @IsOptional()
  level?: 'beginner' | 'intermediate' | 'advanced';

  @IsString()
  @IsOptional()
  type?: 'online' | 'offline' | 'private';

  @IsString()
  @IsOptional()
  promotionalVideo?: string | null;

  @IsString()
  @IsOptional()
  language?: string;

  @IsOptional()
  captions?: string[];

  @IsString()
  @IsOptional()
  discountStartsAt?: string | null;

  @IsString()
  @IsOptional()
  discountEndsAt?: string | null;

  @IsBoolean()
  @IsOptional()
  hasCertificate?: boolean;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => value || undefined)
  @IsDateString()
  startTime?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => value || undefined)
  @IsDateString()
  endTime?: string;

  @IsOptional()
  @IsString()
  startHour?: string;

  @IsOptional()
  @IsString()
  endHour?: string;

  @IsOptional()
  @IsInt()
  @Min(MIN_SCAFFOLD_MODULES)
  @Max(MAX_REQUESTED_MODULES)
  @Type(() => Number)
  moduleCount?: number;
}
