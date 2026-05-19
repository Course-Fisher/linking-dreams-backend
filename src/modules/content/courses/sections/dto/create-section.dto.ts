import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateSectionDto {
  @IsString()
  @MaxLength(255)
  title!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;
}
