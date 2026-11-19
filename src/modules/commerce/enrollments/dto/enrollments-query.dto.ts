import { IsOptional, IsInt, IsEnum, IsString } from 'class-validator';
import { Type } from 'class-transformer';
import { PaginationQueryDto } from '@dto/pagination.dto';

export enum EnrollmentStatusFilter {
  ACTIVE = 'active',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  REFUNDED = 'refunded',
}

export enum EnrollmentSortBy {
  ENROLLED_AT = 'enrolledAt',
  COMPLETED_AT = 'completedAt',
  PRICE_PAID = 'pricePaid',
  STATUS = 'status',
  CRN = 'crn',
}

export enum TrialFilter {
  ONLY = 'only',
  EXCLUDE = 'exclude',
}

export enum SortOrder {
  ASC = 'asc',
  DESC = 'desc',
}

export class EnrollmentsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  id?: number;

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

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  categoryId?: number;

  @IsOptional()
  @IsString()
  instructorId?: string;

  @IsOptional()
  @IsEnum(TrialFilter)
  trial?: TrialFilter;

  @IsOptional()
  @IsEnum(EnrollmentSortBy)
  sortBy?: EnrollmentSortBy;

  @IsOptional()
  @IsEnum(SortOrder)
  sortOrder?: SortOrder;
}
