import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

import { schema } from '../../../../common/database/schema';

export type DocumentType =
  (typeof schema.instructorDocumentTypeEnum.enumValues)[number];

export class CreateDocumentDto {
  @IsString()
  @MaxLength(255)
  name!: string;

  @IsEnum(schema.instructorDocumentTypeEnum.enumValues)
  documentType!: DocumentType;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' && value ? JSON.parse(value) : value,
  )
  @IsObject()
  metadata?: Record<string, unknown>;
}
