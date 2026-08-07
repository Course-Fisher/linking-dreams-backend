import { Transform } from 'class-transformer';
import { IsArray, IsInt, IsOptional, IsString } from 'class-validator';

import { SearchQueryDto } from '@dto/pagination.dto';

const toList = ({ value }: { value: unknown }): string[] => {
  const raw = Array.isArray(value) ? value : [value];
  return raw
    .flatMap((entry) => String(entry ?? '').split(','))
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
};

export class ScopeCategoryOptionsQueryDto extends SearchQueryDto {}

export class ScopeInstructorOptionsQueryDto extends SearchQueryDto {
  @IsOptional()
  @Transform((params) => toList(params).map(Number))
  @IsArray()
  @IsInt({ each: true })
  categoryIds?: number[];
}

export class ScopeCourseOptionsQueryDto extends ScopeInstructorOptionsQueryDto {
  @IsOptional()
  @Transform(toList)
  @IsArray()
  @IsString({ each: true })
  instructorIds?: string[];
}
