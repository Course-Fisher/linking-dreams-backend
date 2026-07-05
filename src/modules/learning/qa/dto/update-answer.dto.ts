import { IsBoolean, IsOptional, IsString, MinLength } from 'class-validator';

export class UpdateAnswerDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  body?: string;

  @IsOptional()
  @IsBoolean()
  isAccepted?: boolean;
}
