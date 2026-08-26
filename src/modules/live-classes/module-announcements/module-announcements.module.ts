import { Module } from '@nestjs/common';
import { CourseModulesModule } from '../course-modules/course-modules.module';
import { ModuleAnnouncementsController } from './module-announcements.controller';
import { AdminModuleAnnouncementsController } from './admin-module-announcements.controller';
import { InstructorModuleAnnouncementsController } from './instructor-module-announcements.controller';
import { ModuleAnnouncementsService } from './module-announcements.service';

@Module({
  imports: [CourseModulesModule],
  controllers: [
    ModuleAnnouncementsController,
    AdminModuleAnnouncementsController,
    InstructorModuleAnnouncementsController,
  ],
  providers: [ModuleAnnouncementsService],
  exports: [ModuleAnnouncementsService],
})
export class ModuleAnnouncementsModule {}
