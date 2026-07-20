import { Module } from '@nestjs/common';
import { ResourcesModule } from '../resources/resources.module';
import { AssignmentsModule } from '../assignments/assignments.module';
import { AnnouncementsModule } from '../announcements/announcements.module';
import { LessonDetailController } from './lesson-detail.controller';
import { LessonsController } from './lessons.controller';
import { LessonsService } from './lessons.service';

@Module({
  imports: [ResourcesModule, AssignmentsModule, AnnouncementsModule],
  controllers: [LessonsController, LessonDetailController],
  providers: [LessonsService],
  exports: [LessonsService],
})
export class LessonsModule {}
