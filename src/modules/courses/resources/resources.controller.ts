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

import { AuthorizationService } from '@shared/authorization.service';
import { GradeSubmissionDto } from './dto/grade-submission.dto';
import { SubmitAssignmentDto } from './dto/submit-assignment.dto';
import { UpdateResourceDto } from './dto/update-resource.dto';
import { ResourceSubmissionsService } from './resource-submissions.service';
import { ResourcesService } from './resources.service';

@Controller('resources')
export class ResourcesController {
  constructor(
    private readonly resourcesService: ResourcesService,
    private readonly submissionsService: ResourceSubmissionsService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    if (this.authorizationService.isAdmin(session)) {
      return this.resourcesService.findOneForAdmin(id);
    }
    return this.resourcesService.findOne(id, session);
  }

  @Post(':id/submissions')
  submit(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubmitAssignmentDto,
    @Session() session: UserSession,
  ) {
    return this.submissionsService.submit(id, session.user.id, dto);
  }

  @Patch(':id')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateResourceDto,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.update(id, dto, session);
  }

  @Delete(':id')
  @MemberHasPermission({ permissions: { courses: ['delete'] } })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.remove(id, session);
  }

  @Get(':id/submissions')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  listSubmissions(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.submissionsService.listForAssignment(id, session);
  }

  @Patch('submissions/:submissionId')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  gradeSubmission(
    @Param('submissionId', ParseIntPipe) submissionId: number,
    @Body() dto: GradeSubmissionDto,
    @Session() session: UserSession,
  ) {
    return this.submissionsService.grade(submissionId, dto, session);
  }
}
