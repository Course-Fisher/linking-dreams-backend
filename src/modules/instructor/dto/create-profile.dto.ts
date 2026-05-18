import {
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateProfileDto {

  @IsOptional()
  @IsString()
  phoneNumber?: string;

  @IsOptional()
  @IsString()
  profileImage?: string;

}
