import { Module } from '@nestjs/common';
import { ResourcesModule } from '../resources/resources.module';
import { AssignmentsModule } from '../assignments/assignments.module';
import { AnnouncementsModule } from '../announcements/announcements.module';
import { LessonDetailController } from './lesson-detail.controller';
import { AdminLessonsController } from './admin-lessons.controller';
import { InstructorLessonsController } from './instructor-lessons.controller';
import { LessonsService } from './lessons.service';

@Module({
  imports: [ResourcesModule, AssignmentsModule, AnnouncementsModule],
  controllers: [
    AdminLessonsController,
    InstructorLessonsController,
    LessonDetailController,
  ],
  providers: [LessonsService],
  exports: [LessonsService],
})
export class LessonsModule {}
