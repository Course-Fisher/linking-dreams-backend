import { IsInt, IsOptional, Min } from 'class-validator';
import { Type } from 'class-transformer';

import { SearchQueryDto } from '@dto/pagination.dto';

export class CourseStudentsQueryDto extends SearchQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  sectionId?: number;
}
