import { IsOptional, IsString, IsIn } from 'class-validator';

export class RevenueQueryDto {
  @IsOptional()
  @IsString()
  @IsIn(['day', 'weekly', 'monthly', '3month'])
  range?: 'day' | 'weekly' | 'monthly' | '3month';

  @IsOptional()
  @IsString()
  from?: string;

  @IsOptional()
  @IsString()
  to?: string;
}
