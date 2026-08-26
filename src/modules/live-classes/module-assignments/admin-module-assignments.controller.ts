import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { ReorderDto } from '@dto/reorder.dto';
import { ModuleAssignmentsService } from './module-assignments.service';
import { ModuleAssignmentSubmissionsService } from './module-assignment-submissions.service';
import { CreateModuleAssignmentDto } from './dto/create-module-assignment.dto';
import { UpdateModuleAssignmentDto } from './dto/update-module-assignment.dto';
import { GradeModuleAssignmentDto } from './dto/grade-module-assignment.dto';

@ApiExcludeController()
@Controller('admin')
export class AdminModuleAssignmentsController {
  constructor(
    private readonly assignmentsService: ModuleAssignmentsService,
    private readonly submissionsService: ModuleAssignmentSubmissionsService,
  ) {}

  @Post('modules/:moduleId/assignments')
  @MemberHasPermission({ permissions: { courses: ['create'] } })
  create(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Body() dto: CreateModuleAssignmentDto,
    @Session() session: UserSession,
  ) {
    return this.assignmentsService.create(moduleId, dto, session);
  }

  @Patch('modules/:moduleId/assignments/reorder')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  reorder(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Body() reorderDto: ReorderDto,
    @Session() session: UserSession,
  ) {
    return this.assignmentsService.reorder(
      moduleId,
      reorderDto.orders,
      session,
    );
  }

  @Patch('module-assignments/:id')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateModuleAssignmentDto,
    @Session() session: UserSession,
  ) {
    return this.assignmentsService.update(id, dto, session);
  }

  @Delete('module-assignments/:id')
  @MemberHasPermission({ permissions: { courses: ['delete'] } })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.assignmentsService.remove(id, session);
  }

  @Get('module-assignments/:id/submissions')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  listSubmissions(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.submissionsService.listForAssignment(id, session);
  }

  @Patch('module-assignment-submissions/:submissionId')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  gradeSubmission(
    @Param('submissionId', ParseIntPipe) submissionId: number,
    @Body() dto: GradeModuleAssignmentDto,
    @Session() session: UserSession,
  ) {
    return this.submissionsService.grade(submissionId, dto, session);
  }
}
