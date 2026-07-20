import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { SocialLinksDto } from './social-links.dto';

export class UpdateSettingsDto {
  @IsString()
  @MaxLength(255)
  @IsOptional()
  siteName?: string;

  @IsString()
  @IsOptional()
  siteDescription?: string;

  @IsEmail()
  @IsOptional()
  supportEmail?: string;

  @IsString()
  @MaxLength(50)
  @IsOptional()
  contactPhone?: string;

  @IsString()
  @IsOptional()
  contactAddress?: string;

  @IsString()
  @MaxLength(255)
  @IsOptional()
  contactHours?: string;

  @IsUrl()
  @IsOptional()
  mapUrl?: string;

  @IsUrl()
  @IsOptional()
  logoUrl?: string;

  @IsUrl()
  @IsOptional()
  faviconUrl?: string;

  @IsUrl()
  @IsOptional()
  paymentQrImageUrl?: string;

  @ValidateNested()
  @Type(() => SocialLinksDto)
  @IsOptional()
  socialLinks?: SocialLinksDto;

  @IsBoolean()
  @IsOptional()
  maintenanceMode?: boolean;

  @IsString()
  @IsOptional()
  maintenanceMessage?: string;

  @IsString()
  @MaxLength(255)
  @IsOptional()
  seoTitle?: string;

  @IsString()
  @IsOptional()
  seoDescription?: string;

  @IsUrl()
  @IsOptional()
  termsUrl?: string;

  @IsUrl()
  @IsOptional()
  privacyUrl?: string;

  @IsString()
  @IsOptional()
  termsContent?: string;

  @IsString()
  @IsOptional()
  privacyContent?: string;
}
