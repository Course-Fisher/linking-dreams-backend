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

@Controller('admin/refunds')
export class AdminRefundsController {
  constructor(private readonly refundsService: RefundsService) {}

  @Get()
  @MemberHasPermission({ permissions: { refunds: ['read'] } })
  findAll(@Query() query: RefundsQueryDto) {
    return this.refundsService.findAllForAdmin(query);
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { refunds: ['read'] } })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.refundsService.findOneForAdmin(id);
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
