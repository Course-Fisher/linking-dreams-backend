import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateSessionDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  sectionId?: number;

  @IsString()
  @MaxLength(255)
  title: string;

  @IsDateString()
  scheduledAt: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  durationMinutes?: number;

  @IsOptional()
  @IsUrl()
  meetingUrl?: string;
}
