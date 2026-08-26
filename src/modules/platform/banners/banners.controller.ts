import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import {
  OptionalAuth,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiTags } from '@nestjs/swagger';

import { AuthorizationService } from '@shared/authorization.service';
import { InstructorContextService } from '@shared/instructor-context.service';
import { BannersService } from './banners.service';
import { BannersQueryDto } from './dto/banners-query.dto';

@ApiTags('Banners')
@OptionalAuth()
@Controller('banners')
export class BannersController {
  constructor(
    private readonly bannersService: BannersService,
    private readonly authorizationService: AuthorizationService,
    private readonly instructorContext: InstructorContextService,
  ) {}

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
    if (session && this.instructorContext.tryResolveInstructorId(session)) {
      return this.bannersService.findOneForInstructor(id);
    }
    return this.bannersService.findOne(id);
  }
}
