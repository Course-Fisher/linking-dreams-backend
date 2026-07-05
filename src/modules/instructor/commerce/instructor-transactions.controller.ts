import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { TransactionsService } from '../../commerce/transactions/transactions.service';
import { TransactionsQueryDto } from '../../commerce/transactions/dto/transactions-query.dto';
import { VerifyTransactionDto } from '../../commerce/transactions/dto/verify-transaction.dto';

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

  @Patch(':id/verify')
  @MemberHasPermission({ permissions: { transactions: ['update'] } })
  verify(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: VerifyTransactionDto,
    @Session() session: UserSession,
  ) {
    return this.transactionsService.verify(id, dto, session);
  }
}
