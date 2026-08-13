import { IsOptional, IsString } from 'class-validator';

export class UpdateTransactionDto {
  @IsOptional()
  @IsString()
  billImage?: string;

  @IsOptional()
  @IsString()
  billImagePublicId?: string;

  @IsOptional()
  @IsString()
  systemImage?: string;

  @IsOptional()
  @IsString()
  systemImagePublicId?: string;

  @IsOptional()
  @IsString()
  invoiceImage?: string;

  @IsOptional()
  @IsString()
  invoiceImagePublicId?: string;
}
