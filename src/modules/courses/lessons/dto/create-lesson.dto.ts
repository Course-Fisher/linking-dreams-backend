import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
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

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsIn(['video', 'article'])
  type?: 'video' | 'article';

  @IsOptional()
  @IsUrl({}, { message: 'videoUrl must be a valid URL' })
  @Transform(({ value }) => (value === '' ? undefined : value))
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
