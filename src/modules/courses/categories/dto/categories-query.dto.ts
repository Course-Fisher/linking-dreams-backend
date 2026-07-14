import { IsIn, IsOptional } from 'class-validator';

import { SearchQueryDto } from '@dto/pagination.dto';

export class CategoriesQueryDto extends SearchQueryDto {
  @IsOptional()
  @IsIn(['title', 'createdAt'])
  sortBy?: 'title' | 'createdAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';
}
