import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { AnnouncementsService } from './announcements.service';
import { UpdateAnnouncementDto } from './dto/update-announcement.dto';
import { AuditAction } from '@decorators/audit-action.decorator';

@ApiExcludeController()
@Controller('admin/announcements')
export class AdminAnnouncementsController {
  constructor(private readonly announcementsService: AnnouncementsService) {}

  @Get(':id')
  @MemberHasPermission({ permissions: { announcements: ['read'] } })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.announcementsService.findOneForAdmin(id);
  }

  @Patch(':id')
  @AuditAction({
    resource: 'announcements',
    action: 'update',
  })
  @MemberHasPermission({ permissions: { announcements: ['update'] } })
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
  @MemberHasPermission({ permissions: { announcements: ['delete'] } })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.announcementsService.remove(id, session);
  }
}
