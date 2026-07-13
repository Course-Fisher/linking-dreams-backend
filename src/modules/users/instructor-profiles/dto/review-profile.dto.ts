import { IsIn, IsNotEmpty, IsString, ValidateIf } from 'class-validator';

export class ReviewProfileDto {
  @IsIn(['approve', 'reject'])
  action: 'approve' | 'reject';

  @ValidateIf((dto: ReviewProfileDto) => dto.action === 'reject')
  @IsNotEmpty({ message: 'reason is required when rejecting a profile' })
  @IsString()
  reason?: string;
}
