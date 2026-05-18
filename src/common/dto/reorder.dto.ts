import { Type } from 'class-transformer';
import { IsArray, IsNumber, ValidateNested } from 'class-validator';

export class ReorderItemDto {
  @IsNumber()
  @Type(() => Number)
  id!: number;

  @IsNumber()
  @Type(() => Number)
  order!: number;
}

export class ReorderDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReorderItemDto)
  orders!: ReorderItemDto[];
}
