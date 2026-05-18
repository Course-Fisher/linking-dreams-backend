import { IsEnum, IsOptional } from 'class-validator';

export class UpdateEnrollmentDto {
  @IsEnum(['active', 'completed', 'cancelled', 'refunded'])
  @IsOptional()
  status?: 'active' | 'completed' | 'cancelled' | 'refunded';
}
