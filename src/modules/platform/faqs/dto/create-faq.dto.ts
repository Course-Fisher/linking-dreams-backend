import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateFaqDto {
  @IsString()
  @MaxLength(500)
  question!: string;

  @IsString()
  answer!: string;

  @IsString()
  @MaxLength(100)
  @IsOptional()
  category?: string;

  @IsInt()
  @IsOptional()
  @Type(() => Number)
  order?: number;

  @IsBoolean()
  @IsOptional()
  isPublished?: boolean;
}
