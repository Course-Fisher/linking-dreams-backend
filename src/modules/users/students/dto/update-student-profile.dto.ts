import {
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

import { OCCUPATION_VALUES } from '../student-profile-options';

const PHONE_PATTERN = /^\+?[0-9]{7,15}$/;

export class UpdateStudentProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @Matches(PHONE_PATTERN, { message: 'errors.invalid_phone' })
  phoneNumber?: string;

  @IsOptional()
  @IsString()
  @Matches(PHONE_PATTERN, { message: 'errors.invalid_phone' })
  whatsappNumber?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  dateOfBirth?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  academic?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  currentAddress?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  homeAddress?: string;

  @IsOptional()
  @IsIn(OCCUPATION_VALUES)
  occupation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  bio?: string;
}
