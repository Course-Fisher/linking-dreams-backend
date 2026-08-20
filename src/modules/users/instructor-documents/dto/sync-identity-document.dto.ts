import { Transform } from 'class-transformer';
import { IsObject, IsOptional, IsString, MaxLength } from 'class-validator';

export class SyncIdentityDocumentDto {
  @IsString()
  @MaxLength(64)
  idType!: string;

  @IsString()
  @MaxLength(128)
  idNumber!: string;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' && value ? JSON.parse(value) : value,
  )
  @IsObject()
  metadata?: Record<string, string>;

  @IsString()
  frontUrl!: string;

  @IsOptional()
  @IsString()
  backUrl?: string;
}
