import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateAnnouncementDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  sectionId?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  lessonId?: number;

  @IsOptional()
  @IsString()
  studentId?: string;

  @IsString()
  @MaxLength(255)
  title!: string;

  @IsString()
  content!: string;

  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;

  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  studentIds?: string[];
}
