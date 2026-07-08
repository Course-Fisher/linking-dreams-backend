import { Module } from '@nestjs/common';
import { ResourcesController } from './resources.controller';
import { CourseResourcesController } from './course-resources.controller';
import { ResourcesService } from './resources.service';
import { ResourceSubmissionsService } from './resource-submissions.service';

@Module({
  controllers: [ResourcesController, CourseResourcesController],
  providers: [ResourcesService, ResourceSubmissionsService],
  exports: [ResourcesService, ResourceSubmissionsService],
})
export class ResourcesModule {}
