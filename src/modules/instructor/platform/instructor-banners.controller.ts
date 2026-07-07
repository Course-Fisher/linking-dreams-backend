import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { MemberHasPermission } from '@thallesp/nestjs-better-auth';

import { BannersService } from '@modules/platform/banners/banners.service';
import { BannersQueryDto } from '@modules/platform/banners/dto/banners-query.dto';

@Controller('instructor/banners')
@MemberHasPermission({ permissions: { banners: ['read'] } })
export class InstructorBannersController {
  constructor(private readonly bannersService: BannersService) {}

  @Get()
  findAll(@Query() query: BannersQueryDto) {
    return this.bannersService.findAllForUser(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.bannersService.findOneForInstructor(id);
  }
}
