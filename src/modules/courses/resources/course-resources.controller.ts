import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { AuthorizationService } from '@shared/authorization.service';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { ReorderDto } from '@dto/reorder.dto';
import { CreateResourceDto } from './dto/create-resource.dto';
import { ResourcesQueryDto } from './dto/resources-query.dto';
import { ResourceSubmissionsService } from './resource-submissions.service';
import { ResourcesService } from './resources.service';

@Controller('courses/:courseId/resources')
export class CourseResourcesController {
  constructor(
    private readonly resourcesService: ResourcesService,
    private readonly authorizationService: AuthorizationService,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly submissionsService: ResourceSubmissionsService,
  ) {}

  @Get('submissions/mine')
  listMySubmissions(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
  ) {
    return this.submissionsService.listForUser(session.user.id, courseId);
  }

  @Get()
  async findAll(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Query() query: ResourcesQueryDto,
    @Session() session: UserSession,
  ) {
    const params = {
      sectionId: query.sectionId,
      lessonId: query.lessonId,
      type: query.type,
      page: query.page ?? 1,
      limit: query.limit,
    };

    if (this.authorizationService.isAdmin(session)) {
      return this.resourcesService.findByCourseForAdmin(courseId, params);
    }
    if (await this.courseOwnership.validateCourseOwnership(courseId, session)) {
      return this.resourcesService.findByCourseForInstructor(
        courseId,
        session,
        params,
      );
    }
    return this.resourcesService.findByCourse(courseId, session, params);
  }

  @Post()
  @MemberHasPermission({ permissions: { courses: ['create'] } })
  create(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() dto: CreateResourceDto,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.create(courseId, dto, session);
  }

  @Patch('reorder')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  reorder(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() reorderDto: ReorderDto,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.reorder(courseId, reorderDto.orders, session);
  }
}
