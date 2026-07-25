import { IsOptional, IsEnum, IsInt, IsString } from 'class-validator';
import { Type } from 'class-transformer';
import { PaginationQueryDto } from '@dto/pagination.dto';

export enum TransactionStatusFilter {
  PENDING = 'pending',
  COMPLETED = 'completed',
  FAILED = 'failed',
  REFUNDED = 'refunded',
}

export enum TransactionPurchaseType {
  FULL = 'full',
  PARTIAL = 'partial',
}

export enum TransactionSortBy {
  CREATED_AT = 'createdAt',
  AMOUNT = 'amount',
  STATUS = 'status',
}

export enum SortOrder {
  ASC = 'asc',
  DESC = 'desc',
}

export class TransactionsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  id?: number;

  @IsOptional()
  @IsEnum(TransactionStatusFilter)
  status?: TransactionStatusFilter;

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
  @IsEnum(TransactionPurchaseType)
  purchaseType?: TransactionPurchaseType;

  @IsOptional()
  @IsEnum(TransactionSortBy)
  sortBy?: TransactionSortBy;

  @IsOptional()
  @IsEnum(SortOrder)
  sortOrder?: SortOrder;
}
