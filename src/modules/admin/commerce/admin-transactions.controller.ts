import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { TransactionsService } from '../../commerce/transactions/transactions.service';
import { TransactionsQueryDto } from '../../commerce/transactions/dto/transactions-query.dto';
import { VerifyTransactionDto } from '../../commerce/transactions/dto/verify-transaction.dto';

@Controller('admin/transactions')
export class AdminTransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Get()
  @MemberHasPermission({ permissions: { transactions: ['read'] } })
  findAll(@Query() query: TransactionsQueryDto) {
    return this.transactionsService.findAllForAdmin({
      status: query.status,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { transactions: ['read'] } })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.transactionsService.findOneForAdmin(id);
  }

  @Patch(':id/verify')
  @MemberHasPermission({ permissions: { transactions: ['update'] } })
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  verify(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: VerifyTransactionDto,
    @Session() session: UserSession,
  ) {
    return this.transactionsService.verify(id, dto, session);
  }
}
