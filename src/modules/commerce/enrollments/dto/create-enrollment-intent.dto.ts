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
  @IsIn(['esewa', 'esewa_sdk'])
  provider?: 'esewa' | 'esewa_sdk';

  @IsOptional()
  @IsString()
  remarks?: string;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  sectionIds?: number[];

  @IsOptional()
  @IsString()
  couponCode?: string;

  @IsOptional()
  @IsIn(['web', 'app'])
  platform?: 'web' | 'app';
}
