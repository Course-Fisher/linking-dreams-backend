import { Module } from '@nestjs/common';
import { SectionsService } from './sections.service';
import { SectionsController } from './sections.controller';
import { CourseCurriculumController } from './course-curriculum.controller';

@Module({
  controllers: [SectionsController, CourseCurriculumController],
  providers: [SectionsService],
  exports: [SectionsService],
})
export class SectionsModule {}
