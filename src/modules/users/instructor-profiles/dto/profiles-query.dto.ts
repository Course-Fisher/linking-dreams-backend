import { IsIn, IsOptional } from 'class-validator';

import { PaginationQueryDto } from '@dto/pagination.dto';

export class ProfilesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['pending', 'approved', 'rejected'])
  status?: 'pending' | 'approved' | 'rejected';
}
