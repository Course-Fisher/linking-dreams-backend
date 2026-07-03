import { IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../../../../common/dto/pagination.dto';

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
}
