import { IsString, MinLength } from 'class-validator';

export class CreateQueryMessageDto {
  @IsString()
  @MinLength(1)
  body!: string;
}
