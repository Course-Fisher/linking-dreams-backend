import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { NOTIFICATION_TYPES } from '../notification-categories';
import type { NotificationType } from '../notification-categories';

export const NOTIFICATION_AUDIENCES = [
  'students',
  'course',
  'category',
  'instructor',
  'unenrolled',
  'all_students',
  'all_instructors',
] as const;
export type NotificationAudience = (typeof NOTIFICATION_AUDIENCES)[number];

export class BroadcastNotificationDto {
  @IsIn(NOTIFICATION_TYPES)
  type: NotificationType;

  @IsString()
  @MinLength(1)
  message: string;

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @IsIn(NOTIFICATION_AUDIENCES)
  audience: NotificationAudience;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  studentIds?: string[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  courseId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  categoryId?: number;

  @IsOptional()
  @IsString()
  instructorId?: string;
}
