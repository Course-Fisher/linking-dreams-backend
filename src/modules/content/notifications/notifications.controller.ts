import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  ParseIntPipe,
  Query,
  Sse,
  MessageEvent,
} from '@nestjs/common';
import { Roles, Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { Observable } from 'rxjs';

import { AuthorizationService } from '../common/authorization.service';
import { NotificationsService } from './notifications.service';
import { CreateNotificationDto } from './dto/create-notification.dto';
import { UpdateNotificationDto } from './dto/update-notification.dto';
import { NotificationsQueryDto } from './dto/notifications-query.dto';

@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  @Sse('stream')
  @Roles(['admin', 'instructor', 'student'])
  stream(@Session() session: UserSession): Observable<MessageEvent> {
    return this.notificationsService.getSseStream(session.user.id);
  }

  @Post()
  @Roles(['admin', 'instructor'])
  async create(@Body() createNotificationDto: CreateNotificationDto) {
    return this.notificationsService.create(createNotificationDto);
  }

  @Get()
  async findAll(
    @Session() session: UserSession,
    @Query() query: NotificationsQueryDto,
  ) {
    if (this.authorizationService.isAdmin(session))
      return this.notificationsService.findAllForAdmin({
        userId: query.studentId,
        type: query.type,
        isRead: query.isRead,
        page: query.page ?? 1,
        limit: query.limit,
      });
    return this.notificationsService.findAllForUser(session, {
      type: query.type,
      isRead: query.isRead,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get('unread')
  @Roles(['admin', 'instructor', 'student'])
  async getUnreadCount(@Session() session: UserSession) {
    return this.notificationsService.getUnreadCount(session);
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    if (this.authorizationService.isAdmin(session))
      return this.notificationsService.findOneForAdmin(id);
    return this.notificationsService.findOneForUser(id, session);
  }

  @Patch(':id/read')
  @Roles(['admin', 'instructor', 'student'])
  async markAsRead(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.notificationsService.markAsRead(id, session);
  }

  @Patch('read-all')
  @Roles(['admin', 'instructor', 'student'])
  async markAllAsRead(@Session() session: UserSession) {
    return this.notificationsService.markAllAsRead(session);
  }

  @Patch(':id')
  @Roles(['admin', 'instructor'])
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateNotificationDto: UpdateNotificationDto,
  ) {
    return this.notificationsService.update(id, updateNotificationDto);
  }

  @Delete(':id')
  @Roles(['admin', 'instructor'])
  async remove(@Param('id', ParseIntPipe) id: number) {
    return this.notificationsService.remove(id);
  }
}
