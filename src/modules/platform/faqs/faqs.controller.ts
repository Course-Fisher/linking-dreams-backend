import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  MemberHasPermission,
  OptionalAuth,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { ReorderDto } from '@dto/reorder.dto';
import { AuthorizationService } from '@shared/authorization.service';
import { FaqsService } from './faqs.service';
import { CreateFaqDto } from './dto/create-faq.dto';
import { FaqsQueryDto } from './dto/faqs-query.dto';
import { UpdateFaqDto } from './dto/update-faq.dto';

@ApiTags('FAQs')
@OptionalAuth()
@Controller('faqs')
export class FaqsController {
  constructor(
    private readonly faqsService: FaqsService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  @ApiExcludeEndpoint()
  @Post()
  @MemberHasPermission({ permissions: { faqs: ['create'] } })
  create(@Body() createFaqDto: CreateFaqDto) {
    return this.faqsService.create(createFaqDto);
  }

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

  @ApiExcludeEndpoint()
  @Patch('reorder')
  @MemberHasPermission({ permissions: { faqs: ['update'] } })
  reorder(@Body() reorderDto: ReorderDto) {
    return this.faqsService.reorder(reorderDto.orders);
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

  @ApiExcludeEndpoint()
  @Patch(':id')
  @MemberHasPermission({ permissions: { faqs: ['update'] } })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateFaqDto: UpdateFaqDto,
  ) {
    return this.faqsService.update(id, updateFaqDto);
  }

  @ApiExcludeEndpoint()
  @Delete(':id')
  @MemberHasPermission({ permissions: { faqs: ['delete'] } })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.faqsService.remove(id);
  }
}
