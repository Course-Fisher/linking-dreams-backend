import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateCourseDto {
  @IsString()
  @MaxLength(255)
  title!: string;

  @IsString()
  @IsOptional()
  @MaxLength(255)
  subtitle?: string | null;

  @IsString()
  description!: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  whatYouWillLearn?: string[];

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  requirements?: string[];

  @IsOptional()
  thumbnail?: string | null;

  @IsBoolean()
  isFree!: boolean;

  @IsBoolean()
  isPublished!: boolean;

  @IsNumber()
  @IsOptional()
  @Min(0)
  @Type(() => Number)
  price?: number | null;

  @IsNumber()
  @IsOptional()
  @Min(0)
  @Type(() => Number)
  discountedPrice?: number | null;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  categoryId?: number | null;

  @IsBoolean()
  @IsOptional()
  isFeatured?: boolean;

  @IsString()
  @IsOptional()
  level?: 'beginner' | 'intermediate' | 'advanced';

  @IsString()
  @IsOptional()
  type?: 'online' | 'offline' | 'private';

  @IsString()
  @IsOptional()
  promotionalVideo?: string | null;
}
