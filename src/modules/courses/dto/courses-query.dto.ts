import {
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { SearchQueryDto } from '@dto/pagination.dto';

const toBoolean = ({ value }: { value: unknown }) =>
  value === 'false' ? false : value === 'true' ? true : value;

export class CoursesQueryDto extends SearchQueryDto {
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  isPublished?: boolean;

  @IsOptional()
  @IsIn(['draft', 'pending', 'reviewed', 'rejected'])
  status?: 'draft' | 'pending' | 'reviewed' | 'rejected';

  @IsOptional()
  @Type(() => Number)
  categoryId?: number;

  @IsOptional()
  @IsString()
  teacherId?: string;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  isFeatured?: boolean;

  @IsOptional()
  level?: 'beginner' | 'intermediate' | 'advanced';

  @IsOptional()
  type?: 'online' | 'offline' | 'private';

  @IsOptional()
  sortBy?: 'newest' | 'popular' | 'trending';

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
