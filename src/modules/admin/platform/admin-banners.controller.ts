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

import { BannersService } from '@modules/platform/banners/banners.service';
import { BannersQueryDto } from '@modules/platform/banners/dto/banners-query.dto';
import { CreateBannerDto } from '@modules/platform/banners/dto/create-banner.dto';
import { UpdateBannerDto } from '@modules/platform/banners/dto/update-banner.dto';

@Controller('admin/banners')
export class AdminBannersController {
  constructor(private readonly bannersService: BannersService) {}

  @Post()
  @MemberHasPermission({ permissions: { banners: ['create'] } })
  create(@Body() createBannerDto: CreateBannerDto) {
    return this.bannersService.create(createBannerDto);
  }

  @Get()
  @MemberHasPermission({ permissions: { banners: ['read'] } })
  findAll(@Query() query: BannersQueryDto) {
    return this.bannersService.findAllForAdmin(query);
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { banners: ['read'] } })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.bannersService.findOneForAdmin(id);
  }

  @Patch(':id')
  @MemberHasPermission({ permissions: { banners: ['update'] } })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateBannerDto: UpdateBannerDto,
  ) {
    return this.bannersService.update(id, updateBannerDto);
  }

  @Delete(':id')
  @MemberHasPermission({ permissions: { banners: ['delete'] } })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.bannersService.remove(id);
  }
}
