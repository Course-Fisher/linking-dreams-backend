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

import { schema } from '@db/schema';

export const SHOWCASE_RAIL_KEYS = schema.showcaseRailKeyEnum.enumValues;
export type ShowcaseRailKey = (typeof SHOWCASE_RAIL_KEYS)[number];

export const SHOWCASE_RAIL_TITLES: Record<ShowcaseRailKey, string> = {
  recommended: 'Recommended for you',
  featured: 'Featured courses',
  popular: 'Popular courses',
  top_rated: 'Top rated courses',
  trending: 'Trending courses',
  related: 'Top courses in related category',
};

export class SetShowcaseRailDto {
  @IsIn(SHOWCASE_RAIL_KEYS)
  key!: ShowcaseRailKey;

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
  @IsIn(SHOWCASE_RAIL_KEYS)
  key?: ShowcaseRailKey;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  categoryId?: number;
}
