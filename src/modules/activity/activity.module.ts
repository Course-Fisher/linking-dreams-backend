import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AdminActivityController } from './admin-activity.controller';
import { ActivityLogInterceptor } from './activity-log.interceptor';
import { ActivityRetentionService } from './activity-retention.service';
import { ActivityService } from './activity.service';
import { AuditSnapshotService } from './audit-snapshot.service';
import { AuthActivityHook } from './auth-activity.hook';

@Module({
  controllers: [AdminActivityController],
  providers: [
    ActivityService,
    AuditSnapshotService,
    ActivityRetentionService,
    AuthActivityHook,
    { provide: APP_INTERCEPTOR, useClass: ActivityLogInterceptor },
  ],
  exports: [ActivityService],
})
export class ActivityModule {}
