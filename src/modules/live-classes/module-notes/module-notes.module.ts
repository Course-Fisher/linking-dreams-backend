import { Module } from '@nestjs/common';
import { CourseModulesModule } from '../course-modules/course-modules.module';
import { ModuleNotesController } from './module-notes.controller';
import { ModuleNotesService } from './module-notes.service';

@Module({
  imports: [CourseModulesModule],
  controllers: [ModuleNotesController],
  providers: [ModuleNotesService],
  exports: [ModuleNotesService],
})
export class ModuleNotesModule {}
