import { Controller, Get, Query } from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { FinanceService } from '../../commerce/finance/finance.service';
import { InstructorContextService } from '../../../common/shared/instructor-context.service';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

@Controller('instructor/finance')
export class InstructorFinanceController {
  constructor(
    private readonly financeService: FinanceService,
    private readonly instructorContext: InstructorContextService,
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
}
