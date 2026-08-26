import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { PermissionGuard } from '@shared/permission.guard';
import { TransactionsService } from './transactions.service';
import { TransactionsQueryDto } from './dto/transactions-query.dto';
import { ReviewTransactionDto } from './dto/review-transaction.dto';
import { UpdateTransactionDto } from './dto/update-transaction.dto';

@ApiExcludeController()
@Controller('instructor/transactions')
@UseGuards(PermissionGuard)
export class InstructorTransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Get()
  @RequirePermission({ transactions: ['read'] })
  async findAll(
    @Session() session: UserSession,
    @Query() query: TransactionsQueryDto,
  ) {
    return this.transactionsService.findAllForInstructor(session, {
      ...query,
      page: query.page ?? 1,
    });
  }

  @Get(':id')
  @RequirePermission({ transactions: ['read'] })
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.transactionsService.findOneForInstructor(id, session);
  }

  @Patch(':id')
  @RequirePermission({ transactions: ['update'] })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTransactionDto,
    @Session() session: UserSession,
  ) {
    return this.transactionsService.update(id, dto, session);
  }

  @Patch(':id/review')
  @RequirePermission({ transactions: ['update'] })
  async review(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewTransactionDto,
    @Session() session: UserSession,
  ) {
    return this.transactionsService.reviewTransaction(id, session, dto);
  }
}
