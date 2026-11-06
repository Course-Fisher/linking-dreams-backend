import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

import { schema } from '@db/schema';

export const CUSTOMER_CARE_CHANNELS = schema.customerCareChannel.enumValues;
export type CustomerCareChannel = (typeof CUSTOMER_CARE_CHANNELS)[number];

export class CreateCustomerCareContactDto {
  @IsString()
  @MaxLength(100)
  label!: string;

  @IsIn(CUSTOMER_CARE_CHANNELS)
  channel!: CustomerCareChannel;

  @IsString()
  @MaxLength(255)
  value!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @MaxLength(255)
  @IsOptional()
  availableHours?: string;

  @IsInt()
  @IsOptional()
  @Type(() => Number)
  order?: number;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}
