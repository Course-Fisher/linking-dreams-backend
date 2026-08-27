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
import { MemberHasPermission } from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { BroadcastNotificationDto } from './dto/broadcast-notification.dto';
import { CreateNotificationDto } from './dto/create-notification.dto';
import {
  getSendableTypes as resolveSendableTypes,
  resolveTypeFilter,
} from './notification-categories';
import { NotificationsQueryDto } from './dto/notifications-query.dto';
import { UpdateNotificationDto } from './dto/update-notification.dto';
import { NotificationsService } from './notifications.service';

@ApiExcludeController()
@Controller('admin/notifications')
export class AdminNotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @MemberHasPermission({ permissions: { notifications: ['read'] } })
  async findAll(@Query() query: NotificationsQueryDto) {
    return this.notificationsService.findAllForAdmin({
      userId: query.studentId,
      type: resolveTypeFilter(query.type, query.category),
      audience: query.audience,
      isRead: query.isRead,
      broadcastId: query.broadcastId,
      page: query.page ?? 1,
      limit: query.limit,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
    });
  }

  @Get('sendable-types')
  @MemberHasPermission({ permissions: { notifications: ['create'] } })
  getSendableTypes() {
    return resolveSendableTypes();
  }

  @Post()
  @MemberHasPermission({ permissions: { notifications: ['create'] } })
  async create(@Body() createNotificationDto: CreateNotificationDto) {
    return this.notificationsService.create(createNotificationDto);
  }

  @Post('broadcast')
  @MemberHasPermission({ permissions: { notifications: ['create'] } })
  async broadcast(@Body() dto: BroadcastNotificationDto) {
    return this.notificationsService.sendBroadcast(dto);
  }

  @Patch(':id')
  @MemberHasPermission({ permissions: { notifications: ['update'] } })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateNotificationDto: UpdateNotificationDto,
  ) {
    return this.notificationsService.update(id, updateNotificationDto);
  }

  @Delete(':id')
  @MemberHasPermission({ permissions: { notifications: ['delete'] } })
  async remove(@Param('id', ParseIntPipe) id: number) {
    return this.notificationsService.remove(id);
  }
}
