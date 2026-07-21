import { IsString, MinLength } from 'class-validator';

export class CreateModuleQueryDto {
  @IsString()
  @MinLength(1)
  body!: string;
}
