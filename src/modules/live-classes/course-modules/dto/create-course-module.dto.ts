import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';

const normalizeUrl = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed) return trimmed;
  return /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed.replace(/^\/+/, '')}`;
};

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
  @MaxLength(20000)
  description?: string;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  couponId?: number;
}

export class OfferDataDto {
  @IsOptional()
  @Transform(normalizeUrl)
  @ValidateIf((o: OfferDataDto) => !!o.ctaUrl)
  @IsUrl({ require_protocol: true, protocols: ['http', 'https'] })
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
  @Transform(normalizeUrl)
  @ValidateIf((o: CreateCourseModuleDto) => !!o.joinClassUrl)
  @IsUrl(
    { require_protocol: true, protocols: ['http', 'https'] },
    { message: 'joinClassUrl must be a valid meeting link' },
  )
  joinClassUrl?: string;

  @IsOptional()
  @Transform(normalizeUrl)
  @ValidateIf((o: CreateCourseModuleDto) => !!o.recordedClassUrl)
  @IsUrl(
    { require_protocol: true, protocols: ['http', 'https'] },
    { message: 'recordedClassUrl must be a valid link' },
  )
  recordedClassUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  locationName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  reportingTime?: string;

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
  @IsBoolean()
  shiftFollowingClasses?: boolean;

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
