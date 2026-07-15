import { IsIn, IsOptional, IsString } from 'class-validator';

import { PaginationQueryDto } from '@dto/pagination.dto';

export class ProfilesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['pending', 'approved', 'rejected'])
  status?: 'pending' | 'approved' | 'rejected';

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsIn(['createdAt', 'verifiedAt', 'status'])
  sortBy?: 'createdAt' | 'verifiedAt' | 'status';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';
}
