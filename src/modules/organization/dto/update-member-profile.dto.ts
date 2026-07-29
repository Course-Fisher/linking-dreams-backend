import { IsOptional, IsString } from 'class-validator';

export class UpdateMemberProfileDto {
  @IsOptional()
  @IsString()
  designation?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  lineManagerId?: string | null;

  @IsOptional()
  @IsString()
  role?: string;
}
