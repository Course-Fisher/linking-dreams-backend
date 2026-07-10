import { IsEnum, IsInt, IsOptional } from 'class-validator';

export class InitiatePaymentDto {
  @IsInt()
  transactionId: number;

  @IsOptional()
  @IsEnum(['web', 'app'])
  platform?: 'web' | 'app';
}
