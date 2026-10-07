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
import { RefundsService } from './refunds.service';
import { RefundsQueryDto } from './dto/refunds-query.dto';
import { RefundProofDto } from './dto/refund-proof.dto';
import { ReviewRefundDto } from './dto/review-refund.dto';

@ApiExcludeController()
@Controller('admin/refunds')
export class AdminRefundsController {
  constructor(
    private readonly refundsService: RefundsService,
    private readonly memberScope: MemberScopeService,
  ) {}

  @Get()
  @MemberHasPermission({ permissions: { refunds: ['read'] } })
  async findAll(
    @Session() session: UserSession,
    @Query() query: RefundsQueryDto,
  ) {
    return this.refundsService.findAllForAdmin({
      ...query,
      scopedTransactionIds: this.memberScope.transactionIdsWhere(
        await this.memberScope.courseCondition(session),
      ),
    });
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { refunds: ['read'] } })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.refundsService.findOneForAdmin(id);
  }

  @Patch(':id/proof')
  @MemberHasPermission({ permissions: { refunds: ['update'] } })
  attachProof(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RefundProofDto,
    @Session() session: UserSession,
  ) {
    return this.refundsService.attachProof(id, dto.proofImage, session);
  }

  @Patch(':id/review')
  @MemberHasPermission({ permissions: { refunds: ['update'] } })
  review(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewRefundDto,
    @Session() session: UserSession,
  ) {
    return this.refundsService.review(id, dto, session);
  }
}
