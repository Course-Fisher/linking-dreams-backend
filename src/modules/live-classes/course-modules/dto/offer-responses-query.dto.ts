import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional } from 'class-validator';

import { PaginationQueryDto } from '@dto/pagination.dto';

export class OfferResponsesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  courseId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  moduleId?: number;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;
}
