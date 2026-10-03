import { IsIn, IsOptional, IsString } from 'class-validator';

export class ReviewRefundDto {
  @IsIn(['approved', 'rejected'])
  status: 'approved' | 'rejected';

  @IsOptional()
  @IsString()
  adminRemarks?: string;

  @IsOptional()
  @IsString()
  proofImage?: string;
}
