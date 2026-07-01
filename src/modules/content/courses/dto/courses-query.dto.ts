import { IsOptional, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';
import { SearchQueryDto } from '../../../../common/dto/pagination.dto';

export class CoursesQueryDto extends SearchQueryDto {
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isPublished?: boolean;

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
}
