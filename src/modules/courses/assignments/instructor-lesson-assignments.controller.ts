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
import { AssignmentsQueryDto } from './dto/assignments-query.dto';
import { CreateAssignmentDto } from './dto/create-assignment.dto';
import { AssignmentsService } from './assignments.service';
import { RequireLessonScope } from '@decorators/course-scope.decorator';
import { RequirePermission } from '@decorators/require-permission.decorator';
import { CourseScopeGuard } from '@shared/course-scope.guard';
import { PermissionGuard } from '@shared/permission.guard';
import { AuditAction } from '@decorators/audit-action.decorator';

@ApiExcludeController()
@Controller('instructor/lessons/:lessonId/assignments')
@UseGuards(CourseScopeGuard, PermissionGuard)
@RequireLessonScope('lessonId')
export class InstructorLessonAssignmentsController {
  constructor(private readonly assignmentsService: AssignmentsService) {}

  @Get()
  @RequirePermission({ courses: ['read'] })
  findAll(
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @Query() query: AssignmentsQueryDto,
    @Session() session: UserSession,
  ) {
    return this.assignmentsService.findByLessonForInstructor(
      lessonId,
      session,
      { page: query.page ?? 1, limit: query.limit },
    );
  }

  @Post()
  @AuditAction({
    resource: 'assignments',
    action: 'create',
  })
  @RequirePermission({ courses: ['create'] })
  create(
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @Body() dto: CreateAssignmentDto,
    @Session() session: UserSession,
  ) {
    return this.assignmentsService.createForLesson(lessonId, dto, session);
  }

  @Patch('reorder')
  @AuditAction({
    resource: 'assignments',
    action: 'update',
  })
  @RequirePermission({ courses: ['update'] })
  reorder(
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @Body() reorderDto: ReorderDto,
    @Session() session: UserSession,
  ) {
    return this.assignmentsService.reorderForLesson(
      lessonId,
      reorderDto.orders,
      session,
    );
  }
}
