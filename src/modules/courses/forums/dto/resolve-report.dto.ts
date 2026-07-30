import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export const REPORT_ACTIONS = ['hide', 'dismiss', 'delete'] as const;
export type ReportAction = (typeof REPORT_ACTIONS)[number];

export class ResolveReportDto {
  @IsIn(REPORT_ACTIONS)
  action: ReportAction;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  note?: string;
}
