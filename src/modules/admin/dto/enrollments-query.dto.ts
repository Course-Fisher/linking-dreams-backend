import { IsOptional, IsString, IsIn } from 'class-validator';

import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class EnrollmentsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  @IsIn(['active', 'completed', 'cancelled', 'refunded'])
  status?: 'active' | 'completed' | 'cancelled' | 'refunded';
}
