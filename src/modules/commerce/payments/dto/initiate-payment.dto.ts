import { IsInt } from 'class-validator';

export class InitiatePaymentDto {
  @IsInt()
  transactionId: number;
}
