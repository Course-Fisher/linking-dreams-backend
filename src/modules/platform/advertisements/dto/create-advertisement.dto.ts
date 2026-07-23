import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateAdvertisementDto {
  @IsString()
  title!: string;

  @IsString()
  type!: string;

  @IsString()
  placement!: string;

  @IsString()
  @IsOptional()
  screen?: string;

  @IsInt()
  @IsOptional()
  @Type(() => Number)
  courseId?: number;

  @IsString()
  @IsOptional()
  imageUrl?: string;

  @IsString()
  @IsOptional()
  linkUrl?: string;

  @IsObject()
  @IsOptional()
  metadata?: Record<string, unknown>;

  @IsInt()
  @IsOptional()
  @Type(() => Number)
  order?: number;

  @IsBoolean()
  @IsOptional()
  isPublished?: boolean;
}
