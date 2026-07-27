import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

const toBoolean = ({ value }: { value: unknown }) =>
  typeof value === 'boolean' ? value : value === 'true';

export class UpsertCertificateTemplateDto {
  @IsString()
  @IsOptional()
  @MaxLength(255)
  title?: string;

  @IsString()
  @IsOptional()
  body?: string;

  @IsString()
  @IsOptional()
  @MaxLength(255)
  signatureName?: string;

  @IsString()
  @IsOptional()
  @MaxLength(255)
  signatureTitle?: string;

  @IsString()
  @IsOptional()
  @MaxLength(32)
  accentColor?: string;

  @IsBoolean()
  @IsOptional()
  @Transform(toBoolean)
  isActive?: boolean;
}
