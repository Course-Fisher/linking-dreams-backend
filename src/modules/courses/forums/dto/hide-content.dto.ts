import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

export class HideContentDto {
  @IsBoolean()
  isHidden: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;
}
