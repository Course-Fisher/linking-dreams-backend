import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Session,
} from '@nestjs/common';
import { Roles, type UserSession } from '@thallesp/nestjs-better-auth';

import { AuthorizationService } from '../../common/authorization.service';
import { UpdateResourceDto } from './dto/update-resource.dto';
import { ResourcesService } from './resources.service';

@Controller('resources')
export class ResourcesController {
  constructor(
    private readonly resourcesService: ResourcesService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  @Get(':id')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    if (this.authorizationService.isAdmin(session))
      return this.resourcesService.findOneForAdmin(id);
    if (this.authorizationService.isInstructor(session))
      return this.resourcesService.findOneForInstructor(id, session);
    return this.resourcesService.findOneForStudent(id);
  }

  @Patch(':id')
  @Roles(['admin', 'instructor'])
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateResourceDto,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.update(id, dto, session);
  }

  @Delete(':id')
  @Roles(['admin', 'instructor'])
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.remove(id, session);
  }
}
