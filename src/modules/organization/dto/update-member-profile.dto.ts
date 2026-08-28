import {
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

import { USERNAME_PATTERN } from './create-member.dto';

export class UpdateMemberProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(3, { message: 'Username must be at least 3 characters' })
  @MaxLength(30, { message: 'Username must be at most 30 characters' })
  @Matches(USERNAME_PATTERN, {
    message:
      'A username can only contain letters, numbers, underscores and dots',
  })
  username?: string;

  @IsOptional()
  @IsString()
  designation?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  lineManagerId?: string | null;

  @IsOptional()
  @IsString()
  role?: string;
}
