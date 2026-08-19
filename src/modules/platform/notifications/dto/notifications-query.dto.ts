import { IsOptional, IsIn, IsBoolean, IsString } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { PaginationQueryDto } from '@dto/pagination.dto';
import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_TYPES,
} from '../notification-categories';
import type {
  NotificationCategory,
  NotificationType,
} from '../notification-categories';

export type { NotificationType, NotificationCategory };

export class NotificationsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  studentId?: string;

  @IsOptional()
  @IsString()
  broadcastId?: string;

  @IsOptional()
  @Transform(({ value }) =>
    value === undefined ? undefined : Array.isArray(value) ? value : [value],
  )
  @IsIn(NOTIFICATION_TYPES, { each: true })
  type?: NotificationType[];

  @IsOptional()
  @IsIn(NOTIFICATION_CATEGORIES)
  category?: NotificationCategory;

  @IsOptional()
  @IsIn(['student', 'instructor', 'admin'])
  audience?: 'student' | 'instructor' | 'admin';

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isRead?: boolean;

  @IsOptional()
  @IsIn(['createdAt', 'type', 'isRead'])
  sortBy?: 'createdAt' | 'type' | 'isRead';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';
}
