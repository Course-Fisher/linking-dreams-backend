import { IsBoolean, IsDateString, IsOptional } from 'class-validator';
import { Type } from 'class-transformer';

import { SearchQueryDto } from '@dto/pagination.dto';

export class CouponsQueryDto extends SearchQueryDto {
  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  isActive?: boolean;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;
}
