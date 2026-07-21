import { Module } from '@nestjs/common';
import { CourseModulesModule } from '../course-modules/course-modules.module';
import { ModuleQueriesController } from './module-queries.controller';
import { ModuleQueriesService } from './module-queries.service';

@Module({
  imports: [CourseModulesModule],
  controllers: [ModuleQueriesController],
  providers: [ModuleQueriesService],
  exports: [ModuleQueriesService],
})
export class ModuleQueriesModule {}
