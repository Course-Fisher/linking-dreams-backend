import { IsEmail, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class AddMemberDto {
  @IsEmail()
  email: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  role?: string;
}
