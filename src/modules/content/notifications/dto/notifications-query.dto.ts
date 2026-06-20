import { IsOptional, IsEnum, IsBoolean, IsString } from 'class-validator';
import { Type } from 'class-transformer';
import { PaginationQueryDto } from '../../../../common/dto/pagination.dto';

export enum NotificationType {
  ANNOUNCEMENT = 'announcement',
  REVIEW = 'review',
  ENROLLMENT = 'enrollment',
  COURSE_PUBLISHED = 'course_published',
  TRANSACTION_INITIATED = 'transaction_initiated',
  TRANSACTION_COMPLETED = 'transaction_completed',
  WELCOME = 'welcome',
}

export class NotificationsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  studentId?: string;

  @IsOptional()
  @IsEnum(NotificationType)
  type?: NotificationType;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isRead?: boolean;
}
