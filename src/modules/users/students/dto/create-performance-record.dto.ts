import {
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

const PERFORMANCE_CATEGORIES = [
  'presentation',
  'participation',
  'overall',
] as const;

export class CreatePerformanceRecordDto {
  @IsInt()
  courseId!: number;

  @IsIn(PERFORMANCE_CATEGORIES)
  category!: (typeof PERFORMANCE_CATEGORIES)[number];

  @IsString()
  @MaxLength(255)
  title!: string;

  @IsOptional()
  @IsNumber()
  score?: number;

  @IsOptional()
  @IsNumber()
  maxScore?: number;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
