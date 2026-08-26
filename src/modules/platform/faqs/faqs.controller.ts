import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import {
  OptionalAuth,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiTags } from '@nestjs/swagger';

import { AuthorizationService } from '@shared/authorization.service';
import { FaqsService } from './faqs.service';
import { FaqsQueryDto } from './dto/faqs-query.dto';

@ApiTags('FAQs')
@OptionalAuth()
@Controller('faqs')
export class FaqsController {
  constructor(
    private readonly faqsService: FaqsService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  @Get()
  findAll(
    @Session() session: UserSession | null,
    @Query() query: FaqsQueryDto,
  ) {
    if (session && this.authorizationService.isAdmin(session)) {
      return this.faqsService.findAllForAdmin(query);
    }
    return this.faqsService.findAllForUser(query);
  }

  @Get('categories')
  findCategories(@Session() session: UserSession | null) {
    return this.faqsService.findCategories(
      !!session && this.authorizationService.isAdmin(session),
    );
  }

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession | null,
  ) {
    if (session && this.authorizationService.isAdmin(session)) {
      return this.faqsService.findOneForAdmin(id);
    }
    return this.faqsService.findOne(id);
  }
}
