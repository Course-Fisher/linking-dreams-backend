import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

class BundleGroupDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  title?: string;

  @IsArray()
  @ArrayNotEmpty()
  @IsInt({ each: true })
  moduleIds!: number[];

  @IsNumber()
  @Min(0)
  price!: number;
}

export class SetModuleBundlesDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BundleGroupDto)
  bundles!: BundleGroupDto[];
}
