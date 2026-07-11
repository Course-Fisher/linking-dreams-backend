import { IsOptional, IsEnum, IsInt } from 'class-validator';
import { Type } from 'class-transformer';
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

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  courseId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sectionId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  lessonId?: number;
}
