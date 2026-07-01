import { IsBoolean, IsOptional } from 'class-validator';

export class SetNotificationPreferencesDto {
  @IsOptional()
  @IsBoolean()
  pushEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  courseUpdates?: boolean;

  @IsOptional()
  @IsBoolean()
  transactionUpdates?: boolean;

  @IsOptional()
  @IsBoolean()
  qaUpdates?: boolean;
}
