import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreatePaymentProofDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  phoneNumber: string;
}
