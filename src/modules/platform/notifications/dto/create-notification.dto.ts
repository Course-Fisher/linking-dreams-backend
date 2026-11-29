import { IsNumber, IsOptional, IsString, IsIn } from 'class-validator';
import { NOTIFICATION_TYPES } from '../notification-categories';
import type { NotificationType } from '../notification-categories';
import { NOTIFICATION_TARGET_TYPES } from '../notification-target';
import type { NotificationTargetType } from '../notification-target';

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

  @IsIn(NOTIFICATION_TARGET_TYPES)
  @IsOptional()
  targetType?: NotificationTargetType;

  @IsNumber()
  @IsOptional()
  targetCourseId?: number;

  @IsString()
  @IsOptional()
  targetTab?: string;

  @IsNumber()
  @IsOptional()
  targetItemId?: number;
}
