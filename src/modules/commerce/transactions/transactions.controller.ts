import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';

import { AuthorizationService } from '@shared/authorization.service';
import { MemberScopeService } from '@shared/member-scope.service';
import { InstructorContextService } from '@shared/instructor-context.service';
import { TransactionsService } from './transactions.service';
import { TransactionsQueryDto } from './dto/transactions-query.dto';
import { CreatePaymentProofDto } from './dto/create-payment-proof.dto';
import { ReviewTransactionDto } from './dto/review-transaction.dto';
import { UpdateTransactionDto } from './dto/update-transaction.dto';

@ApiTags('Transactions')
@ApiBearerAuth()
@Controller('transactions')
export class TransactionsController {
  constructor(
    private readonly transactionsService: TransactionsService,
    private readonly authorizationService: AuthorizationService,
    private readonly instructorContext: InstructorContextService,
    private readonly memberScope: MemberScopeService,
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

  @ApiExcludeEndpoint()
  @Get()
  @MemberHasPermission({ permissions: { transactions: ['read'] } })
  async findAll(
    @Session() session: UserSession,
    @Query() query: TransactionsQueryDto,
  ) {
    const params = { ...query, page: query.page ?? 1 };
    if (this.authorizationService.isAdmin(session)) {
      return this.transactionsService.findAllForAdmin({
        ...params,
        scopedCourseIds: this.memberScope.courseIdsWhere(
          await this.memberScope.courseCondition(session),
        ),
      });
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

  @Post(':id/payment-proof')
  @UseInterceptors(FileInterceptor('file'))
  async submitPaymentProof(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: CreatePaymentProofDto,
    @Session() session: UserSession,
  ) {
    return this.transactionsService.submitPaymentProof(id, session, dto, file);
  }

  @ApiExcludeEndpoint()
  @Patch(':id')
  @MemberHasPermission({ permissions: { transactions: ['update'] } })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTransactionDto,
    @Session() session: UserSession,
  ) {
    return this.transactionsService.update(id, dto, session);
  }

  @ApiExcludeEndpoint()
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
