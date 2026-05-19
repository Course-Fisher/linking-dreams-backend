import { IsBoolean, IsOptional, IsString } from 'class-validator';
import { Type } from 'class-transformer';

import { SearchQueryDto } from '../../../../common/dto/pagination.dto';

export class BannersQueryDto extends SearchQueryDto {
  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  isPublished?: boolean;
}
