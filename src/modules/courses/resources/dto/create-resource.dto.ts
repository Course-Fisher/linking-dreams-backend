import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

const RESOURCE_TYPES = [
  'text',
  'image',
  'video',
  'pdf',
  'link',
  'assignment',
] as const;

export class ResourceFileDto {
  @IsString()
  url!: string;

  @IsOptional()
  @IsString()
  cloudinaryPublicId?: string;
}

export class CreateResourceDto {
  @IsString()
  @MaxLength(255)
  title!: string;

  @IsOptional()
  @IsIn(RESOURCE_TYPES)
  type?: (typeof RESOURCE_TYPES)[number];

  @IsOptional()
  @IsString()
  url?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isFree?: boolean;

  @IsOptional()
  @IsInt()
  sectionId?: number;

  @IsOptional()
  @IsInt()
  lessonId?: number;

  @IsOptional()
  @IsString()
  studentId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  studentIds?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ResourceFileDto)
  files?: ResourceFileDto[];
}
