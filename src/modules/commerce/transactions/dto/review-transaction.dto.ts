import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateIf,
} from 'class-validator';

export class ReviewTransactionDto {
  @IsIn(['approve', 'reject'])
  action: 'approve' | 'reject';

  @ValidateIf((dto: ReviewTransactionDto) => dto.action === 'reject')
  @IsNotEmpty({ message: 'reason is required when rejecting a transaction' })
  @IsString()
  reason?: string;

  @IsOptional()
  @IsString()
  invoiceImage?: string;

  @IsOptional()
  @IsString()
  invoiceImagePublicId?: string;
}
