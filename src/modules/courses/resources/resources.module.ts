import { Module } from '@nestjs/common';
import { ResourcesController } from './resources.controller';
import { CourseResourcesController } from './course-resources.controller';
import { SectionResourcesController } from './section-resources.controller';
import { LessonResourcesController } from './lesson-resources.controller';
import { ResourcesService } from './resources.service';
import { ResourceSubmissionsService } from './resource-submissions.service';

@Module({
  controllers: [
    ResourcesController,
    CourseResourcesController,
    SectionResourcesController,
    LessonResourcesController,
  ],
  providers: [ResourcesService, ResourceSubmissionsService],
  exports: [ResourcesService, ResourceSubmissionsService],
})
export class ResourcesModule {}
