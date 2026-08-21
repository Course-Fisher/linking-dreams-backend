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
import {
  MemberHasPermission,
  OptionalAuth,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { AuthorizationService } from '@shared/authorization.service';
import { IMAGE_UPLOAD_OPTIONS } from '@utils/upload.util';
import { AdvertisementsService } from './advertisements.service';
import { AdvertisementsQueryDto } from './dto/advertisements-query.dto';
import { CreateAdvertisementDto } from './dto/create-advertisement.dto';
import { UpdateAdvertisementDto } from './dto/update-advertisement.dto';

@ApiTags('Advertisements')
@OptionalAuth()
@Controller('advertisements')
export class AdvertisementsController {
  constructor(
    private readonly advertisementsService: AdvertisementsService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  @ApiExcludeEndpoint()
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
  async findAll(
    @Session() session: UserSession | null,
    @Query() query: AdvertisementsQueryDto,
  ) {
    if (session && this.authorizationService.isAdmin(session)) {
      return this.advertisementsService.findAllForAdmin(query);
    }
    return this.advertisementsService.findAllForUser(query);
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession | null,
  ) {
    if (session && this.authorizationService.isAdmin(session)) {
      return this.advertisementsService.findOneForAdmin(id);
    }
    return this.advertisementsService.findOne(id);
  }

  @ApiExcludeEndpoint()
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

  @ApiExcludeEndpoint()
  @Delete(':id')
  @MemberHasPermission({ permissions: { advertisements: ['delete'] } })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.advertisementsService.remove(id);
  }
}
