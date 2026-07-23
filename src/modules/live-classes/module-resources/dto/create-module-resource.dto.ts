import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { ResourceFileDto } from '@modules/courses/resources/dto/create-resource.dto';

const RESOURCE_TYPES = ['text', 'image', 'video', 'pdf', 'link'] as const;

export class CreateModuleResourceDto {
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
  @IsObject()
  metadata?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  studentIds?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ResourceFileDto)
  files?: ResourceFileDto[];
}
