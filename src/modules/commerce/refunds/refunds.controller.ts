import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { RefundsService } from './refunds.service';
import { CreateRefundRequestDto } from './dto/create-refund-request.dto';
import { RefundsQueryDto } from './dto/refunds-query.dto';

@ApiTags('Refunds')
@ApiBearerAuth()
@Controller('refunds')
export class RefundsController {
  constructor(private readonly refundsService: RefundsService) {}

  @Post()
  create(@Body() dto: CreateRefundRequestDto, @Session() session: UserSession) {
    return this.refundsService.createRequest(dto, session);
  }

  @Get()
  findAll(@Query() query: RefundsQueryDto, @Session() session: UserSession) {
    return this.refundsService.findAllForStudent(session, query);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.refundsService.findOneForStudent(id, session);
  }
}
