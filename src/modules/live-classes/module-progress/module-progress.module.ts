import { Module } from '@nestjs/common';
import { CourseModulesModule } from '../course-modules/course-modules.module';
import { ModuleProgressController } from './module-progress.controller';
import { AdminModuleProgressController } from './admin-module-progress.controller';
import { InstructorModuleProgressController } from './instructor-module-progress.controller';
import { ModuleProgressService } from './module-progress.service';

@Module({
  imports: [CourseModulesModule],
  controllers: [
    ModuleProgressController,
    AdminModuleProgressController,
    InstructorModuleProgressController,
  ],
  providers: [ModuleProgressService],
  exports: [ModuleProgressService],
})
export class ModuleProgressModule {}
