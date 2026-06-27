import { IsNumber, IsOptional, IsString } from 'class-validator';

export type NotificationType =
  | 'announcement'
  | 'review'
  | 'enrollment'
  | 'course_published'
  | 'course_unpublished'
  | 'course_completed'
  | 'transaction_initiated'
  | 'transaction_completed'
  | 'welcome'
  | 'instructor_application'
  | 'instructor_approved'
  | 'certificate_issued'
  | 'quiz_passed'
  | 'qa_question'
  | 'qa_answer';

export class CreateNotificationDto {
  @IsString()
  userId: string;

  @IsString()
  type: NotificationType;

  @IsNumber()
  @IsOptional()
  relatedId?: number;

  @IsString()
  message: string;
}
