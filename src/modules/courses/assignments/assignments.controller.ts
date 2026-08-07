import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { AuthorizationService } from '@shared/authorization.service';
import { GradeAssignmentDto } from './dto/grade-assignment.dto';
import { SubmitAssignmentDto } from './dto/submit-assignment.dto';
import { UpdateAssignmentDto } from './dto/update-assignment.dto';
import { AssignmentSubmissionsService } from './assignment-submissions.service';
import { AssignmentsService } from './assignments.service';
import { AuditAction } from '@decorators/audit-action.decorator';

@ApiTags('Assignments')
@ApiBearerAuth()
@Controller('assignments')
export class AssignmentsController {
  constructor(
    private readonly assignmentsService: AssignmentsService,
    private readonly submissionsService: AssignmentSubmissionsService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    if (this.authorizationService.isAdmin(session)) {
      return this.assignmentsService.findOneForAdmin(id);
    }
    return this.assignmentsService.findOne(id, session);
  }

  @Post(':id/submissions')
  @AuditAction({
    resource: 'assignments',
    action: 'create',
  })
  @UseInterceptors(FilesInterceptor('files', 10))
  submit(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubmitAssignmentDto,
    @UploadedFiles() files: Express.Multer.File[],
    @Session() session: UserSession,
  ) {
    return this.submissionsService.submit(id, session.user.id, dto, files);
  }

  @ApiExcludeEndpoint()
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

  @ApiExcludeEndpoint()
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

  @ApiExcludeEndpoint()
  @Get(':id/submissions')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  listSubmissions(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.submissionsService.listForAssignment(id, session);
  }

  @ApiExcludeEndpoint()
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
}
