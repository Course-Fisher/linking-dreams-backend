import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { PermissionGuard } from '@shared/permission.guard';
import { BroadcastNotificationDto } from './dto/broadcast-notification.dto';
import { CreateNotificationDto } from './dto/create-notification.dto';
import { getSendableTypes as resolveSendableTypes } from './notification-categories';
import { UpdateNotificationDto } from './dto/update-notification.dto';
import { NotificationsService } from './notifications.service';

@ApiExcludeController()
@Controller('instructor/notifications')
@UseGuards(PermissionGuard)
export class InstructorNotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get('sendable-types')
  @RequirePermission({ notifications: ['create'] })
  getSendableTypes() {
    return resolveSendableTypes();
  }

  @Post()
  @RequirePermission({ notifications: ['create'] })
  async create(@Body() createNotificationDto: CreateNotificationDto) {
    return this.notificationsService.create(createNotificationDto);
  }

  @Post('broadcast')
  @RequirePermission({ notifications: ['create'] })
  async broadcast(@Body() dto: BroadcastNotificationDto) {
    return this.notificationsService.sendBroadcast(dto);
  }

  @Patch(':id')
  @RequirePermission({ notifications: ['update'] })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateNotificationDto: UpdateNotificationDto,
  ) {
    return this.notificationsService.update(id, updateNotificationDto);
  }

  @Delete(':id')
  @RequirePermission({ notifications: ['delete'] })
  async remove(@Param('id', ParseIntPipe) id: number) {
    return this.notificationsService.remove(id);
  }
}
