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
import { AdvertisementsService } from './advertisements.service';
import { AdvertisementsQueryDto } from './dto/advertisements-query.dto';
import { CreateAdvertisementDto } from './dto/create-advertisement.dto';
import { UpdateAdvertisementDto } from './dto/update-advertisement.dto';

@ApiExcludeController()
@Controller('admin/advertisements')
export class AdminAdvertisementsController {
  constructor(private readonly advertisementsService: AdvertisementsService) {}

  @Post()
  @MemberHasPermission({ permissions: { advertisements: ['create'] } })
  @UseInterceptors(FileInterceptor('image', IMAGE_UPLOAD_OPTIONS))
  create(
    @Body() createAdvertisementDto: CreateAdvertisementDto,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    return this.advertisementsService.create(createAdvertisementDto, image);
  }

  @Get()
  @MemberHasPermission({ permissions: { advertisements: ['read'] } })
  findAll(@Query() query: AdvertisementsQueryDto) {
    return this.advertisementsService.findAllForAdmin(query);
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { advertisements: ['read'] } })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.advertisementsService.findOneForAdmin(id);
  }

  @Patch(':id')
  @MemberHasPermission({ permissions: { advertisements: ['update'] } })
  @UseInterceptors(FileInterceptor('image', IMAGE_UPLOAD_OPTIONS))
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateAdvertisementDto: UpdateAdvertisementDto,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    return this.advertisementsService.update(id, updateAdvertisementDto, image);
  }

  @Delete(':id')
  @MemberHasPermission({ permissions: { advertisements: ['delete'] } })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.advertisementsService.remove(id);
  }
}
