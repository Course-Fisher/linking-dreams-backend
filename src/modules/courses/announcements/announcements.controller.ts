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
import {
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { AuthorizationService } from '@shared/authorization.service';
import { PermissionGuard } from '@shared/permission.guard';
import { AnnouncementsService } from './announcements.service';
import { UpdateAnnouncementDto } from './dto/update-announcement.dto';
import { AuditAction } from '@decorators/audit-action.decorator';

@ApiTags('Announcements')
@ApiBearerAuth()
@Controller('announcements')
@UseGuards(PermissionGuard)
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
  @RequirePermission({ announcements: ['update'] })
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
  @RequirePermission({ announcements: ['delete'] })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.announcementsService.remove(id, session);
  }
}
