import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { ReorderDto } from '@dto/reorder.dto';
import { CreateResourceDto } from './dto/create-resource.dto';
import { ResourcesQueryDto } from './dto/resources-query.dto';
import { ResourcesService } from './resources.service';
import { RequireLessonScope } from '@decorators/course-scope.decorator';
import { RequirePermission } from '@decorators/require-permission.decorator';
import { CourseScopeGuard } from '@shared/course-scope.guard';
import { PermissionGuard } from '@shared/permission.guard';
import { AuditAction } from '@decorators/audit-action.decorator';

@ApiExcludeController()
@Controller('instructor/lessons/:lessonId/resources')
@UseGuards(CourseScopeGuard, PermissionGuard)
@RequireLessonScope('lessonId')
export class InstructorLessonResourcesController {
  constructor(private readonly resourcesService: ResourcesService) {}

  @Get()
  @RequirePermission({ courses: ['read'] })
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
  @AuditAction({
    resource: 'resources',
    action: 'create',
  })
  @RequirePermission({ courses: ['create'] })
  create(
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @Body() dto: CreateResourceDto,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.createForLesson(lessonId, dto, session);
  }

  @Patch('reorder')
  @AuditAction({
    resource: 'resources',
    action: 'update',
  })
  @RequirePermission({ courses: ['update'] })
  reorder(
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @Body() reorderDto: ReorderDto,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.reorderForLesson(
      lessonId,
      reorderDto.orders,
      session,
    );
  }
}
