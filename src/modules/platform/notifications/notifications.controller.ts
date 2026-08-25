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
import { AuthGuard, Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Observable } from 'rxjs';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { AuthorizationService } from '@shared/authorization.service';
import { PermissionGuard } from '@shared/permission.guard';
import { BroadcastNotificationDto } from './dto/broadcast-notification.dto';
import { CreateNotificationDto } from './dto/create-notification.dto';
import { NotificationsQueryDto } from './dto/notifications-query.dto';
import {
  buildFilterOptions,
  getSendableTypes as resolveSendableTypes,
  resolveTypeFilter,
  type FilterPersona,
} from './notification-categories';
import { RegisterDeviceTokenDto } from './dto/register-device-token.dto';
import { SetNotificationPreferencesDto } from './dto/set-notification-preferences.dto';
import { UpdateNotificationDto } from './dto/update-notification.dto';
import { NotificationsService } from './notifications.service';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
@UseGuards(AuthGuard, PermissionGuard)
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

  @ApiExcludeEndpoint()
  @Post()
  @RequirePermission({ notifications: ['create'] })
  async create(@Body() createNotificationDto: CreateNotificationDto) {
    return this.notificationsService.create(createNotificationDto);
  }

  @ApiExcludeEndpoint()
  @Post('broadcast')
  @RequirePermission({ notifications: ['create'] })
  async broadcast(@Body() dto: BroadcastNotificationDto) {
    return this.notificationsService.sendBroadcast(dto);
  }

  @Get()
  async findAll(
    @Session() session: UserSession,
    @Query() query: NotificationsQueryDto,
  ) {
    const type = resolveTypeFilter(query.type, query.category);

    if (this.authorizationService.isAdmin(session))
      return this.notificationsService.findAllForAdmin({
        userId: query.studentId,
        type,
        audience: query.audience,
        isRead: query.isRead,
        broadcastId: query.broadcastId,
        page: query.page ?? 1,
        limit: query.limit,
        sortBy: query.sortBy,
        sortOrder: query.sortOrder,
      });
    return this.notificationsService.findAllForUser(session, {
      type,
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
    if (await this.authorizationService.isInstructor(session)) return 'instructor';
    return 'student';
  }

  @Get('sendable-types')
  @RequirePermission({ notifications: ['create'] })
  getSendableTypes() {
    return resolveSendableTypes();
  }

  @Get('unread')
  async getUnreadCount(@Session() session: UserSession) {
    return this.notificationsService.getUnreadCount(session);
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

  @Patch('read-all')
  async markAllAsRead(@Session() session: UserSession) {
    return this.notificationsService.markAllAsRead(session);
  }

  @ApiExcludeEndpoint()
  @Patch(':id')
  @RequirePermission({ notifications: ['update'] })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateNotificationDto: UpdateNotificationDto,
  ) {
    return this.notificationsService.update(id, updateNotificationDto);
  }

  @ApiExcludeEndpoint()
  @Delete(':id')
  @RequirePermission({ notifications: ['delete'] })
  async remove(@Param('id', ParseIntPipe) id: number) {
    return this.notificationsService.remove(id);
  }
}
