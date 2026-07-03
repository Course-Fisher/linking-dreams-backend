import {
  IsOptional,
  IsBoolean,
  IsNumber,
  IsEnum,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { SearchQueryDto } from '../../../../common/dto/pagination.dto';

export class CoursesQueryDto extends SearchQueryDto {
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isPublished?: boolean;

  @IsOptional()
  @IsEnum(['draft', 'pending', 'reviewed'])
  status?: 'draft' | 'pending' | 'reviewed';

  @IsOptional()
  @Type(() => Number)
  categoryId?: number;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isFeatured?: boolean;

  @IsOptional()
  level?: 'beginner' | 'intermediate' | 'advanced';

  @IsOptional()
  type?: 'online' | 'offline' | 'private';

  @IsOptional()
  sortBy?: 'newest' | 'popular' | 'trending';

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
