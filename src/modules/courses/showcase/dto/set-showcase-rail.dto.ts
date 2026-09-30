import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class SetShowcaseRailDto {
  @IsIn(['recommended', 'featured'])
  key!: 'recommended' | 'featured';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  categoryId?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  title?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsArray()
  @ArrayMaxSize(50)
  @Type(() => Number)
  @IsInt({ each: true })
  courseIds!: number[];
}

export class ShowcaseRailsQueryDto {
  @IsOptional()
  @IsIn(['recommended', 'featured'])
  key?: 'recommended' | 'featured';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  categoryId?: number;
}
