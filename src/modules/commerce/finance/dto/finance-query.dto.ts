import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsIn,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '@dto/pagination.dto';

export enum DaybookEntryType {
  SALE = 'sale',
  REFUND = 'refund',
  PAYOUT = 'payout',
  ADJUSTMENT = 'adjustment',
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

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  courseId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  settlementId?: number;
}

export class ReleasePaymentDto {
  @IsOptional()
  @IsString()
  invoiceImage?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount?: number;
}

export class SettlementsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;
}

export class FinanceDateRangeDto {
  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;
}

export class CreateAdjustmentDto {
  @IsString()
  instructorId!: string;

  @IsIn(['credit', 'debit'])
  direction!: 'credit' | 'debit';

  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  amount!: number;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  note!: string;
}
