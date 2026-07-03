import { IsOptional, IsEnum, IsBoolean, IsString } from 'class-validator';
import { Type } from 'class-transformer';
import { PaginationQueryDto } from '../../../../common/dto/pagination.dto';

export enum NotificationType {
  ANNOUNCEMENT = 'announcement',
  REVIEW = 'review',
  ENROLLMENT = 'enrollment',
  COURSE_PUBLISHED = 'course_published',
  COURSE_UNPUBLISHED = 'course_unpublished',
  COURSE_COMPLETED = 'course_completed',
  TRANSACTION_INITIATED = 'transaction_initiated',
  TRANSACTION_COMPLETED = 'transaction_completed',
  WELCOME = 'welcome',
  INSTRUCTOR_APPLICATION = 'instructor_application',
  INSTRUCTOR_APPROVED = 'instructor_approved',
  CERTIFICATE_ISSUED = 'certificate_issued',
  QUIZ_PASSED = 'quiz_passed',
  QA_QUESTION = 'qa_question',
  QA_ANSWER = 'qa_answer',
  STUDENT_CHECKED_IN = 'student_checked_in',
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
