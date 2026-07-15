import { IsIn, IsOptional } from 'class-validator';

export class UpdateEnrollmentDto {
  @IsIn(['active', 'completed', 'cancelled', 'refunded'])
  @IsOptional()
  status?: 'active' | 'completed' | 'cancelled' | 'refunded';
}
