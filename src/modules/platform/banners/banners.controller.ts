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

import { AuthorizationService } from '@shared/authorization.service';
import { InstructorContextService } from '@shared/instructor-context.service';
import { BannersService } from './banners.service';
import { BannersQueryDto } from './dto/banners-query.dto';
import { CreateBannerDto } from './dto/create-banner.dto';
import { UpdateBannerDto } from './dto/update-banner.dto';

@ApiTags('Banners')
@OptionalAuth()
@Controller('banners')
export class BannersController {
  constructor(
    private readonly bannersService: BannersService,
    private readonly authorizationService: AuthorizationService,
    private readonly instructorContext: InstructorContextService,
  ) {}

  @ApiExcludeEndpoint()
  @Post()
  @MemberHasPermission({ permissions: { banners: ['create'] } })
  create(@Body() createBannerDto: CreateBannerDto) {
    return this.bannersService.create(createBannerDto);
  }

  @Get()
  async findAll(
    @Session() session: UserSession | null,
    @Query() query: BannersQueryDto,
  ) {
    if (session && this.authorizationService.isAdmin(session)) {
      return this.bannersService.findAllForAdmin(query);
    }
    return this.bannersService.findAllForUser(query);
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession | null,
  ) {
    if (session && this.authorizationService.isAdmin(session)) {
      return this.bannersService.findOneForAdmin(id);
    }
    if (
      session &&
      (await this.instructorContext.tryResolveInstructorId(session))
    ) {
      return this.bannersService.findOneForInstructor(id);
    }
    return this.bannersService.findOne(id);
  }

  @ApiExcludeEndpoint()
  @Patch(':id')
  @MemberHasPermission({ permissions: { banners: ['update'] } })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateBannerDto: UpdateBannerDto,
  ) {
    return this.bannersService.update(id, updateBannerDto);
  }

  @ApiExcludeEndpoint()
  @Delete(':id')
  @MemberHasPermission({ permissions: { banners: ['delete'] } })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.bannersService.remove(id);
  }
}
