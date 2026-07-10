import { IsInt, IsOptional, Min } from 'class-validator';
import { Type } from 'class-transformer';

import { PaginationQueryDto } from '@dto/pagination.dto';

export class QuestionsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  sectionId?: number;
}
