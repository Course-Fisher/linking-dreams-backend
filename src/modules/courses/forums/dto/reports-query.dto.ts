import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Min } from 'class-validator';

import { PaginationQueryDto } from '@dto/pagination.dto';
import { forumReportStatusEnum } from '@db/schema';

const REPORT_STATUSES = forumReportStatusEnum.enumValues;
type ReportStatus = (typeof REPORT_STATUSES)[number];

export class ReportsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(REPORT_STATUSES)
  status?: ReportStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  courseId?: number;
}
