import { Type } from 'class-transformer';
import { IsNumber, Max, Min } from 'class-validator';

export class SetSplitDto {
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  percentage: number;
}
