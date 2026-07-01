import { IsBoolean, IsOptional } from 'class-validator';
import { Type } from 'class-transformer';

import { SearchQueryDto } from '../../../../common/dto/pagination.dto';

export class CouponsQueryDto extends SearchQueryDto {
  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  isActive?: boolean;
}
