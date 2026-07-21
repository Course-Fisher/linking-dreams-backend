import { Module } from '@nestjs/common';
import { CourseModulesModule } from '../course-modules/course-modules.module';
import { ModuleProgressController } from './module-progress.controller';
import { ModuleProgressService } from './module-progress.service';

@Module({
  imports: [CourseModulesModule],
  controllers: [ModuleProgressController],
  providers: [ModuleProgressService],
  exports: [ModuleProgressService],
})
export class ModuleProgressModule {}
