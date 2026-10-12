import {
  Body,
  Controller,
  Delete,
  Get,
  MessageEvent,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Sse,
  UseGuards,
} from '@nestjs/common';
import {
  AuthGuard,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Observable } from 'rxjs';

import { AuthorizationService } from '@shared/authorization.service';
import { NotificationsQueryDto } from './dto/notifications-query.dto';
import {
  buildFilterOptions,
  resolveTypeFilter,
  type FilterPersona,
} from './notification-categories';
import { ReadByTypeDto } from './dto/read-by-type.dto';
import { RegisterDeviceTokenDto } from './dto/register-device-token.dto';
import { SetNotificationPreferencesDto } from './dto/set-notification-preferences.dto';
import { NotificationsService } from './notifications.service';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
@UseGuards(AuthGuard)
export class NotificationsController {
  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  @SkipThrottle()
  @Sse('stream')
  stream(@Session() session: UserSession): Observable<MessageEvent> {
    return this.notificationsService.getSseStream(session.user.id);
  }

  @Get()
  async findAll(
    @Session() session: UserSession,
    @Query() query: NotificationsQueryDto,
  ) {
    return this.notificationsService.findAllForUser(session, {
      type: resolveTypeFilter(query.type, query.category),
      isRead: query.isRead,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get('filters')
  async getFilterOptions(@Session() session: UserSession) {
    return buildFilterOptions(await this.resolvePersona(session));
  }

  private async resolvePersona(session: UserSession): Promise<FilterPersona> {
    if (this.authorizationService.isAdmin(session)) return 'admin';
    if (await this.authorizationService.isInstructor(session))
      return 'instructor';
    return 'student';
  }

  @Get('unread')
  async getUnreadCount(@Session() session: UserSession) {
    return this.notificationsService.getUnreadCount(session);
  }

  @Get('unread/by-type')
  async getUnreadCountsByType(@Session() session: UserSession) {
    return this.notificationsService.getUnreadCountsByType(session);
  }

  @Post('device-tokens')
  async registerDeviceToken(
    @Body() dto: RegisterDeviceTokenDto,
    @Session() session: UserSession,
  ) {
    return this.notificationsService.registerDeviceToken(dto, session);
  }

  @Delete('device-tokens/:token')
  async unregisterDeviceToken(
    @Param('token') token: string,
    @Session() session: UserSession,
  ) {
    return this.notificationsService.unregisterDeviceToken(token, session);
  }

  @Get('preferences')
  async getPreferences(@Session() session: UserSession) {
    return this.notificationsService.getPreferences(session);
  }

  @Patch('preferences')
  async setPreferences(
    @Body() dto: SetNotificationPreferencesDto,
    @Session() session: UserSession,
  ) {
    return this.notificationsService.setPreferences(dto, session);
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
  async markAsRead(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.notificationsService.markAsRead(id, session);
  }

  @Patch('read-by-type')
  async markTypesAsRead(
    @Body() dto: ReadByTypeDto,
    @Session() session: UserSession,
  ) {
    return this.notificationsService.markTypesAsRead(dto.types, session);
  }

  @Patch('read-all')
  async markAllAsRead(@Session() session: UserSession) {
    return this.notificationsService.markAllAsRead(session);
  }
}
