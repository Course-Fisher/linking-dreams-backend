import { Module } from '@nestjs/common';
import { SectionsService } from './sections.service';
import { AdminSectionsController } from './admin-sections.controller';
import { InstructorSectionsController } from './instructor-sections.controller';
import { CourseCurriculumController } from './course-curriculum.controller';

@Module({
  controllers: [
    AdminSectionsController,
    InstructorSectionsController,
    CourseCurriculumController,
  ],
  providers: [SectionsService],
  exports: [SectionsService],
})
export class SectionsModule {}
