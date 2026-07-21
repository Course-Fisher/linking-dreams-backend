import { IsNumber, IsObject, IsOptional, IsString } from 'class-validator';

export class GradeModuleAssignmentDto {
  @IsOptional()
  @IsNumber()
  score?: number;

  @IsOptional()
  @IsString()
  feedback?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
