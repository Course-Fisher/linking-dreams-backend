import {
  IsArray,
  IsIn,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

const OFFER_LAYOUTS = ['cta', 'choices', 'info'] as const;

class UpdateChoiceDto {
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

class UpdateOfferDataDto {
  @IsOptional()
  @IsString()
  ctaText?: string;

  @IsOptional()
  @IsString()
  ctaUrl?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpdateChoiceDto)
  choices?: UpdateChoiceDto[];

  @IsOptional()
  @IsString()
  image?: string;

  @IsOptional()
  @IsIn(OFFER_LAYOUTS)
  layout?: 'cta' | 'choices' | 'info';
}

export class UpdateModuleOfferDto {
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => UpdateOfferDataDto)
  offerData?: UpdateOfferDataDto;
}
