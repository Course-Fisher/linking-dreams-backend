import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Inject,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';
import { and, eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { MemberScopeService } from '@shared/member-scope.service';
import { PaginationQueryDto } from '@dto/pagination.dto';
import { FinanceService } from './finance.service';
import {
  CreateAdjustmentDto,
  DaybookQueryDto,
  FinanceDateRangeDto,
  SettlementsQueryDto,
  FinanceRangeQueryDto,
  ReleasePaymentDto,
} from './dto/finance-query.dto';
import { ADMIN_EXPORT_COLUMNS, toCsv } from './finance-csv.util';

@ApiExcludeController()
@Controller('admin/finance')
export class AdminFinanceController {
  constructor(
    private readonly financeService: FinanceService,
    private readonly memberScope: MemberScopeService,
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  @Get('daybook')
  @MemberHasPermission({ permissions: { finance_daybook: ['read'] } })
  getDaybook(@Session() session: UserSession, @Query() query: DaybookQueryDto) {
    return this.financeService.getDaybook(session, query);
  }

  @Get('daybook/summary')
  @MemberHasPermission({ permissions: { finance_daybook: ['read'] } })
  getDaybookSummary(
    @Session() session: UserSession,
    @Query() query: DaybookQueryDto,
  ) {
    return this.financeService.getDaybookSummary(session, query);
  }

  @Get('daybook/export')
  @MemberHasPermission({ permissions: { finance_daybook: ['read'] } })
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="daybook.csv"')
  async exportDaybook(
    @Session() session: UserSession,
    @Query() query: DaybookQueryDto,
  ) {
    const rows = await this.financeService.exportDaybook(session, query);
    return toCsv(rows, ADMIN_EXPORT_COLUMNS);
  }

  @Get('ledger')
  @MemberHasPermission({ permissions: { finance_ledger: ['read'] } })
  getLedger(
    @Session() session: UserSession,
    @Query() query: FinanceRangeQueryDto,
  ) {
    return this.financeService.getLedger(session, query);
  }

  @Get('instructors')
  @MemberHasPermission({ permissions: { finance: ['read'] } })
  getInstructorBalances(
    @Session() session: UserSession,
    @Query() query: FinanceRangeQueryDto,
  ) {
    return this.financeService.getInstructorBalances(session, query);
  }

  @Get('instructors/:instructorId')
  @MemberHasPermission({ permissions: { finance: ['read'] } })
  async getInstructorBalance(
    @Session() session: UserSession,
    @Param('instructorId') instructorId: string,
  ) {
    await this.assertInstructorInScope(session, instructorId);
    return this.financeService.getInstructorBalance(instructorId);
  }

  @Get('instructors/:instructorId/settlements')
  @MemberHasPermission({ permissions: { finance: ['read'] } })
  async getSettlementsForInstructor(
    @Session() session: UserSession,
    @Param('instructorId') instructorId: string,
    @Query() query: SettlementsQueryDto,
  ) {
    await this.assertInstructorInScope(session, instructorId);
    return this.financeService.getSettlementHistory(instructorId, query);
  }

  @Get('instructors/:instructorId/settlements/:settlementId/entries')
  @MemberHasPermission({ permissions: { finance: ['read'] } })
  async getSettlementEntriesForInstructor(
    @Session() session: UserSession,
    @Param('instructorId') instructorId: string,
    @Param('settlementId', ParseIntPipe) settlementId: number,
    @Query() query: PaginationQueryDto,
  ) {
    await this.assertInstructorInScope(session, instructorId);
    return this.financeService.getDaybook(session, {
      ...query,
      instructorId,
      settlementId,
    });
  }

  @Get('instructors/:instructorId/next-payout')
  @MemberHasPermission({ permissions: { finance: ['read'] } })
  async getPayoutPreview(
    @Session() session: UserSession,
    @Param('instructorId') instructorId: string,
  ) {
    await this.assertInstructorInScope(session, instructorId);
    return this.financeService.getPayoutPreview(instructorId);
  }

  @Get('instructors/:instructorId/earnings')
  @MemberHasPermission({ permissions: { finance: ['read'] } })
  async getInstructorEarnings(
    @Session() session: UserSession,
    @Param('instructorId') instructorId: string,
    @Query() query: FinanceDateRangeDto,
  ) {
    await this.assertInstructorInScope(session, instructorId);
    return this.financeService.getInstructorEarnings(instructorId, query);
  }

  @Get('instructors/:instructorId/balance-history')
  @MemberHasPermission({ permissions: { finance: ['read'] } })
  async getInstructorBalanceHistory(
    @Session() session: UserSession,
    @Param('instructorId') instructorId: string,
    @Query() query: FinanceDateRangeDto,
  ) {
    await this.assertInstructorInScope(session, instructorId);
    return this.financeService.getInstructorBalanceHistory(instructorId, query);
  }

  @Post('instructors/:instructorId/release')
  @MemberHasPermission({ permissions: { finance: ['update'] } })
  async releasePayment(
    @Param('instructorId') instructorId: string,
    @Body() dto: ReleasePaymentDto,
    @Session() session: UserSession,
  ) {
    await this.assertInstructorInScope(session, instructorId);
    return this.financeService.releasePayment(
      instructorId,
      session.user.id,
      dto,
    );
  }

  @Post('adjustments')
  @MemberHasPermission({ permissions: { finance: ['update'] } })
  async createAdjustment(
    @Session() session: UserSession,
    @Body() dto: CreateAdjustmentDto,
  ) {
    await this.assertInstructorInScope(session, dto.instructorId);
    return this.financeService.createAdjustment(dto, session.user.id);
  }

  private async assertInstructorInScope(
    session: UserSession,
    instructorId: string,
  ) {
    const condition = await this.memberScope.courseCondition(session);
    if (!condition) return;

    const [taught] = await this.database
      .select({ id: schema.courses.id })
      .from(schema.courses)
      .where(and(eq(schema.courses.teacherId, instructorId), condition))
      .limit(1);
    if (!taught) throw new ForbiddenException('errors.forbidden');
  }
}
