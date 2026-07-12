import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { AuthorizationService } from '@shared/authorization.service';
import { RefundsService } from './refunds.service';
import { CreateRefundRequestDto } from './dto/create-refund-request.dto';
import { RefundsQueryDto } from './dto/refunds-query.dto';
import { ReviewRefundDto } from './dto/review-refund.dto';

@Controller('refunds')
export class RefundsController {
  constructor(
    private readonly refundsService: RefundsService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  @Post()
  create(@Body() dto: CreateRefundRequestDto, @Session() session: UserSession) {
    return this.refundsService.createRequest(dto, session);
  }

  @Get()
  @MemberHasPermission({ permissions: { refunds: ['read'] } })
  findAll(@Session() session: UserSession, @Query() query: RefundsQueryDto) {
    if (this.authorizationService.isAdmin(session)) {
      return this.refundsService.findAllForAdmin(query);
    }
    return this.refundsService.findAllForInstructor(session, query);
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { refunds: ['read'] } })
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    if (this.authorizationService.isAdmin(session)) {
      return this.refundsService.findOneForAdmin(id);
    }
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
