import { Module } from '@nestjs/common';

import { AnnouncementsController } from './announcements.controller';
import { AdminAnnouncementsController } from './admin-announcements.controller';
import { InstructorAnnouncementsController } from './instructor-announcements.controller';
import { AdminLessonAnnouncementsController } from './admin-lesson-announcements.controller';
import { InstructorLessonAnnouncementsController } from './instructor-lesson-announcements.controller';
import { AnnouncementsService } from './announcements.service';

@Module({
  controllers: [
    AnnouncementsController,
    AdminAnnouncementsController,
    InstructorAnnouncementsController,
    AdminLessonAnnouncementsController,
    InstructorLessonAnnouncementsController,
  ],
  providers: [AnnouncementsService],
  exports: [AnnouncementsService],
})
export class AnnouncementsModule {}
