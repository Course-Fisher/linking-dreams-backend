import { IsOptional, IsEnum } from 'class-validator';
import { PaginationQueryDto } from '../../../../common/dto/pagination.dto';

export enum TransactionStatusFilter {
  PENDING = 'pending',
  COMPLETED = 'completed',
  FAILED = 'failed',
  REFUNDED = 'refunded',
}

export class TransactionsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(TransactionStatusFilter)
  status?: TransactionStatusFilter;
}
