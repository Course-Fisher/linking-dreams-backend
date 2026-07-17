import { Module } from '@nestjs/common';

import { AnnouncementsController } from './announcements.controller';
import { LessonAnnouncementsController } from './lesson-announcements.controller';
import { AnnouncementsService } from './announcements.service';

@Module({
  controllers: [AnnouncementsController, LessonAnnouncementsController],
  providers: [AnnouncementsService],
  exports: [AnnouncementsService],
})
export class AnnouncementsModule {}
