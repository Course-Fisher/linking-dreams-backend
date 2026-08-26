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
import { MemberHasPermission } from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { ReorderDto } from '@dto/reorder.dto';
import { FaqsService } from './faqs.service';
import { CreateFaqDto } from './dto/create-faq.dto';
import { FaqsQueryDto } from './dto/faqs-query.dto';
import { UpdateFaqDto } from './dto/update-faq.dto';

@ApiExcludeController()
@Controller('admin/faqs')
export class AdminFaqsController {
  constructor(private readonly faqsService: FaqsService) {}

  @Post()
  @MemberHasPermission({ permissions: { faqs: ['create'] } })
  create(@Body() createFaqDto: CreateFaqDto) {
    return this.faqsService.create(createFaqDto);
  }

  @Get()
  @MemberHasPermission({ permissions: { faqs: ['read'] } })
  findAll(@Query() query: FaqsQueryDto) {
    return this.faqsService.findAllForAdmin(query);
  }

  @Get('categories')
  @MemberHasPermission({ permissions: { faqs: ['read'] } })
  findCategories() {
    return this.faqsService.findCategories(true);
  }

  @Patch('reorder')
  @MemberHasPermission({ permissions: { faqs: ['update'] } })
  reorder(@Body() reorderDto: ReorderDto) {
    return this.faqsService.reorder(reorderDto.orders);
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { faqs: ['read'] } })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.faqsService.findOneForAdmin(id);
  }

  @Patch(':id')
  @MemberHasPermission({ permissions: { faqs: ['update'] } })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateFaqDto: UpdateFaqDto,
  ) {
    return this.faqsService.update(id, updateFaqDto);
  }

  @Delete(':id')
  @MemberHasPermission({ permissions: { faqs: ['delete'] } })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.faqsService.remove(id);
  }
}
