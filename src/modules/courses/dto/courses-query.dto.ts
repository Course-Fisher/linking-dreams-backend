import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { SearchQueryDto } from '@dto/pagination.dto';
import { COURSE_TYPES, type CourseType } from './create-course.dto';
import {
  COURSE_RUN_STATUSES,
  type CourseRunStatus,
} from '../course-run-status';

const toBoolean = ({ value }: { value: unknown }) =>
  value === 'false' ? false : value === 'true' ? true : value;

export class CoursesQueryDto extends SearchQueryDto {
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  isPublished?: boolean;

  @IsOptional()
  @IsIn(COURSE_RUN_STATUSES)
  runStatus?: CourseRunStatus;

  @IsOptional()
  @IsIn(['draft', 'pending', 'reviewed', 'rejected'])
  status?: 'draft' | 'pending' | 'reviewed' | 'rejected';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  categoryId?: number;

  @IsOptional()
  @IsString()
  teacherId?: string;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  isFeatured?: boolean;

  @IsOptional()
  @IsIn(['beginner', 'intermediate', 'advanced'])
  level?: 'beginner' | 'intermediate' | 'advanced';

  @IsOptional()
  @IsIn(COURSE_TYPES)
  type?: CourseType;

  @IsOptional()
  sortBy?: 'newest' | 'popular' | 'trending' | 'top_rated';

  @IsOptional()
  @IsIn(['title', 'price', 'createdAt', 'status'])
  sortField?: 'title' | 'price' | 'createdAt' | 'status';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(5)
  minRating?: number;
}
