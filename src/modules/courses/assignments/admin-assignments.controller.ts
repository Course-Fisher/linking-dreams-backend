import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { GradeAssignmentDto } from './dto/grade-assignment.dto';
import { UpdateAssignmentDto } from './dto/update-assignment.dto';
import { AssignmentSubmissionsService } from './assignment-submissions.service';
import { AssignmentsService } from './assignments.service';
import { AuditAction } from '@decorators/audit-action.decorator';

@ApiExcludeController()
@Controller('admin/assignments')
export class AdminAssignmentsController {
  constructor(
    private readonly assignmentsService: AssignmentsService,
    private readonly submissionsService: AssignmentSubmissionsService,
  ) {}

  @Get(':id')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.assignmentsService.findOneForAdmin(id);
  }

  @Patch('submissions/:submissionId')
  @AuditAction({
    resource: 'assignments',
    action: 'update',
  })
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  gradeSubmission(
    @Param('submissionId', ParseIntPipe) submissionId: number,
    @Body() dto: GradeAssignmentDto,
    @Session() session: UserSession,
  ) {
    return this.submissionsService.grade(submissionId, dto, session);
  }

  @Patch(':id')
  @AuditAction({
    resource: 'assignments',
    action: 'update',
  })
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAssignmentDto,
    @Session() session: UserSession,
  ) {
    return this.assignmentsService.update(id, dto, session);
  }

  @Delete(':id')
  @AuditAction({
    resource: 'assignments',
    action: 'delete',
  })
  @MemberHasPermission({ permissions: { courses: ['delete'] } })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.assignmentsService.remove(id, session);
  }

  @Get(':id/submissions')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  listSubmissions(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.submissionsService.listForAssignment(id, session);
  }
}
