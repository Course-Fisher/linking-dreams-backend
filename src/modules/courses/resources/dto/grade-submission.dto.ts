import { IsNumber, IsObject, IsOptional } from 'class-validator';

export class GradeSubmissionDto {
  @IsOptional()
  @IsNumber()
  score?: number;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
