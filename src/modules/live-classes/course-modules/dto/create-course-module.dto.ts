import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

const MODULE_STATUSES = [
  'draft',
  'scheduled',
  'live',
  'completed',
  'cancelled',
  'upcoming',
] as const;

const MODULE_TYPES = [
  'regular',
  'offer',
  'payment',
  'notification',
  'ad',
] as const;
const OFFER_LAYOUTS = ['cta', 'choices', 'info'] as const;

export class ChoiceDto {
  @IsString()
  id!: string;

  @IsString()
  @MaxLength(255)
  label!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  couponId?: number;
}

export class OfferDataDto {
  @IsOptional()
  @IsString()
  ctaUrl?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ChoiceDto)
  choices?: ChoiceDto[];

  @IsOptional()
  @IsString()
  image?: string;

  @IsOptional()
  @IsIn(OFFER_LAYOUTS)
  layout?: (typeof OFFER_LAYOUTS)[number];
}

export class CreateCourseModuleDto {
  @IsString()
  @MaxLength(255)
  title!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  joinClassUrl?: string;

  @IsOptional()
  @IsString()
  recordedClassUrl?: string;

  @IsOptional()
  @IsDateString()
  liveStartedAt?: string;

  @IsOptional()
  @IsDateString()
  liveEndedAt?: string;

  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;

  @IsOptional()
  @IsIn(MODULE_STATUSES)
  status?: (typeof MODULE_STATUSES)[number];

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(0)
  price?: number;

  @IsOptional()
  @IsIn(MODULE_TYPES)
  type?: (typeof MODULE_TYPES)[number];

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => OfferDataDto)
  offerData?: OfferDataDto;

  @IsOptional()
  @IsString()
  cancellationReason?: string;
}
