import { Module } from '@nestjs/common';
import { ResourcesController } from './resources.controller';
import { LessonResourcesController } from './lesson-resources.controller';
import { ResourcesService } from './resources.service';

@Module({
  controllers: [ResourcesController, LessonResourcesController],
  providers: [ResourcesService],
  exports: [ResourcesService],
})
export class ResourcesModule {}
