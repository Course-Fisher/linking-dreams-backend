import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
} from 'class-validator';

export class CreateLessonDto {
  @IsString()
  @MaxLength(255)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  slug?: string;

  @IsString()
  description!: string;

  @IsEnum(['video', 'article'])
  type!: 'video' | 'article';

  @IsOptional()
  @IsUrl()
  videoUrl?: string | null;

  @IsOptional()
  @IsNumber()
  videoDuration?: number | null;

  @IsOptional()
  @IsString()
  content?: string | null;
  @IsOptional()
  @IsBoolean()
  isFreePreview?: boolean;

  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;
}
