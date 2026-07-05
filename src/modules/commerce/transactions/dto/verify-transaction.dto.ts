import { IsEnum, IsOptional, IsString } from 'class-validator';

export class VerifyTransactionDto {
  @IsEnum(['completed', 'failed'])
  status: 'completed' | 'failed';

  @IsOptional()
  @IsString()
  adminRemarks?: string;
}
