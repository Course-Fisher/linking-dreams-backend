import { Module } from '@nestjs/common';
import { CourseModulesModule } from '../course-modules/course-modules.module';
import { ModuleNotesController } from './module-notes.controller';
import { AdminModuleNotesController } from './admin-module-notes.controller';
import { InstructorModuleNotesController } from './instructor-module-notes.controller';
import { ModuleNotesService } from './module-notes.service';

@Module({
  imports: [CourseModulesModule],
  controllers: [
    ModuleNotesController,
    AdminModuleNotesController,
    InstructorModuleNotesController,
  ],
  providers: [ModuleNotesService],
  exports: [ModuleNotesService],
})
export class ModuleNotesModule {}
