import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDate,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

import {
  AD_FREQUENCIES,
  AD_PLACEMENTS,
  AD_SCREENS,
  AD_TYPES,
  type AdFrequency,
} from '../advertisement-options';

const toBoolean = ({ value }: { value: unknown }) =>
  value === 'false' ? false : value === 'true' ? true : value;

const toDateOrNull = ({ value }: { value: unknown }) =>
  value === null || value === ''
    ? null
    : value
      ? new Date(value as string)
      : value;

export class CreateAdvertisementDto {
  @IsString()
  title!: string;

  @IsIn(AD_TYPES)
  type!: (typeof AD_TYPES)[number];

  @IsIn(AD_PLACEMENTS)
  placement!: (typeof AD_PLACEMENTS)[number];

  @IsIn(AD_SCREENS)
  @IsOptional()
  screen?: (typeof AD_SCREENS)[number];

  @IsInt()
  @IsOptional()
  @Type(() => Number)
  courseId?: number;

  @IsString()
  @IsOptional()
  imageUrl?: string;

  @IsString()
  @IsOptional()
  linkUrl?: string;

  @IsObject()
  @IsOptional()
  metadata?: Record<string, unknown>;

  @IsInt()
  @IsOptional()
  @Type(() => Number)
  order?: number;

  @IsBoolean()
  @IsOptional()
  @Transform(toBoolean)
  isPublished?: boolean;

  @IsOptional()
  @Transform(toDateOrNull)
  @IsDate()
  startsAt?: Date | null;

  @IsOptional()
  @Transform(toDateOrNull)
  @IsDate()
  endsAt?: Date | null;

  @IsIn(AD_FREQUENCIES)
  @IsOptional()
  frequency?: AdFrequency;

  @IsInt()
  @Min(0)
  @Max(60)
  @IsOptional()
  @Type(() => Number)
  closeDelaySeconds?: number;
}
