import { IsString, MaxLength, MinLength } from 'class-validator';

export class UpsertTranslationDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  value: string;
}
