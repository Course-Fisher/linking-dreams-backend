import {
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateQuestionDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  sectionId?: number;

  @IsString()
  @MaxLength(255)
  title: string;

  @IsString()
  @MinLength(1)
  body: string;

  @IsOptional()
  @IsInt()
  lessonId?: number;
}
