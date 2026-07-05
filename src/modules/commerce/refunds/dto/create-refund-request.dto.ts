import { IsInt, IsString, MinLength } from 'class-validator';

export class CreateRefundRequestDto {
  @IsInt()
  transactionId: number;

  @IsString()
  @MinLength(3)
  reason: string;
}
