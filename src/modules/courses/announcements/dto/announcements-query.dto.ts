import { IsOptional, IsEnum } from 'class-validator';
import { PaginationQueryDto } from '@dto/pagination.dto';

export enum AnnouncementType {
  ANNOUNCEMENT = 'announcement',
  REVIEW = 'review',
  ENROLLMENT = 'enrollment',
  COURSE_PUBLISHED = 'course_published',
}

export class AnnouncementsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(AnnouncementType)
  type?: AnnouncementType;
}
