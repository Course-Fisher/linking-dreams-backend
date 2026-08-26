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
import { ApiExcludeController } from '@nestjs/swagger';

import { MemberScopeService } from '@shared/member-scope.service';
import { TransactionsService } from './transactions.service';
import { TransactionsQueryDto } from './dto/transactions-query.dto';
import { ReviewTransactionDto } from './dto/review-transaction.dto';
import { UpdateTransactionDto } from './dto/update-transaction.dto';

@ApiExcludeController()
@Controller('admin/transactions')
export class AdminTransactionsController {
  constructor(
    private readonly transactionsService: TransactionsService,
    private readonly memberScope: MemberScopeService,
  ) {}

  @Get()
  @MemberHasPermission({ permissions: { transactions: ['read'] } })
  async findAll(
    @Session() session: UserSession,
    @Query() query: TransactionsQueryDto,
  ) {
    return this.transactionsService.findAllForAdmin({
      ...query,
      page: query.page ?? 1,
      scopedCourseIds: this.memberScope.courseIdsWhere(
        await this.memberScope.courseCondition(session),
      ),
    });
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { transactions: ['read'] } })
  async findOne(@Param('id', ParseIntPipe) id: number) {
    return this.transactionsService.findOneForAdmin(id);
  }

  @Patch(':id')
  @MemberHasPermission({ permissions: { transactions: ['update'] } })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTransactionDto,
    @Session() session: UserSession,
  ) {
    return this.transactionsService.update(id, dto, session);
  }

  @Patch(':id/review')
  @MemberHasPermission({ permissions: { transactions: ['update'] } })
  async review(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewTransactionDto,
    @Session() session: UserSession,
  ) {
    return this.transactionsService.reviewTransaction(id, session, dto);
  }
}
