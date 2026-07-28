import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { AuthorizationService } from '@shared/authorization.service';
import { InstructorContextService } from '@shared/instructor-context.service';
import { PaginationQueryDto } from '@dto/pagination.dto';
import { FinanceService } from './finance.service';
import {
  CreateAdjustmentDto,
  DaybookQueryDto,
  FinanceRangeQueryDto,
} from './dto/finance-query.dto';

type CsvValue = string | number | boolean | Date | null | undefined;

function toCsv(rows: Record<string, CsvValue>[], columns: string[]): string {
  const escape = (value: CsvValue) => {
    if (value === null || value === undefined) return '';
    const text = value instanceof Date ? value.toISOString() : String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = [columns.join(',')];
  for (const row of rows) {
    lines.push(columns.map((column) => escape(row[column])).join(','));
  }
  return lines.join('\n');
}

@ApiExcludeController()
@Controller('finance')
export class FinanceController {
  constructor(
    private readonly financeService: FinanceService,
    private readonly instructorContext: InstructorContextService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  @Get('overview')
  @MemberHasPermission({ permissions: { finance: ['read'] } })
  async getOverview(@Session() session: UserSession) {
    const instructorId =
      await this.instructorContext.resolveInstructorId(session);
    return this.financeService.getInstructorBalance(instructorId);
  }

  @Get('overview/next-payout')
  @MemberHasPermission({ permissions: { finance: ['read'] } })
  async getOwnPayoutPreview(@Session() session: UserSession) {
    const instructorId =
      await this.instructorContext.resolveInstructorId(session);
    return this.financeService.getPayoutPreview(instructorId);
  }

  @Get('settlements')
  @MemberHasPermission({ permissions: { finance: ['read'] } })
  async getSettlements(
    @Session() session: UserSession,
    @Query() query: PaginationQueryDto,
  ) {
    const instructorId =
      await this.instructorContext.resolveInstructorId(session);
    return this.financeService.getSettlementHistory(instructorId, query);
  }

  @Get('statement')
  @MemberHasPermission({ permissions: { finance: ['read'] } })
  async getOwnStatement(
    @Session() session: UserSession,
    @Query() query: DaybookQueryDto,
  ) {
    return this.financeService.getDaybook(await this.ownScope(session, query));
  }

  @Get('statement/summary')
  @MemberHasPermission({ permissions: { finance: ['read'] } })
  async getOwnStatementSummary(
    @Session() session: UserSession,
    @Query() query: DaybookQueryDto,
  ) {
    return this.financeService.getDaybookSummary(
      await this.ownScope(session, query),
    );
  }

  @Get('statement/export')
  @MemberHasPermission({ permissions: { finance: ['read'] } })
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="statement.csv"')
  async exportOwnStatement(
    @Session() session: UserSession,
    @Query() query: DaybookQueryDto,
  ) {
    const rows = await this.financeService.exportDaybook(
      await this.ownScope(session, query),
    );
    return toCsv(rows, INSTRUCTOR_EXPORT_COLUMNS);
  }

  @Get('daybook')
  @MemberHasPermission({ permissions: { finance_daybook: ['read'] } })
  getDaybook(@Session() session: UserSession, @Query() query: DaybookQueryDto) {
    this.assertAdmin(session);
    return this.financeService.getDaybook(query);
  }

  @Get('daybook/summary')
  @MemberHasPermission({ permissions: { finance_daybook: ['read'] } })
  getDaybookSummary(
    @Session() session: UserSession,
    @Query() query: DaybookQueryDto,
  ) {
    this.assertAdmin(session);
    return this.financeService.getDaybookSummary(query);
  }

  @Get('daybook/export')
  @MemberHasPermission({ permissions: { finance_daybook: ['read'] } })
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="daybook.csv"')
  async exportDaybook(
    @Session() session: UserSession,
    @Query() query: DaybookQueryDto,
  ) {
    this.assertAdmin(session);
    const rows = await this.financeService.exportDaybook(query);
    return toCsv(rows, ADMIN_EXPORT_COLUMNS);
  }

  @Get('ledger')
  @MemberHasPermission({ permissions: { finance_ledger: ['read'] } })
  getLedger(
    @Session() session: UserSession,
    @Query() query: FinanceRangeQueryDto,
  ) {
    this.assertAdmin(session);
    return this.financeService.getLedger(query);
  }

  @Get('instructors')
  @MemberHasPermission({ permissions: { finance: ['read'] } })
  getInstructorBalances(
    @Session() session: UserSession,
    @Query() query: PaginationQueryDto,
  ) {
    this.assertAdmin(session);
    return this.financeService.getInstructorBalances(query);
  }

  @Get('instructors/:instructorId')
  @MemberHasPermission({ permissions: { finance: ['read'] } })
  getInstructorBalance(
    @Session() session: UserSession,
    @Param('instructorId') instructorId: string,
  ) {
    this.assertAdmin(session);
    return this.financeService.getInstructorBalance(instructorId);
  }

  @Get('instructors/:instructorId/settlements')
  @MemberHasPermission({ permissions: { finance: ['read'] } })
  getSettlementsForInstructor(
    @Session() session: UserSession,
    @Param('instructorId') instructorId: string,
    @Query() query: PaginationQueryDto,
  ) {
    this.assertAdmin(session);
    return this.financeService.getSettlementHistory(instructorId, query);
  }

  @Get('instructors/:instructorId/next-payout')
  @MemberHasPermission({ permissions: { finance: ['read'] } })
  getPayoutPreview(
    @Session() session: UserSession,
    @Param('instructorId') instructorId: string,
  ) {
    this.assertAdmin(session);
    return this.financeService.getPayoutPreview(instructorId);
  }

  @Post('instructors/:instructorId/release')
  @MemberHasPermission({ permissions: { finance: ['update'] } })
  releasePayment(
    @Param('instructorId') instructorId: string,
    @Session() session: UserSession,
  ) {
    return this.financeService.releasePayment(instructorId, session.user.id);
  }

  @Post('adjustments')
  @MemberHasPermission({ permissions: { finance: ['update'] } })
  createAdjustment(
    @Session() session: UserSession,
    @Body() dto: CreateAdjustmentDto,
  ) {
    this.assertAdmin(session);
    return this.financeService.createAdjustment(dto, session.user.id);
  }

  private async ownScope<T extends DaybookQueryDto>(
    session: UserSession,
    query: T,
  ): Promise<T> {
    const instructorId =
      await this.instructorContext.resolveInstructorId(session);
    return { ...query, instructorId };
  }

  private assertAdmin(session: UserSession) {
    if (!this.authorizationService.isAdmin(session)) {
      throw new ForbiddenException('Only platform admins can view this');
    }
  }
}

const INSTRUCTOR_EXPORT_COLUMNS = [
  'occurredAt',
  'type',
  'direction',
  'courseTitle',
  'moduleTitle',
  'studentName',
  'grossAmount',
  'splitPercentage',
  'amount',
  'runningBalance',
  'isSettled',
  'note',
];

const ADMIN_EXPORT_COLUMNS = [
  'occurredAt',
  'type',
  'direction',
  'instructorName',
  'courseTitle',
  'moduleTitle',
  'studentName',
  'grossAmount',
  'splitPercentage',
  'amount',
  'settlementId',
  'transactionId',
  'note',
];
