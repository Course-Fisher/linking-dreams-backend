import { IsIn, IsOptional } from 'class-validator';

import { SearchQueryDto } from '@dto/pagination.dto';

export class StudentsQueryDto extends SearchQueryDto {
  @IsOptional()
  @IsIn(['name', 'email', 'createdAt'])
  sortBy?: 'name' | 'email' | 'createdAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';
}
