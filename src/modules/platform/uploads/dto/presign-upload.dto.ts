import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Min,
  MaxLength,
} from 'class-validator';

export const UPLOAD_SCOPES = ['public', 'private', 'admin'] as const;

export class PresignUploadDto {
  @IsIn(UPLOAD_SCOPES)
  scope!: (typeof UPLOAD_SCOPES)[number];

  @IsString()
  @MaxLength(64)
  folder!: string;

  @IsString()
  contentType!: string;

  @IsOptional()
  @IsString()
  fileName?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  size?: number;
}
