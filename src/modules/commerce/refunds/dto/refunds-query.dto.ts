import { IsIn, IsInt, IsOptional } from 'class-validator';
import { Type } from 'class-transformer';

import { PaginationQueryDto } from '@dto/pagination.dto';

export class RefundsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  id?: number;

  @IsOptional()
  @IsIn(['pending', 'approved', 'rejected'])
  status?: 'pending' | 'approved' | 'rejected';
}
