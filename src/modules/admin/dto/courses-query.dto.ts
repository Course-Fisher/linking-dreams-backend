import { IsOptional, IsBoolean } from 'class-validator';
import { Transform } from 'class-transformer';

import { SearchQueryDto } from '../../../common/dto/pagination.dto';

export class CoursesQueryDto extends SearchQueryDto {
  @IsOptional()
  @Transform(({ value }) => value === 'true')
  @IsBoolean()
  isPublished?: boolean;
}
