import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

import {
  FORUM_REPORT_REASONS,
  type ForumReportReason,
} from '../forum.constants';

export class CreateReportDto {
  @IsIn(FORUM_REPORT_REASONS)
  reason: ForumReportReason;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  details?: string;
}
