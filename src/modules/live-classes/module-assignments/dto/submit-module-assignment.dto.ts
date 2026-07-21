import { Type } from 'class-transformer';
import { IsArray, IsObject, IsOptional, ValidateNested } from 'class-validator';
import { ResourceFileDto } from '@modules/courses/resources/dto/create-resource.dto';

export class SubmitModuleAssignmentDto {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ResourceFileDto)
  files?: ResourceFileDto[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
