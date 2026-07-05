import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { OptionalAuth } from '@thallesp/nestjs-better-auth';

import { BannersService } from './banners.service';
import { BannersQueryDto } from './dto/banners-query.dto';

@OptionalAuth()
@Controller('banners')
export class BannersController {
  constructor(private readonly bannersService: BannersService) {}

  @Get()
  async findAll(@Query() query: BannersQueryDto) {
    return this.bannersService.findAllForUser(query);
  }

  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number) {
    return this.bannersService.findOne(id);
  }
}
