import { IsDateString, IsEnum, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '@dto/pagination.dto';

export enum DaybookEntryType {
  SALE = 'sale',
  REFUND = 'refund',
  PAYOUT = 'payout',
}

export class FinanceRangeQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;

  @IsOptional()
  @IsString()
  instructorId?: string;
}

export class DaybookQueryDto extends FinanceRangeQueryDto {
  @IsOptional()
  @IsEnum(DaybookEntryType)
  type?: DaybookEntryType;
}
