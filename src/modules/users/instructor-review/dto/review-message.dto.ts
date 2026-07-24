import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class ReviewMessageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  message: string;

  @IsOptional()
  @IsIn(['profile', 'kyc'])
  scope?: 'profile' | 'kyc';
}

export class ResubmitDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  message?: string;
}
