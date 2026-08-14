import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

import { PaginationQueryDto } from '@dto/pagination.dto';
import {
  FORUM_THREAD_SORTS,
  FORUM_THREAD_TYPES,
  type ForumThreadSort,
  type ForumThreadType,
} from '../forum.constants';

export class ThreadsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  sectionId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  lessonId?: number;

  @IsOptional()
  @IsIn(FORUM_THREAD_TYPES)
  type?: ForumThreadType;

  @IsOptional()
  @IsIn(FORUM_THREAD_SORTS)
  sort?: ForumThreadSort;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  includeHidden?: boolean;
}
