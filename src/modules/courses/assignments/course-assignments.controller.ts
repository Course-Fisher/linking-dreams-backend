import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { AssignmentSubmissionsService } from './assignment-submissions.service';

@ApiTags('Assignments')
@ApiBearerAuth()
@Controller('courses/:courseId/assignments')
export class CourseAssignmentsController {
  constructor(
    private readonly submissionsService: AssignmentSubmissionsService,
  ) {}

  @Get('submissions/mine')
  listMySubmissions(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
  ) {
    return this.submissionsService.listForUser(session.user.id, courseId);
  }
}
