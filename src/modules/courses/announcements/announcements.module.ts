import { Module } from '@nestjs/common';

import { AnnouncementsController } from './announcements.controller';
import { SectionAnnouncementsController } from './section-announcements.controller';
import { AnnouncementsService } from './announcements.service';

@Module({
  controllers: [AnnouncementsController, SectionAnnouncementsController],
  providers: [AnnouncementsService],
  exports: [AnnouncementsService],
})
export class AnnouncementsModule {}
