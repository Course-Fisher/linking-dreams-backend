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
import { RefundsService } from './refunds.service';
import { RefundsQueryDto } from './dto/refunds-query.dto';
import { RefundProofDto } from './dto/refund-proof.dto';
import { ReviewRefundDto } from './dto/review-refund.dto';

@ApiExcludeController()
@Controller('instructor/refunds')
@UseGuards(PermissionGuard)
export class InstructorRefundsController {
  constructor(private readonly refundsService: RefundsService) {}

  @Get()
  @RequirePermission({ refunds: ['read'] })
  async findAll(
    @Session() session: UserSession,
    @Query() query: RefundsQueryDto,
  ) {
    return this.refundsService.findAllForInstructor(session, query);
  }

  @Get(':id')
  @RequirePermission({ refunds: ['read'] })
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.refundsService.findOneForInstructor(id, session);
  }

  @Patch(':id/proof')
  @RequirePermission({ refunds: ['update'] })
  attachProof(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RefundProofDto,
    @Session() session: UserSession,
  ) {
    return this.refundsService.attachProof(id, dto.proofImage, session);
  }

  @Patch(':id/review')
  @RequirePermission({ refunds: ['update'] })
  review(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewRefundDto,
    @Session() session: UserSession,
  ) {
    return this.refundsService.review(id, dto, session);
  }
}
