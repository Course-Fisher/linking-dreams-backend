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
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { AuthorizationService } from '@shared/authorization.service';
import { AnnouncementsService } from './announcements.service';
import { UpdateAnnouncementDto } from './dto/update-announcement.dto';
import { AuditAction } from '@decorators/audit-action.decorator';

@ApiTags('Announcements')
@ApiBearerAuth()
@Controller('announcements')
export class AnnouncementsController {
  constructor(
    private readonly announcementsService: AnnouncementsService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    if (this.authorizationService.isAdmin(session)) {
      return this.announcementsService.findOneForAdmin(id);
    }
    return this.announcementsService.findOne(id, session);
  }

  @ApiExcludeEndpoint()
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

  @ApiExcludeEndpoint()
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
