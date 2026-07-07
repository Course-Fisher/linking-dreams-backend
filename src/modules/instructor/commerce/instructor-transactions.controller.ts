import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { TransactionsService } from '@modules/commerce/transactions/transactions.service';
import { TransactionsQueryDto } from '@modules/commerce/transactions/dto/transactions-query.dto';

@Controller('instructor/transactions')
export class InstructorTransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Get()
  @MemberHasPermission({ permissions: { transactions: ['read'] } })
  findAll(
    @Session() session: UserSession,
    @Query() query: TransactionsQueryDto,
  ) {
    return this.transactionsService.findAllForInstructor(session, {
      status: query.status,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { transactions: ['read'] } })
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.transactionsService.findOneForInstructor(id, session);
  }
}
