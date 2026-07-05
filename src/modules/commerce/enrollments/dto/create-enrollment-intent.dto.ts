import {
  IsArray,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateEnrollmentIntentDto {
  @IsNumber()
  courseId: number;

  @IsOptional()
  @IsEnum(['free', 'full'])
  mode?: 'free' | 'full';

  @IsOptional()
  @IsString()
  image?: string;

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
}
