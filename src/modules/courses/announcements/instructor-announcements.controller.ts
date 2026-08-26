import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { PermissionGuard } from '@shared/permission.guard';
import { AnnouncementsService } from './announcements.service';
import { UpdateAnnouncementDto } from './dto/update-announcement.dto';
import { AuditAction } from '@decorators/audit-action.decorator';

@ApiExcludeController()
@Controller('instructor/announcements')
@UseGuards(PermissionGuard)
export class InstructorAnnouncementsController {
  constructor(private readonly announcementsService: AnnouncementsService) {}

  @Get(':id')
  @RequirePermission({ announcements: ['read'] })
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.announcementsService.findOne(id, session);
  }

  @Patch(':id')
  @AuditAction({
    resource: 'announcements',
    action: 'update',
  })
  @RequirePermission({ announcements: ['update'] })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAnnouncementDto,
    @Session() session: UserSession,
  ) {
    return this.announcementsService.update(id, dto, session);
  }

  @Delete(':id')
  @AuditAction({
    resource: 'announcements',
    action: 'delete',
  })
  @RequirePermission({ announcements: ['delete'] })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.announcementsService.remove(id, session);
  }
}
