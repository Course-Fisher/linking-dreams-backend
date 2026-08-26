import {
  Body,
  Controller,
  Delete,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { ModuleAnnouncementsService } from './module-announcements.service';
import { CreateModuleAnnouncementDto } from './dto/create-module-announcement.dto';
import { UpdateModuleAnnouncementDto } from './dto/update-module-announcement.dto';

@ApiExcludeController()
@Controller('admin')
export class AdminModuleAnnouncementsController {
  constructor(
    private readonly moduleAnnouncementsService: ModuleAnnouncementsService,
  ) {}

  @Post('modules/:moduleId/announcements')
  @MemberHasPermission({ permissions: { announcements: ['create'] } })
  create(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Body() dto: CreateModuleAnnouncementDto,
    @Session() session: UserSession,
  ) {
    return this.moduleAnnouncementsService.create(moduleId, dto, session);
  }

  @Patch('module-announcements/:id')
  @MemberHasPermission({ permissions: { announcements: ['update'] } })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateModuleAnnouncementDto,
    @Session() session: UserSession,
  ) {
    return this.moduleAnnouncementsService.update(id, dto, session);
  }

  @Delete('module-announcements/:id')
  @MemberHasPermission({ permissions: { announcements: ['delete'] } })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.moduleAnnouncementsService.remove(id, session);
  }
}
