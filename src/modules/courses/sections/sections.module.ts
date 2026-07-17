import { Module } from '@nestjs/common';
import { SectionsService } from './sections.service';
import { SectionsController } from './sections.controller';
import { ResourcesModule } from '../resources/resources.module';
import { AssignmentsModule } from '../assignments/assignments.module';
import { AnnouncementsModule } from '../announcements/announcements.module';

@Module({
  imports: [ResourcesModule, AssignmentsModule, AnnouncementsModule],
  controllers: [SectionsController],
  providers: [SectionsService],
  exports: [SectionsService],
})
export class SectionsModule {}
