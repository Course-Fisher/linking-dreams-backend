import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';

import { ResourcesQueryDto } from './dto/resources-query.dto';
import { ResourcesService } from './resources.service';

@Controller('courses/:courseId/resources')
export class CourseResourcesController {
  constructor(private readonly resourcesService: ResourcesService) {}

  @Get()
  findAll(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Query() query: ResourcesQueryDto,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.findByCourse(courseId, session, {
      sectionId: query.sectionId,
      lessonId: query.lessonId,
      type: query.type,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }
}
