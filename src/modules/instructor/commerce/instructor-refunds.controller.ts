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

import { RefundsService } from '@modules/commerce/refunds/refunds.service';
import { RefundsQueryDto } from '@modules/commerce/refunds/dto/refunds-query.dto';
import { ReviewRefundDto } from '@modules/commerce/refunds/dto/review-refund.dto';

@Controller('instructor/refunds')
export class InstructorRefundsController {
  constructor(private readonly refundsService: RefundsService) {}

  @Get()
  @MemberHasPermission({ permissions: { refunds: ['read'] } })
  findAll(@Session() session: UserSession, @Query() query: RefundsQueryDto) {
    return this.refundsService.findAllForInstructor(session, query);
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { refunds: ['read'] } })
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.refundsService.findOneForInstructor(id, session);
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
