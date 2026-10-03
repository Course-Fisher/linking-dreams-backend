import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import { schema } from '@db/schema';
import {
  MAX_REQUESTED_MODULES,
  MIN_SCAFFOLD_MODULES,
} from '../course-scaffold';

export const COURSE_TYPES = schema.courseTypeEnum.enumValues;
export type CourseType = (typeof COURSE_TYPES)[number];

export const COURSE_DURATION_UNITS = schema.courseDurationUnitEnum.enumValues;
export type CourseDurationUnit = (typeof COURSE_DURATION_UNITS)[number];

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

  @IsBoolean()
  @IsOptional()
  isValueForMoney?: boolean;

  @IsIn(['best_seller', 'hot_new', 'value_for_money', 'none'])
  @IsOptional()
  labelOverride?: 'best_seller' | 'hot_new' | 'value_for_money' | 'none' | null;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  totalSeats?: number | null;

  @IsBoolean()
  @IsOptional()
  isHiddenFromApp?: boolean;

  @IsString({ each: true })
  @IsOptional()
  includes?: string[];

  @IsString()
  @IsOptional()
  level?: 'beginner' | 'intermediate' | 'advanced';

  @IsIn(COURSE_TYPES)
  @IsOptional()
  type?: CourseType;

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

  @IsBoolean()
  @IsOptional()
  enrollmentOpen?: boolean;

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
  @MaxLength(255)
  defaultLocation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  defaultReportingTime?: string;

  @IsOptional()
  @IsString()
  startHour?: string;

  @IsOptional()
  @IsString()
  endHour?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  durationValue?: number | null;

  @IsOptional()
  @IsIn(COURSE_DURATION_UNITS)
  durationUnit?: CourseDurationUnit | null;

  @IsOptional()
  @IsInt()
  @Min(MIN_SCAFFOLD_MODULES)
  @Max(MAX_REQUESTED_MODULES)
  @Type(() => Number)
  moduleCount?: number;
}
