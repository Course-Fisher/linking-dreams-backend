import { Type } from 'class-transformer';
import { IsArray, IsObject, IsOptional, ValidateNested } from 'class-validator';
import { ResourceFileDto } from './create-resource.dto';

export class SubmitAssignmentDto {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ResourceFileDto)
  files?: ResourceFileDto[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
