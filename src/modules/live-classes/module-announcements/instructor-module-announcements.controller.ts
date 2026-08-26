import {
  Body,
  Controller,
  Delete,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { PermissionGuard } from '@shared/permission.guard';
import { ModuleAnnouncementsService } from './module-announcements.service';
import { CreateModuleAnnouncementDto } from './dto/create-module-announcement.dto';
import { UpdateModuleAnnouncementDto } from './dto/update-module-announcement.dto';

@ApiExcludeController()
@Controller('instructor')
@UseGuards(PermissionGuard)
export class InstructorModuleAnnouncementsController {
  constructor(
    private readonly moduleAnnouncementsService: ModuleAnnouncementsService,
  ) {}

  @Post('modules/:moduleId/announcements')
  @RequirePermission({ announcements: ['create'] })
  create(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Body() dto: CreateModuleAnnouncementDto,
    @Session() session: UserSession,
  ) {
    return this.moduleAnnouncementsService.create(moduleId, dto, session);
  }

  @Patch('module-announcements/:id')
  @RequirePermission({ announcements: ['update'] })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateModuleAnnouncementDto,
    @Session() session: UserSession,
  ) {
    return this.moduleAnnouncementsService.update(id, dto, session);
  }

  @Delete('module-announcements/:id')
  @RequirePermission({ announcements: ['delete'] })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.moduleAnnouncementsService.remove(id, session);
  }
}
