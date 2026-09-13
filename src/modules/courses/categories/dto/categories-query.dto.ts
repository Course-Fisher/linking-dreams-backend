import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional } from 'class-validator';

import { SearchQueryDto } from '@dto/pagination.dto';

export class CategoriesQueryDto extends SearchQueryDto {
  @IsOptional()
  @IsIn(['title', 'createdAt'])
  sortBy?: 'title' | 'createdAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  parentId?: number;
}
