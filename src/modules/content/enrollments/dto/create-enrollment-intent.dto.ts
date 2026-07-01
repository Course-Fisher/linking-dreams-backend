import {
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateEnrollmentIntentDto {
  @IsNumber()
  courseId: number;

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
