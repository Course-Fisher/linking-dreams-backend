import { Module } from '@nestjs/common';
import { CourseModulesModule } from '../course-modules/course-modules.module';
import { ModuleResourcesController } from './module-resources.controller';
import { AdminModuleResourcesController } from './admin-module-resources.controller';
import { InstructorModuleResourcesController } from './instructor-module-resources.controller';
import { ModuleResourcesService } from './module-resources.service';

@Module({
  imports: [CourseModulesModule],
  controllers: [
    ModuleResourcesController,
    AdminModuleResourcesController,
    InstructorModuleResourcesController,
  ],
  providers: [ModuleResourcesService],
  exports: [ModuleResourcesService],
})
export class ModuleResourcesModule {}
