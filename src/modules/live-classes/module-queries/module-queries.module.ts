import { Module } from '@nestjs/common';
import { CourseModulesModule } from '../course-modules/course-modules.module';
import { ModuleQueriesController } from './module-queries.controller';
import { AdminModuleQueriesController } from './admin-module-queries.controller';
import { InstructorModuleQueriesController } from './instructor-module-queries.controller';
import { ModuleQueriesService } from './module-queries.service';

@Module({
  imports: [CourseModulesModule],
  controllers: [
    ModuleQueriesController,
    AdminModuleQueriesController,
    InstructorModuleQueriesController,
  ],
  providers: [ModuleQueriesService],
  exports: [ModuleQueriesService],
})
export class ModuleQueriesModule {}
