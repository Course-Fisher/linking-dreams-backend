import { IsOptional, IsEnum } from 'class-validator';

import { PaginationQueryDto } from '../../../../common/dto/pagination.dto';

export class ProfilesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(['pending', 'approved', 'rejected'])
  status?: 'pending' | 'approved' | 'rejected';
}
