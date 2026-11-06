import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional } from 'class-validator';

import {
  CUSTOMER_CARE_CHANNELS,
  type CustomerCareChannel,
} from './create-customer-care-contact.dto';

export class CustomerCareQueryDto {
  @IsOptional()
  @IsIn(CUSTOMER_CARE_CHANNELS)
  channel?: CustomerCareChannel;

  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return value as unknown;
  })
  isActive?: boolean;
}
