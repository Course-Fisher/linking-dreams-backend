import { IsIn, IsInt, IsOptional } from 'class-validator';

export class InitiatePaymentDto {
  @IsInt()
  transactionId: number;

  @IsOptional()
  @IsIn(['web', 'app'])
  platform?: 'web' | 'app';
}
