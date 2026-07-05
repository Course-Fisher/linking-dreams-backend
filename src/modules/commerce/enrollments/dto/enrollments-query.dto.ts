import { IsOptional, IsInt, IsEnum, IsString } from 'class-validator';
import { Type } from 'class-transformer';
import { PaginationQueryDto } from '../../../../common/dto/pagination.dto';

export enum EnrollmentStatusFilter {
  ACTIVE = 'active',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  REFUNDED = 'refunded',
}

export class EnrollmentsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  studentId?: string;

  @IsOptional()
  @IsEnum(EnrollmentStatusFilter)
  status?: EnrollmentStatusFilter;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  courseId?: number;
}
