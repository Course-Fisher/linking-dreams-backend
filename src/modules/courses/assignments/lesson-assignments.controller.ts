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
import { ApiExcludeController } from '@nestjs/swagger';

import { ReorderDto } from '@dto/reorder.dto';
import { AssignmentsQueryDto } from './dto/assignments-query.dto';
import { CreateAssignmentDto } from './dto/create-assignment.dto';
import { AssignmentsService } from './assignments.service';

@ApiExcludeController()
@Controller('lessons/:lessonId/assignments')
export class LessonAssignmentsController {
  constructor(private readonly assignmentsService: AssignmentsService) {}

  @Get()
  @MemberHasPermission({ permissions: { courses: ['read'] } })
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
  @MemberHasPermission({ permissions: { courses: ['create'] } })
  create(
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @Body() dto: CreateAssignmentDto,
    @Session() session: UserSession,
  ) {
    return this.assignmentsService.createForLesson(lessonId, dto, session);
  }

  @Patch('reorder')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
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
