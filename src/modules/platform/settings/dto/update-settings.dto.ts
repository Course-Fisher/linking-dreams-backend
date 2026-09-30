import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { IsUrlOrEmpty } from '@decorators/is-url-or-empty.decorator';
import { SocialLinksDto } from './social-links.dto';

export class UpdateSettingsDto {
  @IsString()
  @MaxLength(255)
  @IsOptional()
  siteName?: string;

  @IsString()
  @IsOptional()
  siteDescription?: string;

  @ValidateIf((_, value) => value !== undefined && value !== '')
  @IsEmail()
  supportEmail?: string;

  @IsString()
  @MaxLength(50)
  @IsOptional()
  contactPhone?: string;

  @IsString()
  @MaxLength(50)
  @IsOptional()
  supportWhatsapp?: string;

  @IsString()
  @IsOptional()
  contactAddress?: string;

  @IsString()
  @MaxLength(255)
  @IsOptional()
  contactHours?: string;

  @IsUrlOrEmpty()
  @IsOptional()
  mapUrl?: string;

  @IsUrlOrEmpty()
  @IsOptional()
  logoUrl?: string;

  @IsUrlOrEmpty()
  @IsOptional()
  faviconUrl?: string;

  @IsUrlOrEmpty()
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

  @IsUrlOrEmpty()
  @IsOptional()
  termsUrl?: string;

  @IsUrlOrEmpty()
  @IsOptional()
  privacyUrl?: string;

  @IsString()
  @IsOptional()
  termsContent?: string;

  @IsString()
  @IsOptional()
  privacyContent?: string;
}
