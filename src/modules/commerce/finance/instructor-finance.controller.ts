import {
  Controller,
  Get,
  Header,
  Param,
  ParseIntPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { InstructorContextService } from '@shared/instructor-context.service';
import { PermissionGuard } from '@shared/permission.guard';
import { PaginationQueryDto } from '@dto/pagination.dto';
import { FinanceService } from './finance.service';
import {
  DaybookQueryDto,
  FinanceDateRangeDto,
  SettlementsQueryDto,
} from './dto/finance-query.dto';
import { INSTRUCTOR_EXPORT_COLUMNS, toCsv } from './finance-csv.util';

@ApiExcludeController()
@Controller('instructor/finance')
@UseGuards(PermissionGuard)
export class InstructorFinanceController {
  constructor(
    private readonly financeService: FinanceService,
    private readonly instructorContext: InstructorContextService,
  ) {}

  @Get('overview')
  @RequirePermission({ finance: ['read'] })
  async getOverview(@Session() session: UserSession) {
    const instructorId = this.instructorContext.resolveInstructorId(session);
    return this.financeService.getInstructorBalance(instructorId);
  }

  @Get('overview/next-payout')
  @RequirePermission({ finance: ['read'] })
  async getOwnPayoutPreview(@Session() session: UserSession) {
    const instructorId = this.instructorContext.resolveInstructorId(session);
    return this.financeService.getPayoutPreview(instructorId);
  }

  @Get('earnings')
  @RequirePermission({ finance: ['read'] })
  async getOwnEarnings(
    @Session() session: UserSession,
    @Query() query: FinanceDateRangeDto,
  ) {
    const instructorId = this.instructorContext.resolveInstructorId(session);
    return this.financeService.getInstructorEarnings(instructorId, query);
  }

  @Get('balance-history')
  @RequirePermission({ finance: ['read'] })
  async getOwnBalanceHistory(
    @Session() session: UserSession,
    @Query() query: FinanceDateRangeDto,
  ) {
    const instructorId = this.instructorContext.resolveInstructorId(session);
    return this.financeService.getInstructorBalanceHistory(instructorId, query);
  }

  @Get('settlements')
  @RequirePermission({ finance: ['read'] })
  async getSettlements(
    @Session() session: UserSession,
    @Query() query: SettlementsQueryDto,
  ) {
    const instructorId = this.instructorContext.resolveInstructorId(session);
    return this.financeService.getSettlementHistory(instructorId, query);
  }

  @Get('settlements/:settlementId/entries')
  @RequirePermission({ finance: ['read'] })
  async getOwnSettlementEntries(
    @Session() session: UserSession,
    @Param('settlementId', ParseIntPipe) settlementId: number,
    @Query() query: PaginationQueryDto,
  ) {
    return this.financeService.getDaybook(
      session,
      this.ownScope(session, { ...query, settlementId }),
    );
  }

  @Get('statement')
  @RequirePermission({ finance: ['read'] })
  async getOwnStatement(
    @Session() session: UserSession,
    @Query() query: DaybookQueryDto,
  ) {
    return this.financeService.getDaybook(
      session,
      this.ownScope(session, query),
    );
  }

  @Get('statement/summary')
  @RequirePermission({ finance: ['read'] })
  async getOwnStatementSummary(
    @Session() session: UserSession,
    @Query() query: DaybookQueryDto,
  ) {
    return this.financeService.getDaybookSummary(
      session,
      this.ownScope(session, query),
    );
  }

  @Get('statement/export')
  @RequirePermission({ finance: ['read'] })
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="statement.csv"')
  async exportOwnStatement(
    @Session() session: UserSession,
    @Query() query: DaybookQueryDto,
  ) {
    const rows = await this.financeService.exportDaybook(
      session,
      this.ownScope(session, query),
    );
    return toCsv(rows, INSTRUCTOR_EXPORT_COLUMNS);
  }

  private ownScope<T extends DaybookQueryDto>(
    session: UserSession,
    query: T,
  ): T {
    const instructorId = this.instructorContext.resolveInstructorId(session);
    return { ...query, instructorId };
  }
}
