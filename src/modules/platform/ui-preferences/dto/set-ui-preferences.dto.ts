import { IsBoolean, IsIn, IsOptional } from 'class-validator';

import {
  ACCENTS,
  CONTENT_WIDTHS,
  DENSITIES,
  FONT_SCALES,
  RADII,
  type Accent,
  type ContentWidth,
  type Density,
  type FontScale,
  type Radius,
} from '../ui-preferences.constants';

export class SetUiPreferencesDto {
  @IsOptional()
  @IsIn(FONT_SCALES)
  fontScale?: FontScale;

  @IsOptional()
  @IsIn(DENSITIES)
  density?: Density;

  @IsOptional()
  @IsIn(RADII)
  radius?: Radius;

  @IsOptional()
  @IsIn(ACCENTS)
  accent?: Accent;

  @IsOptional()
  @IsIn(CONTENT_WIDTHS)
  contentWidth?: ContentWidth;

  @IsOptional()
  @IsBoolean()
  reducedMotion?: boolean;
}
