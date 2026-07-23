import {
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateEnrollmentIntentDto {
  @IsNumber()
  courseId: number;

  @IsOptional()
  @IsIn(['free', 'full'])
  mode?: 'free' | 'full';

  @IsOptional()
  @IsIn(['esewa', 'esewa_sdk', 'manual'])
  provider?: 'esewa' | 'esewa_sdk' | 'manual';

  @IsOptional()
  @IsString()
  remarks?: string;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  moduleIds?: number[];

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  bundleIds?: number[];

  @IsOptional()
  @IsString()
  couponCode?: string;

  @IsOptional()
  @IsIn(['web', 'app'])
  platform?: 'web' | 'app';
}
