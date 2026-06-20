import { IsNumber, IsOptional, IsString } from 'class-validator';

export class CreateNotificationDto {
  @IsString()
  userId: string;

  @IsString()
  type:
    | 'announcement'
    | 'review'
    | 'enrollment'
    | 'course_published'
    | 'transaction_initiated'
    | 'transaction_completed'
    | 'welcome';

  @IsNumber()
  @IsOptional()
  relatedId?: number;

  @IsString()
  message: string;
}
