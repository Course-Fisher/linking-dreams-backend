import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { CreateResourceDto } from '@modules/courses/resources/dto/create-resource.dto';
import { ResourcesQueryDto } from '@modules/courses/resources/dto/resources-query.dto';
import { ResourcesService } from '@modules/courses/resources/resources.service';

@Controller('instructor/lessons/:lessonId/resources')
export class InstructorLessonResourcesController {
  constructor(private readonly resourcesService: ResourcesService) {}

  @Get()
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  findAll(
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @Query() query: ResourcesQueryDto,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.findByLessonForInstructor(lessonId, session, {
      page: query.page ?? 1,
      limit: query.limit,
      type: query.type,
    });
  }

  @Post()
  @MemberHasPermission({ permissions: { courses: ['create'] } })
  create(
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @Body() dto: CreateResourceDto,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.createForLesson(lessonId, dto, session);
  }
}
