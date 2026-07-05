import { Controller, Get, Param, Post, Query } from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { FinanceService } from '../../commerce/finance/finance.service';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

@Controller('admin/finance')
export class AdminFinanceController {
  constructor(private readonly financeService: FinanceService) {}

  @Get('instructors')
  @MemberHasPermission({ permissions: { finance: ['read'] } })
  getInstructorBalances(@Query() query: PaginationQueryDto) {
    return this.financeService.getInstructorBalances(query);
  }

  @Get('instructors/:instructorId')
  @MemberHasPermission({ permissions: { finance: ['read'] } })
  getInstructorBalance(@Param('instructorId') instructorId: string) {
    return this.financeService.getInstructorBalance(instructorId);
  }

  @Get('instructors/:instructorId/settlements')
  @MemberHasPermission({ permissions: { finance: ['read'] } })
  getSettlements(
    @Param('instructorId') instructorId: string,
    @Query() query: PaginationQueryDto,
  ) {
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
}
