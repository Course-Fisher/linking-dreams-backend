import { IsString, MinLength } from 'class-validator';

export class RefundProofDto {
  @IsString()
  @MinLength(1)
  proofImage: string;
}
