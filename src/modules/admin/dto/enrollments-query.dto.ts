import { IsOptional, IsString, IsIn } from 'class-validator';
import { Type } from 'class-transformer';

export class EnrollmentsQueryDto {
  @IsOptional()
  @IsString()
  @IsIn(['active', 'completed', 'cancelled'])
  status?: 'active' | 'completed' | 'cancelled';

  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  limit?: number;
}
