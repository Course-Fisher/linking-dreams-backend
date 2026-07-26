import { IsNumber, IsOptional, IsString, IsIn } from 'class-validator';
import { NOTIFICATION_TYPES } from '../notification-categories';
import type { NotificationType } from '../notification-categories';

export type { NotificationType };

export class CreateNotificationDto {
  @IsString()
  userId: string;

  @IsIn(NOTIFICATION_TYPES)
  type: NotificationType;

  @IsNumber()
  @IsOptional()
  relatedId?: number;

  @IsString()
  message: string;

  @IsString()
  @IsOptional()
  imageUrl?: string;
}
