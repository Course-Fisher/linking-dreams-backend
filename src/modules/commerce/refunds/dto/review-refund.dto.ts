import { IsEnum, IsOptional, IsString } from 'class-validator';

export class ReviewRefundDto {
  @IsEnum(['approved', 'rejected'])
  status: 'approved' | 'rejected';

  @IsOptional()
  @IsString()
  adminRemarks?: string;
}
