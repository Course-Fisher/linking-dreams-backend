import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Query,
  Res,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import type { Response } from 'express';

import { AuthorizationService } from '@shared/authorization.service';
import { InstructorContextService } from '@shared/instructor-context.service';
import { TransactionsService } from './transactions.service';
import { TransactionsQueryDto } from './dto/transactions-query.dto';

@Controller('transactions')
export class TransactionsController {
  constructor(
    private readonly transactionsService: TransactionsService,
    private readonly authorizationService: AuthorizationService,
    private readonly instructorContext: InstructorContextService,
  ) {}

  @Get('my')
  async findMyTransactions(
    @Session() session: UserSession,
    @Query() query: TransactionsQueryDto,
  ) {
    return this.transactionsService.findAll(session, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get()
  @MemberHasPermission({ permissions: { transactions: ['read'] } })
  async findAll(
    @Session() session: UserSession,
    @Query() query: TransactionsQueryDto,
  ) {
    const params = {
      status: query.status,
      page: query.page ?? 1,
      limit: query.limit,
    };
    if (this.authorizationService.isAdmin(session)) {
      return this.transactionsService.findAllForAdmin(params);
    }
    return this.transactionsService.findAllForInstructor(session, params);
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    if (this.authorizationService.isAdmin(session)) {
      return this.transactionsService.findOneForAdmin(id);
    }
    const instructorId =
      await this.instructorContext.tryResolveInstructorId(session);
    if (instructorId !== null) {
      return this.transactionsService.findOneForInstructor(id, session);
    }
    return this.transactionsService.findOne(id, session);
  }

  @Get(':id/invoice')
  async getInvoice(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
    @Res() res: Response,
  ) {
    const pdf = await this.transactionsService.getInvoicePdf(id, session);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="invoice-${id}.pdf"`,
      'Content-Length': pdf.length,
    });
    res.send(pdf);
  }
}
