import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateResourceDto {
  @IsString()
  @MaxLength(255)
  title!: string;

  @IsString()
  url!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isFree?: boolean;
}
