import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import {
  OptionalAuth,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiTags } from '@nestjs/swagger';

import { AuthorizationService } from '@shared/authorization.service';
import { AdvertisementsService } from './advertisements.service';
import { AdvertisementsQueryDto } from './dto/advertisements-query.dto';

@ApiTags('Advertisements')
@OptionalAuth()
@Controller('advertisements')
export class AdvertisementsController {
  constructor(
    private readonly advertisementsService: AdvertisementsService,
    private readonly authorizationService: AuthorizationService,
  ) {}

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
}
