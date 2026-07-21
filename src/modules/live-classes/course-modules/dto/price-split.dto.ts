import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsInt,
  IsNumber,
  Min,
  ValidateNested,
} from 'class-validator';

class ModuleAllocationDto {
  @IsInt()
  moduleId!: number;

  @IsNumber()
  @Min(0)
  price!: number;
}

export class PriceSplitDto {
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => ModuleAllocationDto)
  allocations!: ModuleAllocationDto[];
}
