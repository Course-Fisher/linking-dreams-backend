import { Module } from '@nestjs/common';
import { OrganizationModule } from '@modules/organization/organization.module';
import { NotificationsService } from './notifications.service';
import { NotificationsController } from './notifications.controller';
import { AdminNotificationsController } from './admin-notifications.controller';
import { InstructorNotificationsController } from './instructor-notifications.controller';
import { NotificationsListener } from './notifications.listener';
import { PushService } from './push.service';

@Module({
  imports: [OrganizationModule],
  providers: [NotificationsService, NotificationsListener, PushService],
  controllers: [
    NotificationsController,
    AdminNotificationsController,
    InstructorNotificationsController,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
