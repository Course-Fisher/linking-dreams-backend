import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Roles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { AuthorizationService } from '../common/authorization.service';
import { BannersService } from './banners.service';
import { CreateBannerDto } from './dto/create-banner.dto';
import { UpdateBannerDto } from './dto/update-banner.dto';
import { BannersQueryDto } from './dto/banners-query.dto';

@Controller('banners')
export class BannersController {
  constructor(
    private readonly bannersService: BannersService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  @Post()
  @MemberHasPermission({ permissions: { banners: ['create'] } })
  @Roles(['admin'])
  async create(@Body() createBannerDto: CreateBannerDto) {
    return this.bannersService.create(createBannerDto);
  }

  @Get()
  async findAll(
    @Query() query: BannersQueryDto,
    @Session() session?: UserSession,
  ) {
    if (session?.user?.role === 'admin')
      return this.bannersService.findAllForAdmin(query);
    return this.bannersService.findAllForUser(query);
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    if (this.authorizationService.isAdmin(session))
      return this.bannersService.findOneForAdmin(id);
    if (this.authorizationService.isInstructor(session))
      return this.bannersService.findOneForInstructor(id);
    return this.bannersService.findOneForStudent(id);
  }

  @Patch(':id')
  @MemberHasPermission({ permissions: { banners: ['update'] } })
  @Roles(['admin'])
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateBannerDto: UpdateBannerDto,
  ) {
    return this.bannersService.update(id, updateBannerDto);
  }

  @Delete(':id')
  @MemberHasPermission({ permissions: { banners: ['delete'] } })
  @Roles(['admin'])
  async remove(@Param('id', ParseIntPipe) id: number) {
    return this.bannersService.remove(id);
  }
}
