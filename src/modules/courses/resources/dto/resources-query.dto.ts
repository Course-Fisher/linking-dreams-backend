import { IsIn, IsInt, IsOptional } from 'class-validator';
import { Type } from 'class-transformer';
import { PaginationQueryDto } from '@dto/pagination.dto';

const RESOURCE_TYPES = [
  'text',
  'image',
  'video',
  'pdf',
  'link',
  'assignment',
] as const;

export class ResourcesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(RESOURCE_TYPES)
  type?: (typeof RESOURCE_TYPES)[number];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sectionId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  lessonId?: number;
}
