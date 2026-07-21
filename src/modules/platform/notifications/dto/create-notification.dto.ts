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
  | 'qa_answer'
  | 'refund_requested'
  | 'refund_approved'
  | 'refund_rejected'
  | 'student_checked_in'
  | 'module_published'
  | 'module_assignment'
  | 'module_assignment_submitted'
  | 'module_note'
  | 'module_resource'
  | 'module_announcement'
  | 'module_query';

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
