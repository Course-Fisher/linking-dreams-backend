import { IsIn, IsInt, IsOptional, Min } from 'class-validator';
import { Type } from 'class-transformer';

import { PaginationQueryDto } from '@dto/pagination.dto';

const CLASS_STATUSES = [
  'all',
  'draft',
  'scheduled',
  'live',
  'completed',
  'cancelled',
  'upcoming',
] as const;

export class InstructorClassesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(CLASS_STATUSES)
  status?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  courseId?: number;
}
