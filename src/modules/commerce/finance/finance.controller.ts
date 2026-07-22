import {
  Controller,
  ForbiddenException,
  Get,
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
  DaybookQueryDto,
  FinanceRangeQueryDto,
} from './dto/finance-query.dto';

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

  @Get('daybook')
  @MemberHasPermission({ permissions: { finance: ['read'] } })
  getDaybook(@Session() session: UserSession, @Query() query: DaybookQueryDto) {
    this.assertAdmin(session);
    return this.financeService.getDaybook(query);
  }

  @Get('ledger')
  @MemberHasPermission({ permissions: { finance: ['read'] } })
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

  @Post('instructors/:instructorId/release')
  @MemberHasPermission({ permissions: { finance: ['update'] } })
  releasePayment(
    @Param('instructorId') instructorId: string,
    @Session() session: UserSession,
  ) {
    return this.financeService.releasePayment(instructorId, session.user.id);
  }

  private assertAdmin(session: UserSession) {
    if (!this.authorizationService.isAdmin(session)) {
      throw new ForbiddenException('Only platform admins can view this');
    }
  }
}
