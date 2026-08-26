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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { MemberHasPermission } from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { IMAGE_UPLOAD_OPTIONS } from '@utils/upload.util';
import { BannersService } from './banners.service';
import { BannersQueryDto } from './dto/banners-query.dto';
import { CreateBannerDto } from './dto/create-banner.dto';
import { UpdateBannerDto } from './dto/update-banner.dto';

@ApiExcludeController()
@Controller('admin/banners')
export class AdminBannersController {
  constructor(private readonly bannersService: BannersService) {}

  @Post()
  @MemberHasPermission({ permissions: { banners: ['create'] } })
  @UseInterceptors(FileInterceptor('image', IMAGE_UPLOAD_OPTIONS))
  create(
    @Body() createBannerDto: CreateBannerDto,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    return this.bannersService.create(createBannerDto, image);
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
  @UseInterceptors(FileInterceptor('image', IMAGE_UPLOAD_OPTIONS))
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateBannerDto: UpdateBannerDto,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    return this.bannersService.update(id, updateBannerDto, image);
  }

  @Delete(':id')
  @MemberHasPermission({ permissions: { banners: ['delete'] } })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.bannersService.remove(id);
  }
}
