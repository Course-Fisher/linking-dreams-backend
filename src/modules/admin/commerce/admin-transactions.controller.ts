import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { MemberHasPermission } from '@thallesp/nestjs-better-auth';

import { TransactionsService } from '@modules/commerce/transactions/transactions.service';
import { TransactionsQueryDto } from '@modules/commerce/transactions/dto/transactions-query.dto';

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
}
