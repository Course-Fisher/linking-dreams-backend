import { IsIn, IsOptional, IsString } from 'class-validator';

export class UpdateTransactionDto {
  @IsOptional()
  @IsString()
  billImage?: string;

  @IsOptional()
  @IsString()
  systemImage?: string;

  @IsOptional()
  @IsString()
  invoiceImage?: string;

  @IsOptional()
  @IsString()
  @IsIn(['pending', 'completed', 'failed', 'refunded'])
  status?: string;

  @IsOptional()
  @IsString()
  adminRemarks?: string | null;
}
