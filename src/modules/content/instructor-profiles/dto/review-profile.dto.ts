import { IsEnum, IsOptional, IsString } from 'class-validator';

export class ReviewProfileDto {
  @IsEnum(['approve', 'reject'])
  action: 'approve' | 'reject';

  @IsOptional()
  @IsString()
  reason?: string;
}
