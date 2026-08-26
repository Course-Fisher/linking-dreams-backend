import { Module } from '@nestjs/common';
import { ResourcesController } from './resources.controller';
import { AdminResourcesController } from './admin-resources.controller';
import { InstructorResourcesController } from './instructor-resources.controller';
import { AdminLessonResourcesController } from './admin-lesson-resources.controller';
import { InstructorLessonResourcesController } from './instructor-lesson-resources.controller';
import { ResourcesService } from './resources.service';

@Module({
  controllers: [
    ResourcesController,
    AdminResourcesController,
    InstructorResourcesController,
    AdminLessonResourcesController,
    InstructorLessonResourcesController,
  ],
  providers: [ResourcesService],
  exports: [ResourcesService],
})
export class ResourcesModule {}
